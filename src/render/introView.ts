import * as THREE from 'three';
import { INTRO } from '../config/intro';
import { AIR_FRAGMENT, CLOUDS_FRAGMENT, createStars, EARTH_FRAGMENT, SURFACE_VERTEX } from './earth';
import { disposeTree } from './geometry';
import { createSaucer } from './shipView';

/** The opening picture: the player's saucer high above the Earth, among the stars. Only for looks. */
export function createIntroView() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(INTRO.space);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2000);
  const sun = new THREE.Vector3(...INTRO.sunFrom).normalize();
  const { radius, center } = INTRO.earth;

  const sunUniform = { value: sun };
  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 128, 64),
    new THREE.ShaderMaterial({ uniforms: { uSun: sunUniform, uRadius: { value: radius } }, vertexShader: SURFACE_VERTEX, fragmentShader: EARTH_FRAGMENT }),
  );
  const time = { value: 0 };
  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.006, 96, 48),
    new THREE.ShaderMaterial({ uniforms: { uSun: sunUniform, uTime: time }, vertexShader: SURFACE_VERTEX, fragmentShader: CLOUDS_FRAGMENT, transparent: true, depthWrite: false }),
  );
  const air = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.05, 96, 48),
    new THREE.ShaderMaterial({ uniforms: { uSun: sunUniform }, vertexShader: SURFACE_VERTEX, fragmentShader: AIR_FRAGMENT, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  const globe = new THREE.Group();
  globe.add(earth, clouds);
  globe.rotation.set(INTRO.earth.lean, 0, INTRO.earth.tilt);
  globe.position.set(...center);
  air.position.set(...center);
  scene.add(globe, air);

  scene.add(createStars(INTRO.stars, 900, INTRO.starSeed));

  const saucer = createSaucer();
  saucer.ship.rotation.x = 0.18;
  scene.add(saucer.ship);
  const sunLight = new THREE.DirectionalLight(0xfff2dc, 2.2);
  sunLight.position.copy(sun).multiplyScalar(50);
  // Earthlight from below, blue.
  const earthLight = new THREE.DirectionalLight(0x6fa8ff, 0.7);
  earthLight.position.set(0, -1, 0.3);
  scene.add(sunLight, earthLight, new THREE.AmbientLight(0x404a70, 0.9));

  let t = 0;
  // The dive ends in a flash of evening light, which the night's own arrival takes over from.
  const flash = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.MeshBasicMaterial({ color: INTRO.dive.flash, transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
  );
  flash.position.z = -0.5;
  flash.renderOrder = 10;
  camera.add(flash);
  scene.add(camera);

  // Where the dive meets the ground: the point of the Earth that faces the camera.
  const from = new THREE.Vector3(...INTRO.camera.from);
  const at = new THREE.Vector3(...INTRO.camera.at);
  const middle = new THREE.Vector3(...center);
  const landing = from.clone().sub(middle).normalize().multiplyScalar(radius).add(middle);
  const start = new THREE.Vector3();
  const look = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const chaseEye = new THREE.Vector3();
  const behind = new THREE.Vector3(...INTRO.dive.behind);
  /** Seconds since Descend was pressed, or null before. */
  let dive: number | null = null;

  let width = 1;
  let height = 1;
  return {
    scene,
    camera,
    /** Sends the saucer down to the Earth. */
    descend(): void {
      if (dive !== null) return;
      dive = 0;
      start.copy(saucer.ship.position);
    },
    /** True once the dive is over. */
    get landed(): boolean {
      return dive !== null && dive >= INTRO.dive.sec;
    },
    update(dt: number): void {
      t += dt;
      time.value = t;
      globe.rotation.y = t * INTRO.earth.spin;
      const { bob, sway } = INTRO.ship;
      const wide = width / height > 1.1;
      // On a wide screen the words sit to the right and the ship to the left; on a tall one, the words below.
      let shift = wide ? INTRO.camera.wideShift : 0;
      let lift = wide ? 0 : INTRO.camera.tallLift;
      if (dive === null) {
        saucer.ship.position.set(Math.sin(t * 0.37) * sway, Math.sin(t * 0.9) * bob, 0);
        saucer.ship.rotation.set(0.18, t * 0.25, Math.sin(t * 0.6) * 0.05);
        camera.position.copy(from);
        camera.lookAt(at);
      } else {
        dive += dt;
        const s = Math.min(1, dive / INTRO.dive.sec);
        // The words are gone, so the picture comes back to the middle.
        const settle = 1 - Math.min(1, s / 0.3) ** 2;
        shift *= settle;
        lift *= settle;
        // Slow at first, then faster and faster.
        const fall = s ** 2.4;
        saucer.ship.position.lerpVectors(start, landing, fall);
        saucer.ship.rotation.set(0.18 + 0.5 * Math.min(1, s * 2), t * 0.25 + dive * dive * 3, 0);
        // The camera chases the saucer from above and behind, so it stays in the picture while the Earth grows.
        const ship = saucer.ship.position;
        const chase = Math.min(1, s / 0.4) ** 2;
        eye.lerpVectors(from, chaseEye.copy(ship).add(behind), chase);
        look.lerpVectors(at, ship, Math.min(1, s / 0.25));
        camera.position.copy(eye);
        camera.lookAt(look);
        const fade = Math.max(0, (s - INTRO.dive.fadeFrom) / (1 - INTRO.dive.fadeFrom));
        (flash.material as THREE.MeshBasicMaterial).opacity = fade;
      }
      saucer.update(t);
      camera.setViewOffset(width, height, shift * width, lift * height, width, height);
    },
    resize(w: number, h: number): void {
      width = Math.max(1, w);
      height = Math.max(1, h);
      camera.aspect = width / height;
      // A tall screen needs a wider view to keep the ship and the curve of the Earth in the picture.
      camera.fov = width / height < 1 ? INTRO.camera.tallFov : INTRO.camera.fov;
      camera.updateProjectionMatrix();
    },
    dispose(): void {
      disposeTree(scene);
    },
  };
}
