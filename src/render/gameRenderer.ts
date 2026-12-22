import * as THREE from 'three';
import { ARRIVAL } from '../config/journey';
import { VIEW } from '../config/view';
import { lerp, type Vec3 } from '../core/math';
import type { GameSim } from '../core/sim';
import type { Biome } from '../config/level';
import type { RaceSim } from '../systems/race';
import type { RoadSign } from '../systems/roadSigns';
import { beamRadius } from '../systems/beam';
import { brightness } from '../systems/dayClock';
import { bearingTo, type Bearing } from './bearing';
import { createArrival } from './arrival';
import { createAnimalsView } from './animalsView';
import { createCountrysideView } from './countrysideView';
import { createRodeoView } from './rodeoView';
import { createProtestView } from './protestView';
import { isTouchDevice } from './device';
import { createDeckView } from './deckView';
import { createTributeView } from './tributeView';
import { ORBIT } from '../config/orbit';
import { TRIBUTE } from '../config/tribute';
import { createDisguiseView } from './disguiseView';
import { createExitView } from './exitView';
import { createFollowCamera } from './followCamera';
import { createGlowsView } from './glowsView';
import { createSonarView } from './sonarView';
import { disposeTree } from './geometry';
import { createLampsView } from './lampsView';
import { createLighting } from './lighting';
import { createMarkersView } from './markersView';
import { createMesasView } from './mesasView';
import { createMothershipView } from './mothershipView';
import { createPeopleView } from './peopleView';
import { createPhysicsDebugView } from './physicsDebugView';
import { createPropsView } from './propsView';
import { createRaceView } from './raceView';
import { createIntroView } from './introView';
import { createUnloadView } from './unloadView';
import type { SimEvent } from '../core/events';
import { createPursuersView } from './pursuersView';
import { createSceneryView } from './sceneryView';
import { createSharpness } from './sharpness';
import { createSpillsView } from './spillsView';
import { createShipView } from './shipView';
import { createViewArea } from './viewArea';
import { createWreckingView } from './wreckingView';

/** Room for police on foot, on top of the people who start in the level. */
const MAX_OFFICERS = 24;

/** Draws a GameSim. Reads the simulation, and never changes it. */
export class GameRenderer {
  private readonly gl: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly follow = createFollowCamera();
  private readonly lighting = createLighting(this.scene);
  private readonly debug = createPhysicsDebugView(this.scene);
  private level: ReturnType<GameRenderer['buildLevel']> | null = null;
  private race: ReturnType<typeof createRaceView> | null = null;
  private intro: ReturnType<typeof createIntroView> | null = null;
  private arrival: ReturnType<typeof createArrival> = null;
  private readonly shipPos = new THREE.Vector3();
  private time = 0;
  private snap = true;
  private frame = 0;
  private readonly view = createViewArea();
  private readonly sharpness = createSharpness(Math.min(window.devicePixelRatio, VIEW.maxPixelRatio));

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.autoUpdate = false;
    this.resize();
    window.addEventListener('resize', this.resize);
  }

  /** Swaps in a new level and frees the old one. */
  setLevel(sim: GameSim): void {
    if (this.level) {
      this.level.markers.dispose();
      this.level.exit.dispose();
      this.level.deck?.dispose();
      this.level.tribute?.dispose();
      disposeTree(this.level.root);
    }
    this.level = this.buildLevel(sim);
    this.arrival = null;
    this.view.version++;
    this.snap = true;
  }

  /** Lets the ship come up the road before the night starts. Until then, the simulation should stand still. */
  arrive(sim: GameSim): void {
    this.arrival = createArrival(sim);
  }
  get arriving(): boolean {
    return this.arrival !== null;
  }
  /** Cuts it short. */
  endArrival(): void {
    this.arrival = null;
    this.snap = true;
  }

  /** Lets the picture follow what happened in the simulation. */
  notify(events: readonly SimEvent[]): void {
    for (const e of events) if (e.type === 'unloaded') this.level?.unload.launch(e.kind, this.shipPos);
  }

  /** Shows the opening picture, the saucer above the Earth, or frees it. */
  setIntro(on: boolean): void {
    if (on && !this.intro) {
      this.intro = createIntroView();
      this.intro.resize(window.innerWidth, window.innerHeight);
    }
    if (!on && this.intro) {
      this.intro.dispose();
      this.intro = null;
    }
  }
  get showingIntro(): boolean {
    return this.intro !== null;
  }
  /** Sends the saucer in the opening picture down to the Earth. */
  descendIntro(): void {
    this.intro?.descend();
  }
  /** True once that dive is over. */
  get introLanded(): boolean {
    return this.intro?.landed ?? false;
  }
  renderIntro(dt: number): void {
    if (!this.intro) return;
    this.intro.update(dt);
    this.gl.render(this.intro.scene, this.intro.camera);
  }

  /** Gets a race ready to be drawn, or frees the last one. */
  setRace(race: RaceSim | null, seed = 0, lands: { from: Biome; to: Biome } = { from: 'desert', to: 'desert' }, signs: readonly RoadSign[] = []): void {
    this.race?.dispose();
    this.race = race && createRaceView(race, seed, lands, signs);
    this.race?.resize(window.innerWidth, window.innerHeight);
  }

  renderRace(alpha: number, dt: number): void {
    if (!this.race) return;
    this.race.update(alpha, dt);
    this.redrawShadows();
    this.gl.render(this.race.scene, this.race.camera);
  }

  render(sim: GameSim, alpha: number, dt: number): void {
    this.time += dt;
    const { pos, prevPos, vel } = sim.ship;
    this.shipPos.set(lerp(prevPos.x, pos.x, alpha), lerp(prevPos.y, pos.y, alpha), lerp(prevPos.z, pos.z, alpha));
    const { arrival } = this;
    if (arrival) {
      if (!arrival.update(dt)) this.arrival = null;
      this.shipPos.copy(arrival.pos);
    }
    const away = this.level?.tribute?.farewell(sim, this.shipPos) ?? null;
    this.follow.update(this.shipPos, vel, dt, this.snap, arrival?.swoop ?? away);
    this.level?.tribute?.shake(sim, this.follow.camera, this.time);
    this.snap = false;
    this.lighting.update(sim.progress, this.shipPos, this.follow.extraDistance(), sim.aboard);
    this.view.update(this.follow.camera, this.shipPos, this.lighting.toLight(), arrival ? lerp(0, ARRIVAL.drawDistance, Math.min(1, arrival.swoop.share * 3)) : away ? ORBIT.end.drawDistance : 0);
    if (this.level) {
      this.level.scenery.update(this.time, this.view);
      this.level.countryside?.update(this.view);
      this.level.mesas.update(this.shipPos, dt);
      this.level.props.update(sim.items, alpha);
      this.level.markers.update(sim, alpha, this.time);
      this.level.ship.update(sim, this.shipPos, this.time, dt, this.level.disguise.update(sim, this.shipPos, this.time, dt));
      this.level.pursuers.update(sim, this.shipPos, alpha, this.time);
      // Those who got away are still to be seen.
      const everyone = sim.aboard ? [...sim.items, ...sim.adrift] : sim.items;
      this.level.deck?.update(sim, this.follow.camera, this.time, dt);
      this.level.people.update(everyone, this.level.pursuers.riders, alpha, this.time, this.view);
      this.level.animals.update(everyone, alpha, this.time, this.view);
      this.level.lamps.update(brightness(sim.progress), this.shipPos, sim.town.puddles, this.time);
      this.level.glows.update(sim, this.follow.camera, this.time);
      this.level.sonar.update(sim, this.shipPos.y, this.time, dt, 1 - (arrival?.swoop.share ?? 0));
      this.level.wrecking.update(sim, this.time);
      this.level.spills.update(sim, this.time);
      this.level.mothership.update(sim, this.time, (arrival?.swoop.share ?? 0) > 0.15);
      this.level.unload.update(sim, this.shipPos, dt, arrival !== null);
      this.level.exit.update(sim, this.time, dt);
      // Last, because it hides everything else once the mothership is gone.
      this.level.tribute?.update(sim, this.follow.camera, this.time, dt);
    }
    this.debug.update(sim.world);
    this.redrawShadows();
    this.gl.render(this.scene, this.follow.camera);
  }

  /** On phones, shadows are redrawn in every other frame. They keep their place on the ground in between. */
  private redrawShadows(): void {
    this.gl.shadowMap.needsUpdate = !isTouchDevice || this.frame++ % 2 === 0;
  }

  /** Keeps an eye on the speed while playing, and lowers the resolution if it is too slow. `frameSec` is the time since the last frame. */
  keepSmooth(frameSec: number): void {
    if (this.sharpness.update(frameSec) !== null) this.gl.setPixelRatio(this.sharpness.ratio);
  }

  /** Where something is, as seen from the ship. */
  bearingTo(target: Vec3): Bearing {
    return bearingTo(this.follow.camera, this.shipPos, target);
  }

  togglePhysicsWireframe(): void {
    this.debug.toggle();
  }
  get stats(): { drawCalls: number; triangles: number; sharpness: number } {
    return { sharpness: this.sharpness.ratio, drawCalls: this.gl.info.render.calls, triangles: this.gl.info.render.triangles };
  }

  private buildLevel(sim: GameSim) {
    const root = new THREE.Group();
    this.scene.add(root);
    // Drawn even when the mothership around it is gone.
    const outside = new THREE.Group();
    return {
      root,
      scenery: createSceneryView(root, sim.layout, sim.terrain, sim.seed, sim.town.structures, sim.level.biome),
      countryside: sim.level.biome === 'rural' ? createCountrysideView(root, sim.layout, sim.terrain, sim.level.halfSize, sim.seed) : null,
      rodeo: sim.layout.rodeo ? createRodeoView(root, sim.layout.rodeo, sim.terrain) : null,
      protest: sim.layout.protest ? createProtestView(root, sim.layout.protest, sim.terrain) : null,
      deck: sim.containment ? createDeckView(root, sim.containment, this.gl) : null,
      mesas: createMesasView(root, sim.terrain),
      people: createPeopleView(root, sim.layout.people.length + sim.layout.indoors.length + MAX_OFFICERS),
      animals: createAnimalsView(root, sim.items, sim.terrain),
      props: createPropsView(root, sim.layout.props.length + sim.layout.secrets.length + (sim.tribute ? TRIBUTE.airlocks * TRIBUTE.racks.stock * 4 : 0)),
      markers: createMarkersView(root, sim.layout.people.length + sim.layout.indoors.length, sim.shelters.length),
      pursuers: createPursuersView(root),
      lamps: createLampsView(root, sim.town.structures),
      glows: createGlowsView(root),
      sonar: createSonarView(root, sim),
      wrecking: createWreckingView(root),
      spills: createSpillsView(root, sim.terrain, sim.layout.craters),
      exit: createExitView(root, sim),
      disguise: createDisguiseView(root, sim.terrain),
      ship: createShipView(outside, sim.terrain, beamRadius(sim.ship)),
      mothership: createMothershipView(root, sim.level.mothership, sim.terrain, sim.aboard),
      unload: createUnloadView(root, sim, sim.terrain),
      tribute: sim.tribute ? createTributeView(root, outside, sim.tribute, this.gl) : null,
      outside: root.add(outside),
    };
  }

  private readonly resize = (): void => {
    this.gl.setPixelRatio(this.sharpness.ratio);
    this.gl.setSize(window.innerWidth, window.innerHeight);
    this.follow.resize(window.innerWidth, window.innerHeight);
    this.race?.resize(window.innerWidth, window.innerHeight);
    this.intro?.resize(window.innerWidth, window.innerHeight);
  };
}
