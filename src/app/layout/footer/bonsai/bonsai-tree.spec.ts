import { generateBonsai } from './bonsai-tree';

describe('generateBonsai', () => {
  it('is deterministic per seed', () => {
    const a = generateBonsai(200, 84, 42, 20);
    const b = generateBonsai(200, 84, 42, 20);
    expect(Array.from(a.cells)).toEqual(Array.from(b.cells));
    expect(Array.from(a.colors)).toEqual(Array.from(b.colors));
  });

  it('differs between seeds', () => {
    const a = generateBonsai(200, 84, 1, 20);
    const b = generateBonsai(200, 84, 2, 20);
    expect(Array.from(a.cells)).not.toEqual(Array.from(b.cells));
  });

  it('grows in time order within the duration, on narrow screens too', () => {
    for (const cols of [90, 200]) {
      const tree = generateBonsai(cols, 84, 7, 20);
      expect(tree.leaves.length).toBeGreaterThan(0);
      for (let k = 1; k < tree.times.length; k++) {
        expect(tree.times[k]).toBeGreaterThanOrEqual(tree.times[k - 1]);
      }
      expect(tree.times[tree.times.length - 1]).toBeLessThanOrEqual(20 + 1e-3);
    }
  });
});
