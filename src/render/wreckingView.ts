import * as THREE from 'three';
import { WRECKING } from '../config/structures';
import type { GameSim } from '../core/sim';
import { at, instanced } from './geometry';

const MAX_BURSTS = 8;
const CHUNKS = 14;
const CLOUDS = 7;
const MAX_SMOKE = 60;
const PUFFS = 4;
/** Wrecks that keep smoking. */
const SMOLDERS: ReadonlySet<string> = new Set(['camperVan', 'flowerVan', 'trailer', 'stage', 'truck', 'diner', 'fuelPump']);
const DEBRIS = [0xb98a5a, 0x8d8794, 0xe7e3ee, 0x5d4a44];
const FILTH = [0x7d9a26, 0x95b52f, 0x5f7320];
const FIRE = [0xfff0a0, 0xffb02e, 0xff6a1f];

/** Dust, flying debris, fireballs, and the smoke that hangs over wrecks. */
export function createWreckingView(scene: THREE.Object3D) {
  const chunks = instanced(new THREE.BoxGeometry(0.5, 0.35, 0.4), new THREE.MeshLambertMaterial(), MAX_BURSTS * CHUNKS);
  const puff = (color: number, opacity: number, count: number): THREE.InstancedMesh => {
    const material = new THREE.MeshLambertMaterial({ color, transparent: true, opacity, depthWrite: false });
    return instanced(new THREE.IcosahedronGeometry(1, 1), material, count);
  };
  const dust = puff(0xffffff, 0.5, MAX_BURSTS * CLOUDS);
  const smoke = puff(0x3a3544, 0.5, MAX_SMOKE);
  const fire = instanced(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false }),
    MAX_BURSTS * CLOUDS,
  );
  const all = [chunks, dust, smoke, fire];
  for (const m of [dust, smoke, fire]) m.castShadow = m.receiveShadow = false;
  scene.add(...all);
  const color = new THREE.Color();

  return {
    update(sim: GameSim, time: number): void {
      for (const m of all) m.count = 0;
      for (const b of sim.town.bursts.slice(-MAX_BURSTS)) {
        const t = b.ageSec;
        const share = t / WRECKING.burstSec;
        const ground = sim.terrain.heightAt(b.pos.x, b.pos.z);
        const explosion = b.kind === 'explosion';
        const splat = b.kind === 'splat';
        const force = b.kind === 'hit' ? 4 : explosion ? 13 : splat ? 10 : 7;
        for (let i = 0; i < (b.kind === 'hit' ? CHUNKS / 2 : CHUNKS); i++) {
          // Scattered evenly, but different for every crash.
          const a = i * 2.4 + b.id;
          const speed = force * (0.5 + ((i * 7 + b.id) % 5) * 0.12);
          const reach = b.size * 0.4 + speed * 0.6 * t;
          const y = Math.max(ground + 0.15, b.pos.y + speed * t - 11 * t * t);
          chunks.setMatrixAt(chunks.count, at(b.pos.x + Math.cos(a) * reach, y, b.pos.z + Math.sin(a) * reach, t * 7 + i, a, t * 5, 1.1 * (1 - share ** 4)));
          chunks.setColorAt(chunks.count++, color.set(explosion ? 0x3a3138 : splat ? FILTH[i % FILTH.length]! : DEBRIS[i % DEBRIS.length]!));
        }
        const spread = b.size * (0.35 + 0.65 * Math.sqrt(share));
        for (let i = 0; i < CLOUDS; i++) {
          const a = i * 2.4 + b.id * 1.3;
          const r = i === 0 ? 0 : spread * (0.6 + (i % 3) * 0.2);
          const grown = (0.4 + b.size * 0.3) * Math.sin(Math.PI * Math.min(1, share * 0.85 + 0.15));
          dust.setColorAt(dust.count, color.set(splat ? 0x9dbf3a : 0xd9b48a));
          dust.setMatrixAt(dust.count++, at(b.pos.x + Math.cos(a) * r, ground + 0.5 + share * 2.5, b.pos.z + Math.sin(a) * r, 0, a, 0, grown));
          if (!explosion || t > 0.7) continue;
          const burn = Math.sin(Math.PI * Math.min(1, t / 0.7 + 0.12));
          fire.setMatrixAt(fire.count, at(b.pos.x + Math.cos(a) * r * 0.6, ground + 1 + t * 5 + (i % 3) * 0.8, b.pos.z + Math.sin(a) * r * 0.6, a, a, 0, b.size * 0.42 * burn));
          fire.setColorAt(fire.count++, color.set(FIRE[i % FIRE.length]!));
        }
      }
      for (const s of sim.town.structures) {
        if (!s.wrecked || !SMOLDERS.has(s.item.kind)) continue;
        for (let k = 0; k < PUFFS && smoke.count < MAX_SMOKE; k++) {
          const age = (time * 0.35 + k / PUFFS + s.pos.x * 0.37) % 1;
          const sway = Math.sin(time + k * 2) * 0.5 * age;
          smoke.setMatrixAt(smoke.count++, at(s.pos.x + sway, s.pos.y + 0.8 + age * 5, s.pos.z + sway, 0, k, 0, 0.3 + Math.sin(Math.PI * age) * 0.8));
        }
      }
      for (const m of all) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    },
  };
}
