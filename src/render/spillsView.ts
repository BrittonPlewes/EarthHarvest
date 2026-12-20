import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CRATER_RADIUS } from '../config/finds';
import { clamp01, type Vec2 } from '../core/math';
import type { GameSim } from '../core/sim';
import type { Puddle } from '../entities/structure';
import type { Terrain } from '../world/terrain';
import { footprint, topOf } from '../systems/wrecking';
import { at, drawn, instanced, painted } from './geometry';
import { modelMaterial } from './modelMaterial';
import { noise } from './noise';

/** Stains that can be on the ground at the same time. The oldest is replaced first. */
const MAX_STAINS = 6;
const FLAMES = 11;
const SOOT = 6;
const FUMES = 9;
const FIRE = [0xfff0a0, 0xffb02e, 0xff6a1f];

/** How strongly it burns or stinks: up quickly, then dying down at the end. */
const force = ({ ageSec, lifeSec }: Puddle): number => clamp01(ageSec / 0.4) * clamp01((lifeSec - ageSec) / 3);

/** A ragged blot on the ground, given by its middle and bent to the surface. */
function blot(material: THREE.Material): THREE.Mesh {
  const g = new THREE.CircleGeometry(1, 40, 0, Math.PI * 2).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, material);
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}

function lay(mesh: THREE.Mesh, { pos, radius, id }: Puddle, terrain: Terrain): void {
  const p = mesh.geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    // Point 0 is the middle, and the others go around.
    const a = ((i - 1) / 40) * Math.PI * 2;
    const r = i === 0 ? 0 : radius * (0.78 + 0.16 * Math.sin(a * 5 + id) + 0.1 * Math.sin(a * 9 + id * 2));
    const [x, z] = [pos.x + Math.cos(a) * r, pos.z + Math.sin(a) * r];
    p.setXYZ(i, x, terrain.skinAt(x, z) + 0.24, z);
  }
  p.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

/** Bare earth thrown up around the spot where something fell. */
function crater({ x, z }: Vec2, terrain: Terrain, material: THREE.Material): THREE.Mesh {
  const g = painted(new THREE.RingGeometry(0.01, CRATER_RADIUS, 44, 9).rotateX(-Math.PI / 2), (px, _y, pz) => {
    const r = Math.hypot(px, pz) / CRATER_RADIUS + (noise(px * 1.3 + 40, pz * 1.3 + 40, 9) - 0.5) * 0.3;
    return r < 0.42 ? 0x2a2026 : r < 0.62 ? 0x4a3530 : 0x6d4f38;
  });
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [px, pz] = [p.getX(i), p.getZ(i)];
    const r = Math.hypot(px, pz) / CRATER_RADIUS;
    const rim = Math.exp(-(((r - 0.62) / 0.17) ** 2)) * (0.55 + noise(px * 1.1 + 70, pz * 1.1 + 70, 13) * 0.5);
    p.setY(i, terrain.skinAt(x + px, z + pz) + 0.08 + rim - clamp01((r - 0.9) / 0.1) * 0.25);
  }
  const mesh = new THREE.Mesh(toCreasedNormals(g, Math.PI), material);
  mesh.position.set(x, 0, z);
  mesh.receiveShadow = true;
  return mesh;
}

/** Fires and stinking clouds from broken tanks, the stains they leave, and craters. */
export function createSpillsView(scene: THREE.Object3D, terrain: Terrain, craters: readonly Vec2[]) {
  if (craters.length > 0) {
    const soil = modelMaterial();
    for (const c of craters) scene.add(crater(c, terrain, soil));
  }
  const burnt = new THREE.MeshLambertMaterial({ color: 0x1c1518, transparent: true, opacity: 0.82, depthWrite: false });
  const filth = new THREE.MeshPhongMaterial({ color: 0x8fb02a, emissive: 0x2c3a08, shininess: 60, specular: 0x9fb070, transparent: true, opacity: 0.88, depthWrite: false });
  const stains = Array.from({ length: MAX_STAINS }, () => blot(burnt));
  /** The puddle each stain belongs to. */
  const owners: number[] = [];

  const max = MAX_STAINS;
  const flames = instanced(new THREE.ConeGeometry(0.5, 1.6, 7).translate(0, 0.7, 0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }), max * FLAMES);
  const cloud = (color: number, emissive: number, opacity: number, count: number): THREE.InstancedMesh =>
    instanced(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshLambertMaterial({ color, emissive, transparent: true, opacity, depthWrite: false }), count);
  const soot = cloud(0x2c2730, 0, 0.42, max * SOOT);
  const fumes = cloud(0x9dbf3a, 0x33460a, 0.3, max * FUMES);
  const all = [flames, soot, fumes];
  for (const m of all) m.castShadow = m.receiveShadow = false;
  scene.add(...stains, ...all);
  const color = new THREE.Color();

  return {
    update(sim: GameSim, time: number): void {
      for (const m of all) m.count = 0;
      for (const p of sim.town.puddles.slice(-max)) {
        if (!owners.includes(p.id)) {
          const mesh = stains[owners.length % max]!;
          owners.push(p.id);
          mesh.material = p.kind === 'fire' ? burnt : filth;
          mesh.visible = !p.on;
          if (!p.on) lay(mesh, p, terrain);
        }
        const strength = force(p);
        const { x, z } = p.pos;
        // A burning roof: flames keep to the building, and sit lower toward the eaves.
        const half = p.on && footprint(p.on);
        const roof = half && topOf(p.on!);
        const footing = (fx: number, fz: number): number => {
          if (!half || roof === null) return terrain.heightAt(fx, fz);
          const { pos, item } = p.on!;
          const across = Math.abs((fx - pos.x) * Math.cos(item.yaw) - (fz - pos.z) * Math.sin(item.yaw)) / half.x;
          return pos.y + roof * (0.97 - 0.4 * Math.min(1, across) ** 2);
        };
        const spot = (i: number, given: number): [number, number] => {
          const reach = half ? (given * Math.min(half.x, half.z)) / p.radius : given;
          const a = i * 2.4 + p.id;
          const r = p.radius * reach * Math.sqrt((i + 0.4) / FLAMES);
          return [x + Math.cos(a) * r, z + Math.sin(a) * r];
        };
        if (p.kind === 'fire') {
          for (let i = 0; i < FLAMES; i++) {
            const [fx, fz] = spot(i, 0.85);
            const flicker = 0.75 + 0.25 * Math.sin(time * 11 + i * 2.1) + 0.15 * Math.sin(time * 17 + i);
            const size = strength * (1.5 - (i / FLAMES) * 0.7);
            flames.setMatrixAt(flames.count, at(fx, footing(fx, fz), fz, Math.sin(time * 5 + i) * 0.12, i, Math.cos(time * 4 + i) * 0.12, size, size * 1.25 * flicker, size));
            flames.setColorAt(flames.count++, color.set(FIRE[i % FIRE.length]!));
          }
          for (let i = 0; i < SOOT; i++) {
            const age = (time * 0.3 + i / SOOT) % 1;
            const [sx, sz] = spot(i, 0.5);
            soot.setMatrixAt(soot.count++, at(sx + Math.sin(time + i) * age, p.pos.y + 2 + age * 7, sz + age * 1.5, 0, i, 0, strength * (0.5 + Math.sin(Math.PI * age) * 1.3)));
          }
        } else {
          for (let i = 0; i < FUMES; i++) {
            const age = (time * 0.16 + i * 0.37) % 1;
            const [sx, sz] = spot(i, 0.95);
            const puff = strength * Math.sin(Math.PI * age) * (1.5 + (i % 3) * 0.5);
            fumes.setMatrixAt(fumes.count++, at(sx + Math.sin(time * 0.7 + i) * 0.5, p.pos.y + 0.6 + age * 2.8, sz + Math.cos(time * 0.6 + i) * 0.5, 0, i, 0, puff));
          }
        }
      }
      for (const m of all) drawn(m);
    },
  };
}
