import { describe, expect, it } from 'vitest';
import { formations, players } from './players';

describe('player pool', () => {
  it('contains players for every supported position', () => {
    expect(new Set(players.map(player => player.pos))).toEqual(new Set(['GK', 'DEF', 'MID', 'FWD']));
  });

  it('defines unique player IDs', () => {
    expect(new Set(players.map(player => player.id)).size).toBe(players.length);
  });

  it('uses valid player and budget values', () => {
    for (const player of players) {
      expect(player.rating).toBeGreaterThanOrEqual(0);
      expect(player.rating).toBeLessThanOrEqual(100);
      expect(player.price).toBeGreaterThan(0);
      expect(player.price).toBeLessThanOrEqual(100);
    }
  });

  it('defines formations with exactly 11 starting slots', () => {
    for (const formation of Object.values(formations)) {
      expect(formation.GK ?? 1).toBe(1);
      expect(1 + formation.DEF + formation.MID + formation.FWD).toBe(11);
    }
  });
});
