// Shom yorug'ligi: g'arbdan so'nayotgan quyosh nuri + sovuq oy to'ldiruvchisi (atrof yorug'ligi PMREM xaritasidan).
import * as THREE from 'three';

const n = (v) => { const l = Math.hypot(...v); return v.map((x) => +(x / l).toFixed(4)); };
export const SUN = { dir: n([-.75, .42, .5]), color: [1.0, .6, .46], intensity: 1.25 };

export function buildLights() {
  const g = new THREE.Group();
  const sun = new THREE.DirectionalLight(new THREE.Color().setRGB(...SUN.color), SUN.intensity); sun.position.set(...SUN.dir);
  const fill = new THREE.DirectionalLight(new THREE.Color().setRGB(.45, .58, 1), .55); fill.position.set(.6, .5, .62);
  g.add(sun, fill);
  return g;
}
