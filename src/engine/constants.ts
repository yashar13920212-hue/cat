import { Obstacle } from '../types/game';

export const ARENA_W = 1040;
export const ARENA_H = 620;
export const WALL_PAD = 32;

export const COURTYARD_OBSTACLES: Obstacle[] = [
  // Two wooden garden crates (solid)
  { id: 1, x: 220, y: 155, w: 72, h: 72, kind: 'crate', solid: true },
  { id: 2, x: 748, y: 392, w: 72, h: 72, kind: 'crate', solid: true },

  // Two mossy garden stones / planters (solid)
  { id: 3, x: 742, y: 150, w: 80, h: 64, kind: 'stone', solid: true },
  { id: 4, x: 218, y: 398, w: 80, h: 64, kind: 'stone', solid: true },

  // Three lush bushes (soft cover: cat slips through freely, slows dog slightly, hides cat scent a bit)
  { id: 5, x: 472, y: 112, w: 96, h: 76, kind: 'bush', solid: false },
  { id: 6, x: 472, y: 432, w: 96, h: 76, kind: 'bush', solid: false },
  { id: 7, x: 118, y: 274, w: 78, h: 76, kind: 'bush', solid: false },
  { id: 8, x: 844, y: 274, w: 78, h: 76, kind: 'bush', solid: false },
];
