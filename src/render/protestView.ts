import * as THREE from 'three';
import { PROTEST } from '../config/protest';
import type { ProtestLayout } from '../world/protest';
import type { Terrain } from '../world/terrain';
import { bannerTexture, signTexture } from './signs';

/** The banner across the back of the stage, and big signs leaning against the backdrop behind the speaker. */
export function createProtestView(scene: THREE.Object3D, protest: ProtestLayout, terrain: Terrain): THREE.Group {
  const { height: h, halfWidth: w } = PROTEST.stage;
  const group = new THREE.Group();
  const { stage } = protest;
  group.position.set(stage.x, terrain.groundAt(stage.x, stage.z), stage.z);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.75, w * 0.33), new THREE.MeshLambertMaterial({ map: bannerTexture() }));
  banner.position.set(0, h + 3.1, 0.31);
  group.add(banner);
  const picks = [1, 0, 3, 2];
  picks.forEach((k, i) => {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.12), new THREE.MeshLambertMaterial({ map: signTexture(PROTEST.signs[k]!, k) }));
    const x = (i - (picks.length - 1) / 2) * 2.4;
    sign.position.set(x, h + 0.62 + (i % 2) * 0.08, 0.45);
    sign.rotation.set(-0.12, 0, (i - 1.5) * 0.04);
    sign.castShadow = true;
    group.add(sign);
  });
  scene.add(group);
  return group;
}
