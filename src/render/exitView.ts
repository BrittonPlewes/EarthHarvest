import * as THREE from 'three';
import { JOURNEY, type JourneyConfig } from '../config/journey';
import { VIEW } from '../config/view';
import type { GameSim } from '../core/sim';
import { createDrape } from './drape';
import { at, merged, painted } from './geometry';
import { modelMaterial, NEON, SATIN } from './modelMaterial';
import { ball, bar, roundBox } from './models/shapes';

const GREEN = 0x8dffb0;
const BOARD = { width: 12.5, height: 5.2, middle: 6.4 } as const;
const RAISED = 1.35;

/** A highway sign: where the road goes, how far it is, and which way. */
function signTexture({ next, miles }: JourneyConfig, points: -1 | 1): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [1000, 416];
  const c = canvas.getContext('2d');
  if (c) {
    c.fillStyle = '#0f6b45';
    c.fillRect(0, 0, 1000, 416);
    c.strokeStyle = '#f4fff8';
    c.lineWidth = 12;
    c.beginPath();
    c.roundRect(18, 18, 964, 380, 36);
    c.stroke();
    c.fillStyle = '#f4fff8';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    let size = 132;
    do c.font = `900 ${(size -= 4)}px "Trebuchet MS", sans-serif`;
    while (c.measureText(next).width > 880);
    c.fillText(next, 500, 140);
    c.font = '800 96px "Trebuchet MS", sans-serif';
    c.fillText(`${miles} miles`, 500 - points * 110, 298);
    // The arrow.
    c.translate(500 + points * 300, 292);
    c.scale(points, 1);
    c.beginPath();
    for (const [x, y] of [[-110, -20], [10, -20], [10, -62], [110, 0], [10, 62], [10, 20], [-110, 20]] as const) c.lineTo(x, y);
    c.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** The way out: a big lit sign, and a barrier across the road that opens once the quota is met. */
export function createExitView(scene: THREE.Object3D, sim: GameSim) {
  const { journey, road } = sim.layout;
  const config = sim.level.journey;
  if (!journey || !road || !config) return { update: (): void => {}, dispose: (): void => {} };
  const ground = (x: number, z: number): number => sim.terrain.skinAt(x, z);

  const { sign, exit } = journey;
  const map = signTexture(config, sign.points);
  const board = new THREE.Group();
  board.position.set(sign.x, ground(sign.x, sign.z), sign.z);
  board.rotation.y = VIEW.camera.yaw;
  const frame = new THREE.Mesh(
    merged([
      ...[-1, 1].map((s) => bar([s * JOURNEY.sign.postGap, -1, -0.25], [s * JOURNEY.sign.postGap, BOARD.middle + 2, -0.25], JOURNEY.sign.post.radius * 0.7, 0x8d93a5, SATIN)),
      painted(roundBox(BOARD.width + 0.5, BOARD.height + 0.5, 0.3, 0.14, 2), 0xcfd5e2, at(0, BOARD.middle, -0.05), SATIN),
      // Lamps on arms along the top.
      ...[-4.5, -1.5, 1.5, 4.5].flatMap((x) => [
        bar([x, BOARD.middle + BOARD.height / 2, 0], [x, BOARD.middle + BOARD.height / 2 + 0.7, 1], 0.06, 0x4a4f60),
        painted(ball(0.22, 10), 0xfff0c0, at(x, BOARD.middle + BOARD.height / 2 + 0.6, 1), NEON),
      ]),
    ]),
    modelMaterial(),
  );
  frame.castShadow = true;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.width, BOARD.height), new THREE.MeshBasicMaterial({ map }));
  face.position.set(0, BOARD.middle, 0.13);
  board.add(frame, face);

  // The barrier swings up at one side of the road.
  const across = road.halfWidth + 1;
  const gate = new THREE.Group();
  gate.position.set(exit.x, ground(exit.x, exit.z), exit.z);
  gate.rotation.y = Math.atan2(exit.dir.x, exit.dir.z);
  const posts = new THREE.Mesh(
    merged([-1, 1].flatMap((s) => [painted(roundBox(0.7, 1.7, 0.7, 0.12, 2), 0xf2c53d, at(s * across, 0.75, 0), SATIN), painted(ball(0.2, 10), 0xff4030, at(s * across, 1.75, 0), NEON)])),
    modelMaterial(),
  );
  const length = across * 2;
  const pole = new THREE.Mesh(
    merged(
      Array.from({ length: 8 }, (_, i) => painted(new THREE.CylinderGeometry(0.15, 0.15, length / 8, 10), i % 2 ? 0xf6f2ea : 0xe0443a, at((i + 0.5) * (length / 8), 0, 0, 0, 0, Math.PI / 2), SATIN)),
    ),
    modelMaterial(),
  );
  pole.position.set(-across, 1.2, 0);
  posts.castShadow = pole.castShadow = true;
  gate.add(posts, pole);

  const light = (opacity: number): THREE.MeshBasicMaterial =>
    new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const { exitRadius } = JOURNEY;
  const ring = new THREE.Mesh(new THREE.RingGeometry(exitRadius - 0.4, exitRadius, 56).rotateX(-Math.PI / 2), light(0.8));
  const column = new THREE.Mesh(new THREE.CylinderGeometry(exitRadius, exitRadius, 16, 40, 1, true).translate(0, 8, 0), light(0.1));
  createDrape(ring, sim.terrain, 0.25)(exit.x, exit.z);
  column.position.copy(gate.position);
  scene.add(board, gate, ring, column);

  let open = 0;
  return {
    update(now: GameSim, time: number, dt: number): void {
      open += ((now.quotaMet ? 1 : 0) - open) * (1 - Math.exp(-3 * dt));
      pole.rotation.z = open * RAISED;
      ring.visible = column.visible = now.quotaMet;
      const pulse = 0.5 + Math.sin(time * 4) * 0.5;
      ring.material.opacity = (0.5 + pulse * 0.4) * open;
      column.material.opacity = (0.07 + pulse * 0.06) * open;
    },
    dispose: (): void => map.dispose(),
  };
}
