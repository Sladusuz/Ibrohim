import { PHONE, SURFACE_MAX, shrink } from '../mobile.js';
// GLB va teksturalarni yuklash (progress bilan); bitta model yuklanmasa sahna baribir ishlaydi.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const BASE = import.meta.env.BASE_URL;
const LOD = import.meta.glob('./assets/*.glb', { query: '?url', import: 'default', eager: true });
const gltf = new GLTFLoader(), texl = new THREE.TextureLoader();
export const models = new Map(), textures = new Map(), failed = [];

export const modelURL = (id) => LOD[`./assets/${id}.glb`] || `${BASE}models/${id}.glb`;

async function pool(jobs, n, onStep) {
  let i = 0, done = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < jobs.length) { const j = jobs[i++]; await j(); onStep?.(++done, jobs.length); } }));
}

/** ids: model nomlari; tex: {nom: {srgb, repeat}} -> public/tex/ext/<nom>.webp */
export async function loadAll(ids, tex, onProgress) {
  const jobs = [
    ...Object.entries(tex).map(([name, o]) => async () => {
      try {
        const t = await texl.loadAsync(`${BASE}tex/ext/${name}.webp`);
        t.image = shrink(t.image, SURFACE_MAX); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; if (o.srgb) t.colorSpace = THREE.SRGBColorSpace; textures.set(name, t);
      } catch (e) {
        console.warn('tekstura yuklanmadi:', name, e); failed.push(name);
        const d = new THREE.DataTexture(new Uint8Array(o.srgb ? [110, 105, 100, 255] : name.endsWith('_n') ? [128, 128, 255, 255] : [200, 200, 200, 255]), 1, 1); d.needsUpdate = true; if (o.srgb) d.colorSpace = THREE.SRGBColorSpace; textures.set(name, d);
      }
    }),
    ...ids.map((id) => async () => {
      try { const g = await gltf.loadAsync(modelURL(id)); if (PHONE) g.parser = null; models.set(id, g); }
      catch (e) { console.warn('model yuklanmadi:', id, e?.message || e); failed.push(id); }
    }),
  ];
  await pool(jobs, 6, onProgress);
}

/** bitta modelni kerak bo'lganda yuklaydi (masalan chaqirilgan super-mashina) */
export async function loadModel(id) {
  if (models.has(id)) return;
  const g = await gltf.loadAsync(modelURL(id)); if (PHONE) g.parser = null; models.set(id, g);
}

const KEEP = ['position', 'normal', 'uv', 'color'];
/** Statik modelni material bo'yicha birlashtirilgan qismlarga ajratadi. */
export function staticParts(id) {
  const g = models.get(id); if (!g) return null;
  g.scene.updateMatrixWorld(true);
  const by = new Map();
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (!KEEP.includes(k)) geo.deleteAttribute(k);
    for (const k of Object.keys(geo.attributes)) { // interleaved / normalized -> float
      const a = geo.attributes[k]; const arr = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = a.getComponent(i, c);
      geo.setAttribute(k, new THREE.BufferAttribute(arr, a.itemSize));
    }
    geo.morphAttributes = {};
    geo.applyMatrix4(o.matrixWorld);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    if (!geo.index) { const n = geo.attributes.position.count; geo.setIndex([...Array(n).keys()]); }
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!by.has(m)) by.set(m, []); by.get(m).push(geo);
  });
  const parts = [], box = new THREE.Box3();
  for (const [material, list] of by) {
    let geometry = list[0];
    if (list.length > 1) { const names = KEEP.filter((k) => list.every((l) => l.attributes[k])); for (const l of list) for (const k of Object.keys(l.attributes)) if (!names.includes(k)) l.deleteAttribute(k); geometry = mergeGeometries(list, false); }
    geometry.computeBoundingBox(); geometry.computeBoundingSphere(); box.union(geometry.boundingBox);
    parts.push({ geometry, material, name: material.name || '' });
  }
  return { parts, box, size: box.getSize(new THREE.Vector3()) };
}
