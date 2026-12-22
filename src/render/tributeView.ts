import * as THREE from 'three';
import { DECK } from '../config/containment';
import { ORBIT } from '../config/orbit';
import { TRIBUTE } from '../config/tribute';
import { clamp01 } from '../core/math';
import type { GameSim } from '../core/sim';
import type { Tribute } from '../systems/tribute';
import type { Swoop } from './arrival';
import { createDoor, createHall, fieldMaterial } from './deckView';
import { at, drawn, instanced, merged } from './geometry';

const STREAKS = 16;
const FIRE = [0xfff0c0, 0xffc04a, 0xff8a24, 0xff5a1a, 0xc8321a];
const SCRAP = [0x767fae, 0x59618a, 0xa9b2dc, 0x3a4064, 0x8d7bff];
const TURN = Math.PI * 2;
/** A ball of fire: brightest in the middle, and nothing left of it at the edge. */
const fireMaterial = (): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 vColor;
      varying vec3 vNormalView;
      varying vec3 vToEye;
      void main() {
        vColor = instanceColor;
        vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vNormalView = mat3(modelViewMatrix) * mat3(instanceMatrix) * normal;
        vToEye = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying vec3 vNormalView;
      varying vec3 vToEye;
      void main() {
        float facing = max(0.0, dot(normalize(vNormalView), normalize(vToEye)));
        gl_FragColor = vec4(vColor, 0.6 * facing * facing * facing);
        #include <colorspace_fragment>
      }`,
  });
/** The same scattered numbers every time, from 0 to 1. */
const scatter = (i: number, salt: number): number => {
  const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * The mothership on the night it turns on the ship: the cage in the middle, the pads where canisters come up,
 * airlocks that crack and blow open, and the end of it all. What is in `outside` stays when the mothership is gone.
 */
export function createTributeView(root: THREE.Object3D, outside: THREE.Object3D, tribute: Tribute, gl: THREE.WebGLRenderer) {
  const hall = createHall(root, gl, TRIBUTE.airlocks, []);
  const { height } = ORBIT.field;
  const cage = new THREE.Mesh(new THREE.CylinderGeometry(TRIBUTE.core.radius, TRIBUTE.core.radius, height * 2.8, 48, 1, true).translate(0, height * 1.4, 0), fieldMaterial());
  let breaking = 0;

  const flat = (color: number, opacity = 1): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const pads = tribute.racks.map((r) => {
    const pad = new THREE.Mesh(merged([new THREE.RingGeometry(2.3, 2.6, 36), new THREE.RingGeometry(2.8, 2.9, 36)]).rotateX(-Math.PI / 2), flat(0xff8a2c, 0.8));
    pad.position.set(r.x, 0.07, r.z);
    return pad;
  });

  const locks = tribute.airlocks.map((lock) => {
    const { door, lamps } = createDoor(lock);
    // Where to drop them: a target on the floor that beats while there is a canister to drop.
    const target = new THREE.Mesh(merged([new THREE.RingGeometry(2.2, 2.7, 40), new THREE.RingGeometry(0, 0.7, 24)]).rotateX(-Math.PI / 2), flat(0xff5a4a));
    target.position.set(lock.x, 0.09, lock.z);
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(DECK.airlock.radius * 1.1, 28).rotateX(-Math.PI / 2), flat(0x0c0a14, 0.75));
    scorch.position.set(lock.x, 0.06, lock.z);
    return { lock, door, lamps, target, scorch };
  });
  // Air rushing out through the gaps, taking everything along.
  const wind = instanced(new THREE.BoxGeometry(0.09, 0.09, 5), new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }), STREAKS * tribute.airlocks.length);
  wind.castShadow = wind.receiveShadow = false;
  root.add(cage, wind, ...pads, ...locks.flatMap((l) => [l.door, l.lamps, l.target, l.scorch]));

  const { debris, fireballs, flashSec, fireSec } = ORBIT.end;
  const glow = (opacity: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  const scrap = instanced(new THREE.BoxGeometry(5, 0.8, 3), new THREE.MeshLambertMaterial(), debris);
  const fire = instanced(new THREE.IcosahedronGeometry(1, 5), fireMaterial(), fireballs);
  const wave = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  const flash = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), glow(1));
  const last = [scrap, fire, wave, flash];
  for (const m of last) {
    m.castShadow = m.receiveShadow = m.visible = false;
    m.frustumCulled = false;
  }
  outside.add(...last);
  const color = new THREE.Color();
  for (let i = 0; i < debris; i++) scrap.setColorAt(i, color.set(SCRAP[i % SCRAP.length]!));
  for (let i = 0; i < fireballs; i++) fire.setColorAt(i, color.set(FIRE[i % FIRE.length]!));

  const swoop: Swoop = { eye: new THREE.Vector3(), look: new THREE.Vector3(), fov: ORBIT.end.camera.fov, portraitFov: ORBIT.end.camera.portraitFov, share: 0 };
  const middle = new THREE.Vector3();

  function explode(sec: number, eye: THREE.Vector3): void {
    for (const child of root.children) if (child !== outside && !hall.space.includes(child)) child.visible = false;
    for (const m of last) m.visible = true;
    // Pieces of hull and deck, from where they were, outward in all directions.
    for (let i = 0; i < debris; i++) {
      const [a, r] = [scatter(i, 1) * TURN, DECK.floor * Math.sqrt(scatter(i, 2))];
      const push = r + sec * (9 + 26 * scatter(i, 3)) + 22 * (1 - Math.exp(-sec * 3));
      const lift = (scatter(i, 4) - 0.45) * sec * 24;
      const [x, z] = [Math.sin(a) * push, Math.cos(a) * push];
      // Those close to the camera shrink, or they would hide the ship.
      const near = clamp01((Math.hypot(x - eye.x, lift - eye.y, z - eye.z) - 14) / 30);
      const size = (0.4 + scatter(i, 5) * 1.5) * clamp01((9 - sec) / 2) * near;
      scrap.setMatrixAt(i, at(x, lift, z, sec * scatter(i, 6) * 5 + i, a, sec * scatter(i, 7) * 4, size));
    }
    for (let i = 0; i < fireballs; i++) {
      const age = clamp01((sec - scatter(i, 8) * 1.1) / (fireSec * (0.5 + 0.5 * scatter(i, 9))));
      const [a, r] = [scatter(i, 10) * TURN, DECK.floor * 0.9 * Math.sqrt(scatter(i, 11)) * (0.8 + age * 0.7)];
      fire.setMatrixAt(i, at(Math.sin(a) * r, (scatter(i, 12) - 0.4) * 34 * age, Math.cos(a) * r, i, i, 0, 26 * Math.sin(Math.PI * Math.sqrt(age)) * (0.5 + scatter(i, 13))));
    }
    for (const m of [scrap, fire]) drawn(m);
    wave.scale.setScalar(DECK.floor * (0.4 + sec * 1.5));
    wave.material.opacity = 0.6 * clamp01(1 - sec / 3.5);
    flash.scale.setScalar(20 + 90 * clamp01(sec / flashSec) ** 0.5);
    flash.material.opacity = clamp01(1 - sec / flashSec) ** 1.5;
  }

  return {
    /** The view as the ship flies off: from ahead of it, looking back at the mothership. */
    farewell(sim: GameSim, ship: THREE.Vector3): Swoop | null {
      const t = sim.tribute;
      if (t?.phase !== 'free') return null;
      const { ahead, up, aside, swingSec } = ORBIT.end.camera;
      const [sin, cos] = [Math.sin(t.way), Math.cos(t.way)];
      const share = clamp01(t.phaseSec / swingSec);
      swoop.share = share * share * (3 - 2 * share);
      swoop.eye.set(ship.x + sin * ahead + cos * aside, ship.y + up, ship.z + cos * ahead - sin * aside);
      swoop.look.copy(ship).lerp(middle, 0.22);
      return swoop;
    },
    /** The deck trembles while it falls apart. */
    shake(sim: GameSim, camera: THREE.Camera, time: number): void {
      const t = sim.tribute;
      if (!t || t.exploded || (t.phase !== 'doomed' && t.phase !== 'free')) return;
      camera.position.x += Math.sin(time * 47) * 0.12;
      camera.position.y += Math.sin(time * 61) * 0.14;
      camera.updateMatrixWorld();
    },
    update(sim: GameSim, camera: THREE.Camera, time: number, dt: number): void {
      const t = sim.tribute;
      if (!t) return;
      hall.update(camera, time);
      if (t.exploded) return explode(t.phaseSec - TRIBUTE.away.blastAfterSec, camera.position);

      const { uTime, uFail } = cage.material.uniforms;
      uTime!.value = time;
      if (t.phase !== 'invited' && t.phase !== 'held') breaking += dt / ORBIT.field.failSec;
      uFail!.value = Math.min(1, breaking);
      cage.visible = t.phase !== 'invited' && breaking < 1;
      if (t.phase === 'held') cage.scale.y = Math.min(1, 0.05 + t.phaseSec * 3);

      const fighting = t.phase === 'fight';
      for (const pad of pads) pad.visible = fighting;
      const armed = sim.cargo.some((c) => c.prop === 'canister') || sim.beam.held.some((h) => h.kind === 'prop');
      const beat = 0.5 + 0.5 * Math.sin(time * 7);
      const blink = Math.sin(time * 18) > 0;
      wind.count = 0;
      for (const l of locks) {
        const { hits, openSec, angle } = l.lock;
        const open = openSec !== null;
        l.door.visible = !open;
        // A cracked door flickers.
        l.door.material.opacity = hits > 0 ? (blink ? 0.75 : 0.12) : 0.35;
        l.lamps.material.color.set(open ? 0x20140f : hits > 0 && blink ? 0xffffff : ORBIT.door.shut);
        l.target.visible = fighting && !open;
        l.target.material.opacity = armed ? 0.55 + 0.45 * beat : 0.25;
        l.target.scale.setScalar(armed ? 1 + 0.12 * beat : 1);
        l.scorch.visible = hits > 0 || open;
        if (!open) continue;
        // Strong at first, then a steady draft.
        const force = 0.35 + 0.65 * clamp01(1.5 - openSec / 4);
        for (let i = 0; i < STREAKS; i++) {
          const age = (time * (0.9 + scatter(i, 1) * 0.6) * (0.5 + force) + scatter(i, 2)) % 1;
          const r = 48 + age * 48;
          const aside = (scatter(i, 3) - 0.5) * (24 * (1 - age) ** 2 + 6);
          const [x, z] = [Math.sin(angle) * r + Math.cos(angle) * aside, Math.cos(angle) * r - Math.sin(angle) * aside];
          wind.setMatrixAt(wind.count++, at(x, 0.6 + scatter(i, 4) * 3.6, z, 0, angle, 0, force * Math.sin(Math.PI * age)));
        }
      }
      drawn(wind);
    },
    dispose: hall.dispose,
  };
}
