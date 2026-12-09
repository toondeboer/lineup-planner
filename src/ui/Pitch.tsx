import { useMemo, useState, type RefObject } from 'react';
import { PanResponder, Platform, View, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { rotationGroupOf, type Formation, type Plan, type Player } from '../core';
import { groupColor, groupLetter, lightTheme, makeStyles, useTheme, type Theme } from '../design';
import { componentTokens, type ComponentTokens } from '../design/tokens/components';
import { useStrings, type Strings } from '../i18n';
import { Text, useScrollLock } from './components';

type PitchTheme = Theme & { component: ComponentTokens };

export interface PitchMarker {
  /** The player's id (for moving players around the pitch). */
  id?: string;
  name: string;
  /** The player's rotation group, or undefined when they play the whole match. */
  group?: number;
  /** Shown with a pin dot when the user fixed this player in place. */
  pinned?: boolean;
  /** Small label under the name, e.g. "off 23'". */
  note?: string;
  /** Text in the disc for a bench marker (the group letter, or GK). */
  badge?: string;
}

export const PITCH_WIDTH = 100;
export const PITCH_HEIGHT = 130;
const STRIPES = 8;
/** Bench strip below the pitch: markers per row, and the height of a row and of the strip's title. */
const BENCH_PER_ROW = 5;
const BENCH_ROW = 20;
const BENCH_TITLE = 8;

function benchHeight(count: number): number {
  return count === 0 ? 0 : 2 + BENCH_TITLE + Math.ceil(count / BENCH_PER_ROW) * BENCH_ROW;
}

/** Height of the drawing (in viewBox units, PITCH_WIDTH wide) with a bench of `benchCount` players. */
export function pitchHeight(benchCount: number): number {
  return PITCH_HEIGHT + benchHeight(benchCount);
}

export function shortName(name: string, max = 11): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

/** The markers for the starting XI: each starter's name, rotation group and when they first go off. */
export function pitchMarkers(
  plan: Plan,
  formation: Formation,
  players: Player[],
  options: { pinned?: Record<string, string | undefined>; notes?: Strings['pitch'] } = {},
): Record<string, PitchMarker> {
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? id;
  const firstOff = new Map<string, number>();
  for (const sub of plan.substitutions) if (!firstOff.has(sub.offId)) firstOff.set(sub.offId, sub.minute);

  const markers: Record<string, PitchMarker> = {};
  for (const slot of formation.slots) {
    const id = plan.starting[slot.id];
    markers[slot.id] = {
      id,
      name: nameOf(id),
      group: rotationGroupOf(plan, { slotId: slot.id }),
      pinned: options.pinned?.[slot.id] !== undefined,
      note: options.notes && firstOff.has(id) ? options.notes.offAt(firstOff.get(id)!) : undefined,
    };
  }
  return markers;
}

/** The players on the bench at kick-off, in their group's colour, with the minute they come on. */
export function benchMarkers(plan: Plan, players: Player[], text: Strings['pitch']): PitchMarker[] {
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? id;
  const keepers = new Set(plan.goalkeepers.map((g) => g.playerId));
  return plan.startingBench.map((id) => {
    const group = rotationGroupOf(plan, { playerId: id });
    const on = plan.substitutions.find((s) => s.onId === id)?.minute;
    return {
      id,
      name: nameOf(id),
      group,
      badge: keepers.has(id) ? 'GK' : group === undefined ? '' : groupLetter(group),
      note: on === undefined ? undefined : text.onAt(on),
    };
  });
}

const exportTheme: PitchTheme = { ...lightTheme, component: componentTokens(lightTheme) };

/** Something on the pitch drawing the coach can tap or drag: a starting position, or a bench player. */
export type PitchTarget = { kind: 'slot'; slotId: string } | { kind: 'bench'; playerId: string };

export const sameTarget = (a: PitchTarget | undefined, b: PitchTarget | undefined) =>
  !!a && !!b && (a.kind === 'slot' ? b.kind === 'slot' && a.slotId === b.slotId : b.kind === 'bench' && a.playerId === b.playerId);

/** Centre of a position's disc, in drawing units. */
const slotCenter = (slot: { x: number; y: number }) => ({ x: slot.x, y: 11 + slot.y * 1.1 });

/** Centre of the i-th bench disc, in drawing units. */
function benchCenter(i: number, count: number) {
  const row = Math.floor(i / BENCH_PER_ROW);
  const inRow = Math.min(BENCH_PER_ROW, count - row * BENCH_PER_ROW);
  return { x: (PITCH_WIDTH * ((i % BENCH_PER_ROW) + 1)) / (inRow + 1), y: PITCH_HEIGHT + 2 + BENCH_TITLE + row * BENCH_ROW + 6 };
}

/**
 * Football pitch with the starting XI. Also used to render the image that gets shared: with
 * `forExport` it always uses the light pitch, so the image looks the same whatever theme the
 * sender uses.
 */
export function Pitch({
  formation,
  markers,
  bench = [],
  selected,
  onTargetPress,
  onDrop,
  title,
  svgRef,
  forExport,
}: {
  formation: Formation;
  markers: Record<string, PitchMarker | undefined>;
  /** Players on the bench at kick-off, shown in a strip below the pitch. */
  bench?: PitchMarker[];
  selected?: PitchTarget;
  /** Makes the players tappable. */
  onTargetPress?: (target: PitchTarget) => void;
  /** Makes the players draggable: `from` was dropped on `to`. */
  onDrop?: (from: PitchTarget, to: PitchTarget) => void;
  title?: string;
  svgRef?: RefObject<Svg | null>;
  forExport?: boolean;
}) {
  const appTheme = useTheme();
  const s = useStrings().pitch;
  const t: PitchTheme = forExport ? exportTheme : appTheme;
  const pitch = t.color.pitch;
  const m = t.component.pitchMarker;
  const font = t.font.svg;
  const stripeHeight = PITCH_HEIGHT / STRIPES;
  const height = pitchHeight(bench.length);
  const interactive = onTargetPress !== undefined;

  return (
    <View style={{ width: '100%', aspectRatio: PITCH_WIDTH / height }}>
      <Svg ref={svgRef} width="100%" height="100%" viewBox={`0 0 ${PITCH_WIDTH} ${height}`}>
        <Rect x={0} y={0} width={PITCH_WIDTH} height={PITCH_HEIGHT} fill={pitch.grass} rx={2} />
        {Array.from({ length: STRIPES }, (_, i) =>
          i % 2 ? <Rect key={i} x={0} y={i * stripeHeight} width={PITCH_WIDTH} height={stripeHeight} fill={pitch.stripe} /> : null,
        )}
        <G fill="none" stroke={pitch.line} strokeWidth={m.lineWidth}>
          <Rect x={3} y={3} width={94} height={124} />
          <Line x1={3} y1={65} x2={97} y2={65} />
          <Circle cx={50} cy={65} r={10} />
          <Rect x={27} y={3} width={46} height={18} />
          <Rect x={27} y={105} width={46} height={22} />
        </G>
        {title ? (
          <SvgText fontFamily={font} x={50} y={9} fontSize={4} fontWeight="bold" fill={pitch.label} textAnchor="middle">
            {title}
          </SvgText>
        ) : null}
        {formation.slots.map((slot) => {
          const marker = markers[slot.id];
          const { x: cx, y: cy } = slotCenter(slot);
          const isSelected = sameTarget(selected, { kind: 'slot', slotId: slot.id });
          const fullTime = marker !== undefined && marker.group === undefined;
          const fill = marker ? groupColor(t, marker.group) : pitch.markerEmpty;
          return (
            // when interactive, the touch layer on top carries the label
            <G key={slot.id} accessibilityLabel={interactive ? undefined : `Slot ${slot.id}`}>
              <Circle
                cx={cx}
                cy={cy}
                r={m.radius}
                fill={fill}
                stroke={isSelected ? pitch.selected : pitch.markerRing}
                strokeWidth={isSelected ? m.selectedRingWidth : m.ringWidth}
              />
              {marker?.pinned ? (
                <Circle cx={cx + 3.8} cy={cy - 3.8} r={m.pinRadius} fill={pitch.selected} stroke={pitch.grass} strokeWidth={0.4} />
              ) : null}
              <SvgText
                fontFamily={font}
                x={cx}
                y={cy + 1.3}
                fontSize={m.roleFontSize}
                fontWeight="bold"
                fill={fullTime ? pitch.fullTimeLabel : pitch.groupLabel}
                textAnchor="middle"
              >
                {slot.role}
              </SvgText>
              <SvgText fontFamily={font} x={cx} y={cy + 9.4} fontSize={m.nameFontSize} fontWeight="bold" fill={pitch.label} textAnchor="middle">
                {marker ? shortName(marker.name) : '—'}
              </SvgText>
              {marker?.note ? (
                <SvgText fontFamily={font} x={cx} y={cy + 13} fontSize={m.noteFontSize} fill={pitch.labelSoft} textAnchor="middle">
                  {marker.note}
                </SvgText>
              ) : null}
            </G>
          );
        })}
        {bench.length > 0 ? (
          <G accessibilityLabel={s.benchLabel(bench.map((b) => b.name).join(', '))}>
            <Rect x={0} y={PITCH_HEIGHT + 2} width={PITCH_WIDTH} height={benchHeight(bench.length) - 2} fill={pitch.stripe} rx={2} />
            <SvgText fontFamily={font} x={4} y={PITCH_HEIGHT + 2 + BENCH_TITLE - 2.5} fontSize={m.nameFontSize} fontWeight="bold" fill={pitch.label}>
              {s.bench}
            </SvgText>
            {bench.map((marker, i) => {
              const { x: cx, y: cy } = benchCenter(i, bench.length);
              const fullTime = marker.group === undefined;
              const isSelected = marker.id !== undefined && sameTarget(selected, { kind: 'bench', playerId: marker.id });
              return (
                <G key={i}>
                  <Circle
                    cx={cx}
                    cy={cy}
                    r={m.radius}
                    fill={groupColor(t, marker.group)}
                    stroke={isSelected ? pitch.selected : pitch.markerRing}
                    strokeWidth={isSelected ? m.selectedRingWidth : m.ringWidth}
                  />
                  <SvgText fontFamily={font} x={cx} y={cy + 1.3} fontSize={m.roleFontSize} fontWeight="bold" fill={fullTime ? pitch.fullTimeLabel : pitch.groupLabel} textAnchor="middle">
                    {marker.badge ?? ''}
                  </SvgText>
                  <SvgText fontFamily={font} x={cx} y={cy + 9.4} fontSize={m.nameFontSize} fontWeight="bold" fill={pitch.label} textAnchor="middle">
                    {shortName(marker.name, 9)}
                  </SvgText>
                  {marker.note ? (
                    <SvgText fontFamily={font} x={cx} y={cy + 13} fontSize={m.noteFontSize} fill={pitch.labelSoft} textAnchor="middle">
                      {marker.note}
                    </SvgText>
                  ) : null}
                </G>
              );
            })}
          </G>
        ) : null}
      </Svg>
      {interactive && (
        <PitchTouch
          targets={[
            ...formation.slots.map((slot) => ({
              target: { kind: 'slot', slotId: slot.id } as PitchTarget,
              ...slotCenter(slot),
              label: `Slot ${slot.id}${markers[slot.id] ? `: ${markers[slot.id]!.name}` : ''}`,
              marker: markers[slot.id],
            })),
            ...bench.flatMap((marker, i) =>
              marker.id === undefined
                ? []
                : [{ target: { kind: 'bench', playerId: marker.id } as PitchTarget, ...benchCenter(i, bench.length), label: s.benchPlayer(marker.name), marker }],
            ),
          ]}
          onPress={onTargetPress}
          onDrop={onDrop}
        />
      )}
    </View>
  );
}

interface TouchTarget {
  target: PitchTarget;
  /** Centre in drawing units. */
  x: number;
  y: number;
  label: string;
  marker?: PitchMarker;
}

/** Size of a player's touch area in drawing units: the disc and the name under it. */
const TOUCH_WIDTH = 17;
const TOUCH_ABOVE = 6.5;
const TOUCH_BELOW = 11;
/** A drop counts for the player whose centre is within this distance (drawing units). */
const DROP_RADIUS = 11;
/** Movement (in points) before a touch becomes a drag instead of a tap. */
const DRAG_SLOP = 6;

type Drag = { index: number; dx: number; dy: number };

/** The target under a point (drawing units), other than `except`. */
function targetAt(targets: TouchTarget[], x: number, y: number, except: number): number | undefined {
  let best: number | undefined;
  let bestDistance = DROP_RADIUS;
  targets.forEach((tt, i) => {
    const d = Math.hypot(tt.x - x, tt.y + 2 - y);
    if (i !== except && d < bestDistance) {
      best = i;
      bestDistance = d;
    }
  });
  return best;
}

/**
 * Transparent touch areas over the drawing, one per player: tap to select, or drag onto another player
 * to swap them. While dragging, a disc with the name follows the finger and the screen doesn't scroll.
 */
function PitchTouch({
  targets,
  onPress,
  onDrop,
}: {
  targets: TouchTarget[];
  onPress: (target: PitchTarget) => void;
  onDrop?: (from: PitchTarget, to: PitchTarget) => void;
}) {
  const t = useTheme();
  const styles = useStyles();
  const lockScroll = useScrollLock();
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<Drag | null>(null);
  const scale = width / PITCH_WIDTH;
  const dragged = drag ? targets[drag.index] : undefined;
  const dropIndex =
    drag && dragged && scale > 0 ? targetAt(targets, dragged.x + drag.dx / scale, dragged.y + drag.dy / scale, drag.index) : undefined;

  return (
    <View style={styles.layer} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} pointerEvents="box-none">
      {scale > 0 &&
        targets.map((tt, i) => (
          <TouchArea
            key={tt.target.kind === 'slot' ? `s-${tt.target.slotId}` : `b-${tt.target.playerId}`}
            index={i}
            targets={targets}
            scale={scale}
            onPress={onPress}
            onDrop={onDrop}
            lockScroll={lockScroll}
            setDrag={setDrag}
            style={{
              left: (tt.x - TOUCH_WIDTH / 2) * scale,
              top: (tt.y - TOUCH_ABOVE) * scale,
              width: TOUCH_WIDTH * scale,
              height: (TOUCH_ABOVE + TOUCH_BELOW) * scale,
            }}
            label={tt.label}
            highlighted={dropIndex === i}
          />
        ))}
      {drag && dragged && scale > 0 && (
        <View
          pointerEvents="none"
          style={[
            styles.ghost,
            {
              left: (dragged.x - TOUCH_WIDTH / 2) * scale + drag.dx,
              top: (dragged.y - TOUCH_ABOVE) * scale + drag.dy,
              width: TOUCH_WIDTH * scale,
            },
          ]}
        >
          <View
            style={[
              styles.ghostDisc,
              { width: 12 * scale, height: 12 * scale, borderRadius: 6 * scale, backgroundColor: groupColor(t, dragged.marker?.group) },
            ]}
          />
          <Text variant="caption" style={styles.ghostName}>
            {shortName(dragged.marker?.name ?? '', 11)}
          </Text>
        </View>
      )}
    </View>
  );
}

function TouchArea({
  index,
  targets,
  scale,
  onPress,
  onDrop,
  lockScroll,
  setDrag,
  style,
  label,
  highlighted,
}: {
  index: number;
  targets: TouchTarget[];
  scale: number;
  onPress: (target: PitchTarget) => void;
  onDrop?: (from: PitchTarget, to: PitchTarget) => void;
  lockScroll: (locked: boolean) => void;
  setDrag: (drag: Drag | null) => void;
  style: ViewStyle;
  label: string;
  highlighted: boolean;
}) {
  const styles = useStyles();
  // none of these change during a drag, so the responder (and its gesture) lives through it
  const responder = useMemo(() => {
    // a touch that moved further than a few points is a drag, otherwise a tap
    const isDrag = (g: { dx: number; dy: number }) => onDrop !== undefined && Math.hypot(g.dx, g.dy) >= DRAG_SLOP;
    const end = () => {
      lockScroll(false);
      setDrag(null);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // keep the drag when the screen would like to scroll
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        if (onDrop) lockScroll(true);
      },
      onPanResponderMove: (_, g) => setDrag(isDrag(g) ? { index, dx: g.dx, dy: g.dy } : null),
      onPanResponderRelease: (_, g) => {
        const from = targets[index];
        if (isDrag(g)) {
          const to = scale > 0 ? targetAt(targets, from.x + g.dx / scale, from.y + g.dy / scale, index) : undefined;
          if (to !== undefined) onDrop?.(from.target, targets[to].target);
        } else {
          onPress(from.target);
        }
        end();
      },
      onPanResponderTerminate: end,
    });
  }, [index, targets, scale, onPress, onDrop, lockScroll, setDrag]);
  return (
    <View
      {...responder.panHandlers}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.touch, style, highlighted && styles.touchHighlighted, Platform.OS === 'web' && (WEB_TOUCH as ViewStyle)]}
    />
  );
}

/** In a browser: no page scrolling or text selection while dragging a player. */
const WEB_TOUCH = { touchAction: 'none', cursor: 'grab', userSelect: 'none' };

const useStyles = makeStyles((t) => ({
  layer: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  touch: { position: 'absolute', borderRadius: t.radius.md },
  touchHighlighted: { backgroundColor: t.color.pitch.dropTarget },
  ghost: { position: 'absolute', alignItems: 'center', opacity: 0.9 },
  ghostDisc: { borderWidth: 2, borderColor: t.color.pitch.selected },
  ghostName: { color: t.color.pitch.label, fontWeight: '700' },
}));
