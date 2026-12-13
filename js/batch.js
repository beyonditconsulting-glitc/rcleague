import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Static batching: the arena and car bodies are built from hundreds of small
// meshes that never move relative to their parent and share a handful of
// materials. Each mesh costs a draw call (two with shadows), which is what made
// the upgraded scene slow on laptops/phones. mergeStatic() bakes every eligible
// mesh under `root` into one mesh per material (same look, far fewer draw calls).
//
// Left untouched: anything `keep(obj)` flags (it or an ancestor below root),
// transparent or multi-material meshes, hidden meshes, instanced/skinned meshes.

const KEEP_ATTRS = ['position', 'normal', 'uv'];

function chainHas(obj, root, test) {
  for (let o = obj; o && o !== root; o = o.parent) if (test(o)) return true;
  return false;
}

function prepGeometry(mesh, toRoot) {
  const src = mesh.geometry;
  for (const name of Object.keys(src.attributes)) {
    if (src.attributes[name].isInterleavedBufferAttribute) return null;
  }
  let g = src.index ? src.toNonIndexed() : src.clone();
  for (const name of Object.keys(g.attributes)) {
    if (!KEEP_ATTRS.includes(name) && !(name === 'color' && mesh.material.vertexColors)) g.deleteAttribute(name);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.morphAttributes = {};
  g.clearGroups();
  g.applyMatrix4(toRoot);
  if (toRoot.determinant() < 0) {
    // mirrored transform flips the winding: swap two corners of every triangle
    for (const name of Object.keys(g.attributes)) {
      const a = g.attributes[name], s = a.itemSize, arr = a.array;
      for (let t = 0; t + 2 < a.count; t += 3) {
        for (let k = 0; k < s; k++) {
          const i1 = (t + 1) * s + k, i2 = (t + 2) * s + k;
          const tmp = arr[i1]; arr[i1] = arr[i2]; arr[i2] = tmp;
        }
      }
    }
  }
  return g;
}

/**
 * @param {THREE.Object3D} root
 * @param {{ keep?: (o: THREE.Object3D) => boolean }} [opts]
 * @returns {{ before: number, after: number }} mesh counts
 */
export function mergeStatic(root, { keep = () => false } = {}) {
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  let before = 0;
  root.traverse((o) => {
    if (o.isMesh || o.isSprite || o.isPoints || o.isLine) before++;
  });
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    const mat = o.material;
    if (!mat || Array.isArray(mat) || mat.transparent) return;
    if (o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return;
    if (chainHas(o, root, (x) => !x.visible)) return;
    if (chainHas(o, root, keep)) return;
    if (!o.geometry || !o.geometry.attributes.position) return;
    const key = [mat.uuid, o.castShadow ? 1 : 0, o.receiveShadow ? 1 : 0, o.renderOrder, mat.vertexColors ? 1 : 0].join('|');
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(o);
  });

  const m = new THREE.Matrix4();
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;
    const geos = [];
    const used = [];
    for (const mesh of meshes) {
      m.multiplyMatrices(rootInv, mesh.matrixWorld);
      const g = prepGeometry(mesh, m);
      if (g) { geos.push(g); used.push(mesh); }
    }
    if (geos.length < 2) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const first = used[0];
    const out = new THREE.Mesh(merged, first.material);
    out.name = 'merged:' + (first.material.name || first.material.type);
    out.castShadow = first.castShadow;
    out.receiveShadow = first.receiveShadow;
    out.renderOrder = first.renderOrder;
    out.matrixAutoUpdate = false; // static relative to root
    root.add(out);
    out.updateMatrix();
    for (const mesh of used) mesh.parent && mesh.parent.remove(mesh);
  }
  let after = 0;
  root.traverse((o) => { if (o.isMesh || o.isSprite || o.isPoints || o.isLine) after++; });
  return { before, after };
}

// Collect every Object3D reachable from a plain object/array graph (e.g. a car's fx bag).
export function collectObjects(value, out = new Set(), seen = new Set()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return out;
  seen.add(value);
  if (value.isObject3D) { out.add(value); return out; }
  if (value.isMaterial || value.isTexture || value.isBufferGeometry) return out;
  for (const v of Array.isArray(value) ? value : Object.values(value)) collectObjects(v, out, seen);
  return out;
}
