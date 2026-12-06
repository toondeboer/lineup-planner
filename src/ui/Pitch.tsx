import type { RefObject } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { rotationGroupOf, type Formation, type Plan, type Player } from '../core';
import { groupColor, groupLetter, lightTheme, useTheme, type Theme } from '../design';
import { componentTokens, type ComponentTokens } from '../design/tokens/components';
import { useStrings, type Strings } from '../i18n';

type PitchTheme = Theme & { component: ComponentTokens };

export interface PitchMarker {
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
      name: nameOf(id),
      group,
      badge: keepers.has(id) ? 'GK' : group === undefined ? '' : groupLetter(group),
      note: on === undefined ? undefined : text.onAt(on),
    };
  });
}

const exportTheme: PitchTheme = { ...lightTheme, component: componentTokens(lightTheme) };

/**
 * Football pitch with the starting XI. Also used to render the image that gets shared: with
 * `forExport` it always uses the light pitch, so the image looks the same whatever theme the
 * sender uses.
 */
export function Pitch({
  formation,
  markers,
  bench = [],
  selectedSlot,
  onSlotPress,
  title,
  svgRef,
  forExport,
}: {
  formation: Formation;
  markers: Record<string, PitchMarker | undefined>;
  /** Players on the bench at kick-off, shown in a strip below the pitch. */
  bench?: PitchMarker[];
  selectedSlot?: string;
  onSlotPress?: (slotId: string) => void;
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
          const cx = slot.x;
          const cy = 11 + slot.y * 1.1;
          const selected = selectedSlot === slot.id;
          const fullTime = marker !== undefined && marker.group === undefined;
          const fill = marker ? groupColor(t, marker.group) : pitch.markerEmpty;
          return (
            <G key={slot.id} onPress={onSlotPress ? () => onSlotPress(slot.id) : undefined} accessibilityLabel={`Slot ${slot.id}`}>
              <Circle
                cx={cx}
                cy={cy}
                r={m.radius}
                fill={fill}
                stroke={selected ? pitch.selected : pitch.markerRing}
                strokeWidth={selected ? m.selectedRingWidth : m.ringWidth}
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
              const row = Math.floor(i / BENCH_PER_ROW);
              const inRow = Math.min(BENCH_PER_ROW, bench.length - row * BENCH_PER_ROW);
              const cx = (PITCH_WIDTH * ((i % BENCH_PER_ROW) + 1)) / (inRow + 1);
              const cy = PITCH_HEIGHT + 2 + BENCH_TITLE + row * BENCH_ROW + 6;
              const fullTime = marker.group === undefined;
              return (
                <G key={i}>
                  <Circle cx={cx} cy={cy} r={m.radius} fill={groupColor(t, marker.group)} stroke={pitch.markerRing} strokeWidth={m.ringWidth} />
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
    </View>
  );
}
