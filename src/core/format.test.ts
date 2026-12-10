import { describe, expect, it } from 'vitest';
import { getFormation } from './formations';
import { ENGLISH_SHARE_TEXT, formatShareMessage, slotLabel, substitutionMoments } from './format';
import { generatePlan } from './generate';
import type { Player } from './types';

const players: Player[] = [
  { id: 'gk', name: 'Gerrit', ratings: { GK: 3 } },
  ...Array.from({ length: 14 }, (_, i) => ({
    id: `p${i}`,
    name: `Player ${i}`,
    ratings: { CB: 2, CM: 2, ST: 2, LB: 2, RB: 2, LW: 2, RW: 2 } as Player['ratings'],
  })),
];

describe('quarters', () => {
  it('names the breaks after the first and third quarter, and half-time', () => {
    const formation = getFormation('8-331');
    const squad = players.slice(0, 10);
    // 9 outfield players for 7 places: two groups of 4 swap at 15', 30' and 45' in 4 × 15
    const plan = generatePlan({ formation, players: squad, matchMinutes: 60, periods: 4 });
    const moments = substitutionMoments(plan, squad);
    const at = (minute: number) => moments.find((m) => m.minute === minute);
    expect(at(30)).toMatchObject({ halfTime: true, quarterBreak: 0 });
    expect(at(15)).toMatchObject({ halfTime: false, quarterBreak: 1, label: 'After Q1' });
    expect(at(45)).toMatchObject({ quarterBreak: 3 });
    const text = formatShareMessage(plan, squad, formation.name);
    expect(text).toContain("*After Q1 (15')*");
    expect(text).toContain("*Half-time (30')*");
  });

  it('has no quarter breaks in halves', () => {
    const plan = generatePlan({ formation: getFormation('8-331'), players: players.slice(0, 12), matchMinutes: 60 });
    expect(substitutionMoments(plan, players).every((m) => m.quarterBreak === 0)).toBe(true);
  });
});

describe('share message', () => {
  const formation = getFormation('433');
  const plan = generatePlan({ formation, players });

  it('lists every substitution once, grouped by moment, with names', () => {
    const text = formatShareMessage(plan, players, formation.name, { ...ENGLISH_SHARE_TEXT, title: 'Sunday' });
    expect(text.startsWith("⚽ *Sunday* (4-3-3)")).toBe(true);
    expect(text).toContain('*Substitutions*');
    expect(text.match(/🟢 .* on /g)).toHaveLength(plan.substitutions.length);
    expect(text.match(/🔴 /g)).toHaveLength(plan.substitutions.length);
    for (const minute of new Set(plan.substitutions.map((s) => s.minute))) {
      expect(text).toContain(minute === 45 ? "*Half-time (45')*" : `*${minute}'*`);
    }
    expect(text).not.toMatch(/\bp\d+\b/);
    expect(text).toContain('Bench at kick-off:');
  });

  it('groups substitutions per moment, with names, groups and half-time', () => {
    const moments = substitutionMoments(plan, players);
    expect(moments.reduce((a, m) => a + m.changes.length, 0)).toBe(plan.substitutions.length);
    expect(moments.map((m) => m.minute)).toEqual([...new Set(plan.substitutions.map((s) => s.minute))].sort((a, b) => a - b));
    for (const m of moments) expect(m.label).toBe(m.minute === 45 ? 'Half-time' : `${m.minute}'`);
    expect(moments[0].changes[0].on).toMatch(/Player|Gerrit/);
    expect(moments[0].changes[0].group).toBeGreaterThanOrEqual(0);
  });

  it('tells same-role positions apart', () => {
    const f = getFormation('433');
    expect(['CB1', 'CB2'].map((id) => slotLabel(f, id))).toEqual(['LCB', 'RCB']);
    expect(['CM1', 'CM2', 'CM3'].map((id) => slotLabel(f, id))).toEqual(['LCM', 'CM', 'RCM']);
    expect(slotLabel(f, 'ST')).toBe('ST');
  });

  it('handles a plan without substitutions', () => {
    const ten = [players[0], ...players.slice(1, 11)];
    const noSubs = generatePlan({ formation, players: ten });
    expect(formatShareMessage(noSubs, ten, formation.name)).toContain('No substitutions.');
  });

  it('mentions teammates who change position', () => {
    const sub = plan.substitutions[0];
    const withMove = {
      ...plan,
      substitutions: [
        { ...sub, onSlotId: 'CB1', moves: [{ playerId: 'p3', fromSlotId: 'CB1', toSlotId: sub.slotId }] },
      ],
    };
    const text = formatShareMessage(withMove, players, formation.name);
    expect(text).toContain('on (LCB) for 🔴');
    expect(text).toContain(`↔️ Player 3: LCB → ${slotLabel(formation, sub.slotId)}`);
  });
});
