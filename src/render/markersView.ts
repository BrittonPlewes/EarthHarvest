import * as THREE from 'three';
import { bodyOf, getArchetype } from '../config/npcs';
import { OBSTACLES } from '../config/props';
import { VIEW } from '../config/view';
import type { GameSim } from '../core/sim';
import { instanced } from './geometry';

type Draw = (c: CanvasRenderingContext2D) => void;

const glyph =
  (text: string, color: string): Draw =>
  (c) => {
    c.font = '900 108px "Trebuchet MS", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = 18;
    c.strokeStyle = '#141030';
    c.strokeText(text, 64, 68);
    c.fillStyle = color;
    c.fillText(text, 64, 68);
  };

/** A pair of eyes peeking out of the dark. */
const eyes: Draw = (c) => {
  c.fillStyle = '#141030';
  c.beginPath();
  c.roundRect(6, 30, 116, 68, 34);
  c.fill();
  for (const x of [42, 86]) {
    c.fillStyle = '#fff';
    c.beginPath();
    c.ellipse(x, 64, 17, 23, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#141030';
    c.beginPath();
    c.arc(x, 56, 9, 0, Math.PI * 2);
    c.fill();
  }
};

const phone: Draw = (c) => {
  c.fillStyle = '#ff5a5a';
  c.beginPath();
  c.arc(64, 64, 58, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#fff';
  c.lineCap = 'butt';
  // A handset: a curved grip with a chunky pad at each end.
  c.lineWidth = 15;
  c.beginPath();
  c.arc(88, 40, 50, Math.PI * 0.6, Math.PI * 0.9);
  c.stroke();
  c.lineWidth = 27;
  for (const [from, to] of [[0.52, 0.64], [0.86, 0.98]] as const) {
    c.beginPath();
    c.arc(88, 40, 45, Math.PI * from, Math.PI * to);
    c.stroke();
  }
};

/** Signs over people's heads (white ? curious, yellow ? suspicious, orange ?! alarmed, red ! panic) and over occupied shelters (eyes). */
export function createMarkersView(scene: THREE.Object3D, people: number, shelters: number) {
  const textures: THREE.Texture[] = [];
  const layer = (draw: Draw, capacity: number): THREE.InstancedMesh => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const c = canvas.getContext('2d');
    if (c) draw(c);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    textures.push(map);
    const mesh = instanced(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false }),
      capacity,
    );
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.renderOrder = 6;
    scene.add(mesh);
    return mesh;
  };
  const signs = {
    curious: { mesh: layer(glyph('?', '#ffffff'), people), size: 1.1 },
    suspicious: { mesh: layer(glyph('?', '#ffe46b'), people), size: 1.5 },
    alarmed: { mesh: layer(glyph('?!', '#ffa23e'), people), size: 1.8 },
    aware: { mesh: layer(glyph('!', '#ff5a5a'), people), size: 2.1 },
  };
  const hiding = layer(eyes, shelters);
  const calling = layer(phone, shelters);

  // The camera angle never changes, so one fixed rotation always faces it.
  const facing = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(-VIEW.camera.pitch, VIEW.camera.yaw, 0, 'YXZ'),
  );
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const matrix = new THREE.Matrix4();

  return {
    update(sim: GameSim, alpha: number, time: number): void {
      const counts = new Map([...Object.values(signs).map((s) => s.mesh), hiding, calling].map((m) => [m, 0]));
      const put = (mesh: THREE.InstancedMesh, size: number): void => {
        const n = counts.get(mesh) ?? 0;
        mesh.setMatrixAt(n, matrix.compose(pos, facing, scale.setScalar(size)));
        counts.set(mesh, n + 1);
      };
      for (const p of sim.items) {
        if (p.kind !== 'person' || p.npc.mode !== 'walking' || p.npc.level === 'relaxed' || p.npc.orders) continue;
        const archetype = getArchetype(p.npc.archetype);
        // Animals are always a bit nervous, so only their fear gets a sign.
        if (archetype.species && p.npc.level !== 'aware') continue;
        pos.set(p.prevPos.x, p.prevPos.y, p.prevPos.z).lerp(p.pos, alpha);
        pos.y += archetype.species ? bodyOf(archetype).stand + 0.9 : 2.1;
        const { mesh } = signs[p.npc.level];
        const size = signs[p.npc.level].size * (archetype.species ? 0.6 : 1);
        put(mesh, p.npc.level === 'aware' ? size + Math.sin(time * 12) * 0.15 : size);
      }
      const onPhone = new Set(
        sim.items.map((i) => (i.kind === 'person' && i.npc.callingSec !== null ? i.npc.shelter : null)),
      );
      for (const s of sim.shelters) {
        if (s.occupants === 0) continue;
        pos.set(s.x, s.y + OBSTACLES[s.kind].halfHeight * 2 + 1.2, s.z);
        if (s.rallySec !== null) put(signs.aware.mesh, 2.6 + Math.sin(time * 14) * 0.3);
        else if (onPhone.has(s)) put(calling, 2.1 + Math.sin(time * 16) * 0.2);
        else put(hiding, 1.9);
      }
      for (const [mesh, n] of counts) {
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose: (): void => textures.forEach((t) => t.dispose()),
  };
}
