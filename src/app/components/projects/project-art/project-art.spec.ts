import { AgentScene } from './agent-scene';
import { ArtScene } from './art-scene';
import { RackScene } from './rack-scene';
import { RegressionScene } from './regression-scene';
import { ShelfScene } from './shelf-scene';
import { TransferScene } from './transfer-scene';

const scenes: [string, () => ArtScene][] = [
  ['shelf', () => new ShelfScene('t')],
  ['transfer', () => new TransferScene('t')],
  ['rack', () => new RackScene('t')],
  ['agent', () => new AgentScene('t')],
  ['regression', () => new RegressionScene('t')],
];

describe('project art scenes', () => {
  for (const [name, make] of scenes) {
    it(`${name} draws only palette colours at any size, hovered or not`, () => {
      for (const [cols, rows] of [
        [40, 32],
        [81, 32],
        [162, 60],
        [230, 60],
      ]) {
        const scene = make();
        scene.resize(cols, rows);
        for (let f = 0; f < 120; f++) {
          scene.setActive(f > 60);
          scene.update(1 / 30);
        }
        scene.finish();
        const max = Math.max(...scene.grid.cells);
        expect(max).toBeLessThan(scene.palette.length);
        expect(scene.grid.cells.some((c) => c > 0)).toBe(true);
      }
    });
  }
});
