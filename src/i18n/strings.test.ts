import { describe, expect, it } from 'vitest';
import { formatShareMessage, generatePlan, getFormation, type Player } from '../core';
import { en } from './en';
import { nl } from './nl';

/** Every key in `a`, with nested keys as "a.b"; values that are texts, lists or functions are leaves. */
function keys(a: object, prefix = ''): string[] {
  return Object.entries(a).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null && !Array.isArray(v) ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe('translations', () => {
  it('Dutch has every text English has, and no others', () => {
    // formations only lists names that differ, so it may have its own keys
    const skip = (k: string) => k.startsWith('formations.');
    expect(keys(nl).filter((k) => !skip(k)).sort()).toEqual(keys(en).filter((k) => !skip(k)).sort());
  });

  it('no Dutch text is left empty', () => {
    const empty = keys(nl).filter((k) => {
      const v = k.split('.').reduce<unknown>((o, part) => (o as Record<string, unknown>)[part], nl);
      return v === '' || (Array.isArray(v) && v.some((x) => x === ''));
    });
    expect(empty).toEqual([]);
  });

  it('writes the shared message in Dutch', () => {
    const players: Player[] = [
      { id: 'gk', name: 'Gerrit', ratings: { GK: 3 } },
      ...Array.from({ length: 14 }, (_, i) => ({
        id: `p${i}`,
        name: `Speler ${i}`,
        ratings: { CB: 2, CM: 2, ST: 2, LB: 2, RB: 2, LW: 2, RW: 2 } as Player['ratings'],
      })),
    ];
    const formation = getFormation('433');
    const plan = generatePlan({ formation, players });
    const text = formatShareMessage(plan, players, formation.name, nl.share.text);
    expect(text.startsWith('⚽ *Opstelling* (4-3-3)')).toBe(true);
    expect(text).toContain('*Wissels*');
    expect(text).toContain("*Rust (45')*");
    expect(text.match(/🟢 .* erin /g)).toHaveLength(plan.substitutions.length);
    expect(text).toContain('Bank bij de aftrap:');
    expect(text).not.toMatch(/\b(on for|Substitutions|Bench)\b/);
  });

  it('joins names with the language’s "and"', () => {
    expect(en.common.list(['Anna', 'Bo', 'Cas'])).toBe('Anna, Bo and Cas');
    expect(nl.common.list(['Anna', 'Bo'])).toBe('Anna en Bo');
    expect(nl.common.list([])).toBe('');
  });
});
