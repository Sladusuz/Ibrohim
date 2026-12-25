// Brendni shu yerdan o'zgartiring: logotip, minora tepasidagi yozuv va TV ekrani shundan olinadi.
export const BRAND = { name: 'Ibrohim', sub: 'TASHKENT CITY', title: 'Ibrohim Hotel — Tashkent City' };
export const TOWER = { floors: 22, floorH: 3.6, base: 11, w: 46, d: 32, r: 7 };
export const FIRST_FLOOR = 2;
export const START_FLOOR = 15;
export const ROOM_X = 14;                       // xona oynasining fasaddagi o'rni
export const roomY = (f) => TOWER.base + (f - 1) * TOWER.floorH + 0.35;
export const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
