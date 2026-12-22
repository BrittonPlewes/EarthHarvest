import * as THREE from 'three';
import { bodyOf, getArchetype } from '../config/npcs';
import { OBSTACLES } from '../config/props';
import { VIEW } from '../config/view';
import { dist2d } from '../core/math';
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

/** A pink heart: somebody who is enjoying the show. */
const heart: Draw = (c) => {
  const shape = (): void => {
    c.beginPath();
    c.moveTo(64, 112);
    c.bezierCurveTo(14, 78, 4, 46, 24, 26);
    c.bezierCurveTo(40, 10, 60, 18, 64, 38);
    c.bezierCurveTo(68, 18, 88, 10, 104, 26);
    c.bezierCurveTo(124, 46, 114, 78, 64, 112);
    c.closePath();
  };
  c.lineJoin = 'round';
  c.lineWidth = 16;
  c.strokeStyle = '#141030';
  shape();
  c.stroke();
  c.fillStyle = '#ff5fa2';
  c.fill();
  // A shine on the upper left.
  c.fillStyle = 'rgba(255, 255, 255, 0.55)';
  c.beginPath();
  c.ellipse(36, 40, 9, 14, -0.6, 0, Math.PI * 2);
  c.fill();
};

/** One eye, wide open: somebody who won't be fooled. */
const eye: Draw = (c) => {
  for (const [grow, color] of [[10, '#141030'], [0, '#fff']] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(10 - grow * 0.9, 64);
    c.quadraticCurveTo(64, 4 - grow * 2, 118 + grow * 0.9, 64);
    c.quadraticCurveTo(64, 124 + grow * 2, 10 - grow * 0.9, 64);
    c.fill();
  }
  for (const [r, color] of [[25, '#a06bff'], [12, '#141030']] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(64, 64, r, 0, Math.PI * 2);
    c.fill();
  }
};

/** A green face that is about to be sick. */
const queasy: Draw = (c) => {
  c.fillStyle = '#141030';
  c.beginPath();
  c.arc(64, 64, 60, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#a6d636';
  c.beginPath();
  c.arc(64, 64, 51, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#26400c';
  c.lineWidth = 9;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  for (const [x, way] of [[42, 1], [86, -1]] as const) {
    c.moveTo(x - 9 * way, 38);
    c.lineTo(x + 8 * way, 48);
    c.lineTo(x - 9 * way, 58);
  }
  c.moveTo(34, 86);
  for (let x = 34; x <= 94; x += 4) c.lineTo(x, 86 + Math.sin((x - 34) / 5) * 6);
  c.stroke();
};

/** Signs over people's heads (a heart for the charmed until they panic, white ? curious, yellow ? suspicious, orange ?! alarmed, red ! panic, a green face for those who are gagging, an eye for skeptics near a disguised ship) and over occupied shelters (eyes). */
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
  const loving = layer(heart, people);
  const gagging = layer(queasy, people);
  const doubting = layer(eye, people);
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
      const counts = new Map([...Object.values(signs).map((s) => s.mesh), loving, gagging, doubting, hiding, calling].map((m) => [m, 0]));
      const put = (mesh: THREE.InstancedMesh, size: number): void => {
        const n = counts.get(mesh) ?? 0;
        mesh.setMatrixAt(n, matrix.compose(pos, facing, scale.setScalar(size)));
        counts.set(mesh, n + 1);
      };
      for (const p of sim.items) {
        if (p.kind !== 'person' || p.npc.mode !== 'walking' || p.npc.guard) continue;
        const sick = p.npc.sickSec > 0;
        const archetype = getArchetype(p.npc.archetype);
        const doubts = archetype.skeptic && sim.disguisedAs !== null && dist2d(p.pos, sim.ship.pos) < sim.disguisedAs.notice;
        if (!sick && !doubts && (p.npc.level === 'relaxed' || p.npc.orders)) continue;
        // Animals are always a bit nervous, so only their fear gets a sign.
        if (archetype.species && !sick && p.npc.level !== 'aware') continue;
        pos.set(p.prevPos.x, p.prevPos.y, p.prevPos.z).lerp(p.pos, alpha);
        pos.y += archetype.species ? bodyOf(archetype).stand + 0.9 : 2.1;
        if (sick) {
          put(gagging, (1.7 + Math.sin(time * 5 + p.id) * 0.12) * (archetype.species ? 0.6 : 1));
          continue;
        }
        if (doubts) {
          put(doubting, 1.8 + Math.sin(time * 6) * 0.12);
          continue;
        }
        const level = p.npc.level as keyof typeof signs;
        if (archetype.charmed && level !== 'aware') {
          // It beats, and grows as they watch more closely.
          put(loving, signs[level].size * 0.9 * (1 + 0.12 * Math.max(0, Math.sin(time * 7 + p.id)) ** 4));
          continue;
        }
        const { mesh } = signs[level];
        const size = signs[level].size * (archetype.species ? 0.6 : 1);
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
