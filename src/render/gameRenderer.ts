import * as THREE from 'three';
import { VIEW } from '../config/view';
import { lerp, type Vec3 } from '../core/math';
import type { GameSim } from '../core/sim';
import { createFollowCamera } from './followCamera';
import { createGlowsView } from './glowsView';
import { disposeTree } from './geometry';
import { createLighting } from './lighting';
import { createMarkersView } from './markersView';
import { createMesasView } from './mesasView';
import { createMothershipView } from './mothershipView';
import { createPeopleView } from './peopleView';
import { createPhysicsDebugView } from './physicsDebugView';
import { createPropsView } from './propsView';
import { createPursuersView } from './pursuersView';
import { createSceneryView } from './sceneryView';
import { createShipView } from './shipView';
import { createWreckingView } from './wreckingView';

/** Room for police on foot, on top of the people who start in the level. */
const MAX_OFFICERS = 24;

/** Where something is on screen, in pixels, and whether it can be seen. */
export interface ScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}

/** Draws a GameSim. Reads the simulation, and never changes it. */
export class GameRenderer {
  private readonly gl: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly follow = createFollowCamera();
  private readonly lighting = createLighting(this.scene);
  private readonly debug = createPhysicsDebugView(this.scene);
  private level: ReturnType<GameRenderer['buildLevel']> | null = null;
  private readonly shipPos = new THREE.Vector3();
  private readonly projected = new THREE.Vector3();
  private time = 0;
  private snap = true;

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.shadowMap.enabled = true;
    this.resize();
    window.addEventListener('resize', this.resize);
  }

  /** Swaps in a new level and frees the old one. */
  setLevel(sim: GameSim): void {
    if (this.level) {
      this.level.markers.dispose();
      disposeTree(this.level.root);
    }
    this.level = this.buildLevel(sim);
    this.snap = true;
  }

  render(sim: GameSim, alpha: number, dt: number): void {
    this.time += dt;
    const { pos, prevPos, vel } = sim.ship;
    this.shipPos.set(lerp(prevPos.x, pos.x, alpha), lerp(prevPos.y, pos.y, alpha), lerp(prevPos.z, pos.z, alpha));
    this.follow.update(this.shipPos, vel, dt, this.snap);
    this.snap = false;
    this.lighting.update(sim.progress, this.shipPos, this.follow.extraDistance());
    if (this.level) {
      this.level.scenery.update(this.time, this.shipPos);
      this.level.mesas.update(this.shipPos, dt);
      this.level.props.update(sim.items, alpha);
      this.level.markers.update(sim, alpha, this.time);
      this.level.ship.update(sim, this.shipPos, this.time, dt);
      this.level.pursuers.update(sim, this.shipPos, alpha, this.time);
      this.level.people.update(sim.items, this.level.pursuers.riders, alpha, this.time, this.shipPos);
      this.level.glows.update(sim, this.follow.camera, this.time);
      this.level.wrecking.update(sim, this.time);
      this.level.mothership.update(sim, this.time);
    }
    this.debug.update(sim.world);
    this.gl.render(this.scene, this.follow.camera);
  }

  toScreen(p: Vec3): ScreenPoint {
    const v = this.projected.set(p.x, p.y, p.z).project(this.follow.camera);
    return {
      x: ((v.x + 1) / 2) * window.innerWidth,
      y: ((1 - v.y) / 2) * window.innerHeight,
      visible: Math.abs(v.x) < 0.92 && Math.abs(v.y) < 0.88,
    };
  }

  togglePhysicsWireframe(): void {
    this.debug.toggle();
  }
  get stats(): { drawCalls: number; triangles: number } {
    return { drawCalls: this.gl.info.render.calls, triangles: this.gl.info.render.triangles };
  }

  private buildLevel(sim: GameSim) {
    const root = new THREE.Group();
    this.scene.add(root);
    return {
      root,
      scenery: createSceneryView(root, sim.layout, sim.terrain, sim.seed, sim.town.structures),
      mesas: createMesasView(root, sim.terrain),
      people: createPeopleView(root, sim.layout.people.length + sim.layout.indoors.length + MAX_OFFICERS),
      props: createPropsView(root, sim.layout.props.length),
      markers: createMarkersView(root, sim.layout.people.length + sim.layout.indoors.length, sim.shelters.length),
      pursuers: createPursuersView(root),
      glows: createGlowsView(root),
      wrecking: createWreckingView(root),
      ship: createShipView(root, sim.terrain),
      mothership: createMothershipView(
        root,
        sim.level.mothership,
        sim.terrain.heightAt(sim.level.mothership.x, sim.level.mothership.z),
      ),
    };
  }

  private readonly resize = (): void => {
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio, VIEW.maxPixelRatio));
    this.gl.setSize(window.innerWidth, window.innerHeight);
    this.follow.resize(window.innerWidth, window.innerHeight);
  };
}
