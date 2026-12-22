import type RAPIER from '@dimforge/rapier3d-compat';
import { isAboard, type LevelConfig } from '../config/level';
import { FLASHLIGHT_EXPOSES, lightOf, SPOTLIGHT_EXPOSES } from '../config/lights';
import { LOOP } from '../config/loop';
import { METEORITE_LIGHT, REVEAL, type FindId } from '../config/finds';
import { VIEW } from '../config/view';
import { CITY } from '../config/city';
import { OBSTACLES, propDef, SHELTERS, SOLID, type PropId } from '../config/props';
import type { DisguiseDef, DisguiseId } from '../config/disguises';
import { JOURNEY } from '../config/journey';
import { CREDITS } from '../config/progression';
import type { ShipStats } from '../config/progression';
import { SHIP } from '../config/ship';
import { STRUCTURES } from '../config/structures';
import { createTown, type Structure, type Town } from '../entities/structure';
import { initialTransform, syncTransform, type Liftable, type PersonEntity, type PropEntity } from '../entities/liftable';
import type { Pursuer } from '../entities/pursuer';
import { getPursuer } from '../config/pursuers';
import { createPerson } from '../entities/person';
import { avoidRock, createShip, followGround, stepShip, type Ship } from '../entities/ship';
import type { InputState } from '../input/InputState';
import { addBoxBody, addObstacle, createWorld, makeSlippery } from '../physics/physics';
import { createBeam, releaseBeam, stepBeam, type BeamState } from '../systems/beam';
import { breakDisguise, createDisguise, stepDisguise, wornBy, type DisguiseState } from '../systems/disguise';
import { brightness } from '../systems/dayClock';
import { exposureAt, type LightSource } from '../systems/exposure';
import { getArchetype } from '../config/npcs';
import { fireBullet } from '../systems/projectiles';
import { stepNpc } from '../systems/npc/npcSystem';
import type { NpcWorld, Shelter } from '../systems/npc/npcWorld';
import { createPursuit, createVehicle, GUN_HEIGHT, reportCall, stepPursuit, syncPursuers, type PursuitContext, type PursuitState } from '../systems/pursuit';
import { stepMilitia } from '../systems/militia';
import { settleInside } from '../systems/npc/hiding';
import { stepImpacts } from '../systems/impacts';
import { stepWrecking } from '../systems/wrecking';
import { stepSpills } from '../systems/spills';
import { createContainment, isEarthling, stayOnDeck, stepContainment, type Containment } from '../systems/containment';
import { ESCAPE } from '../config/containment';
import { TRIBUTE } from '../config/tribute';
import { adrift, createTribute, furyOf, holdShip, isFighting, stepTribute, type Tribute } from '../systems/tribute';
import { onNpcReleased } from '../systems/npc/npcSystem';
import { loseOfficer } from '../systems/vehicles';
import { cargoMass, fitsAboard, nextCrate, nextOut, type CargoItem } from '../systems/payload';
import { isDone, pickRequests, updateRequests, type Request } from '../systems/requests';
import { hideMothership } from '../world/journey';
import { generateLevel, type LevelLayout, type SceneryItem } from '../world/generateLevel';
import { Terrain } from '../world/terrain';
import type { SimEvent } from './events';
import { dist2d, type Vec2, type Vec3 } from './math';
import { createRng, type Rng } from './rng';

/** Height of the ship's middle when it lies on the ground. */
const WRECK_HEIGHT = 0.8;
/** Keeps dropped crates' ids apart from everything that was there from the start. */
const DROPPED_ID_BASE = 100_000;

export type SimStatus = 'playing' | 'won' | 'lost';

/** One level in progress. Knows nothing about rendering, so it also runs in tests. */
export class GameSim {
  readonly world: RAPIER.World;
  readonly layout: LevelLayout;
  readonly terrain: Terrain;
  readonly ship: Ship;
  readonly beam: BeamState = createBeam();
  readonly disguise: DisguiseState;
  readonly pursuit: PursuitState = createPursuit();
  readonly items: Liftable[] = [];
  readonly shelters: Shelter[] = [];
  readonly town: Town = createTown();
  readonly lights: LightSource[] = [];
  readonly cargo: CargoItem[] = [];
  readonly delivered: CargoItem[] = [];
  /** Rare things that made it home tonight. */
  readonly finds: FindId[] = [];
  readonly level: LevelConfig;
  /** On board the mothership: its cells and airlocks, and who got away. */
  readonly containment: Containment | null;
  /** On board the mothership: the night the hive turns on the ship. */
  readonly tribute: Tribute | null;
  /** What else the mothership would like. */
  readonly requests: Request[];
  /** Whether the mothership was found, which is when it tells what it wants. */
  briefed: boolean;
  /** Once the quota is met and nothing is left to unload, the mothership flies off and the way out is the only way on. */
  departed = false;
  /** Left at the other end of the road, before dawn. */
  leftByRoad = false;
  private atExit = false;
  readonly seed: number;
  deliveredValue = 0;
  elapsedSec = 0;
  status: SimStatus = 'playing';
  private readonly rng: Rng;
  private events: SimEvent[] = [];
  private unloadTimer = 0;
  private crashTimer = 0;
  private sinceHitSec = 0;
  /** The drop button works once per press. */
  private dropHeld = false;
  private nextId = 0;

  constructor(level: LevelConfig, seed: number, stats?: ShipStats, found: readonly FindId[] = [], disguise: DisguiseId | null = null) {
    this.level = level = hideMothership(level, seed);
    this.disguise = createDisguise(isAboard(level) ? null : disguise);
    this.seed = seed;
    this.layout = generateLevel(level, seed, found);
    const { flats, mesas, rim, road } = this.layout;
    this.terrain = new Terrain(level.halfSize, seed, flats, mesas, rim, road, level.land, this.solids());
    this.world = createWorld(this.terrain);
    this.rng = createRng(seed ^ 0x9e3779b9); // separate stream from the layout
    const { journey } = this.layout;
    this.ship = createShip(this.onGround(journey?.start ?? this.layout.tribute?.start ?? level.mothership), stats);
    const kept = this.spawn();
    this.containment = level.containment && this.layout.containment ? createContainment(this.layout.containment, level.containment, kept) : null;
    this.tribute = level.tribute && this.layout.tribute ? createTribute(this.layout.tribute, level.tribute) : null;
    this.briefed = !journey && !this.aboard;
    this.requests = pickRequests(level.journey?.requests ?? 0, this.items, this.town.structures, createRng(seed ^ 0x2545f491));
    if (!journey) return;
    const { dir } = journey.start;
    this.ship.vel = { x: dir.x * JOURNEY.startSpeed, z: dir.z * JOURNEY.startSpeed };
    this.emit({ type: 'arrived', place: level.journey!.place, remnant: level.journey!.remnant });
    for (const side of [-1, 1]) {
      const aside = side * JOURNEY.sign.postGap;
      const { x, z } = journey.sign;
      const { yaw } = VIEW.camera; // the sign faces the camera
      addObstacle(this.world, JOURNEY.sign.post, this.onGround({ x: x + Math.cos(yaw) * aside, z: z - Math.sin(yaw) * aside }), yaw, 1);
    }
  }

  /** On board the mothership: no road, no police and no sky. */
  get aboard(): boolean {
    return this.containment !== null || this.tribute !== null;
  }
  /** Those who are floating around outside, or on their way there. Only to be looked at. */
  get adrift(): PersonEntity[] {
    return this.tribute ? adrift(this.tribute) : (this.containment?.drifters.map((d) => d.person) ?? []);
  }
  /** Which piece of cargo the drop button lets go of, or -1. */
  get nextDrop(): number {
    return this.tribute && isFighting(this.tribute) ? nextOut(this.cargo) : nextCrate(this.cargo);
  }
  /** Level progress: 0 = sunset, 1 = dawn. */
  get progress(): number {
    return Math.min(1, this.elapsedSec / this.level.durationSec);
  }
  /** How well lit the ship is, 0..1, by the sky, by lamps and fires nearby, and by flashlights and the FBI's searchlights. More makes it easier to spot. */
  get exposure(): number {
    if (this.disguisedAs) return 0;
    const exposure = exposureAt(this.ship.pos, brightness(this.progress), this.lights);
    const held = (p: Pursuer): boolean => p.mode === 'chasing' && p.sees && dist2d(p.pos, this.ship.pos) < (getPursuer(p.def).spotlight ?? 0);
    // Only the strongest light counts.
    const extra = this.pursuit.pursuers.some(held) ? SPOTLIGHT_EXPOSES : this.items.some((i) => i.kind === 'person' && i.npc.shining) ? FLASHLIGHT_EXPOSES : 0;
    const lit = extra > 0 ? 1 - (1 - exposure) * (1 - extra) : exposure;
    return lit * this.ship.stats.shine;
  }
  /** What the ship looks like right now, or null if it looks like itself. */
  get disguisedAs(): DisguiseDef | null {
    return wornBy(this.disguise);
  }
  get load(): number {
    return cargoMass(this.cargo) / this.ship.stats.capacityKg;
  }
  /** True while a vehicle hangs in the beam. */
  get hauling(): boolean {
    return this.beam.target?.kind === 'vehicle';
  }
  /** Everything the beam can pick up right now. */
  get liftables(): Liftable[] {
    return [...this.items, ...this.pursuit.pursuers];
  }
  get quotaMet(): boolean {
    if (this.tribute) return this.tribute.phase === 'free';
    if (this.containment) return this.containment.returned >= this.containment.needed;
    return this.deliveredValue >= this.level.quota;
  }
  /** Fits what was bought in the workshop. Thicker plating comes undamaged. */
  refit(stats: ShipStats, disguise: DisguiseId | null): void {
    this.ship.hull += Math.max(0, stats.hull - this.ship.stats.hull);
    this.ship.stats = stats;
    if (!this.aboard && disguise !== this.disguise.id) Object.assign(this.disguise, createDisguise(disguise));
  }
  /** Credits for special requests and for leaving in time. */
  get extraCredits(): number {
    if (this.tribute) return TRIBUTE.credits;
    if (this.containment) return Math.max(0, this.containment.returned - this.containment.needed) * ESCAPE.extraCredits;
    return this.requests.filter(isDone).reduce((sum, r) => sum + r.def.credits, this.leftByRoad ? CREDITS.departure : 0);
  }
  get shotDown(): boolean {
    return this.ship.hull <= 0;
  }
  get docked(): boolean {
    return !this.departed && !this.tribute && dist2d(this.ship.pos, this.level.mothership) <= this.level.mothership.dockRadius;
  }

  /** `input.move` must already be a world-space direction. */
  step(input: InputState): void {
    if (this.status !== 'playing') return;
    const dt = LOOP.stepSec;
    const move = this.shotDown ? { x: 0, z: 0 } : input.move;
    const { hauling } = this;
    const limit = hauling ? SHIP.haulSpeed : this.disguisedAs?.drifts ? this.disguisedAs.maxSpeed : undefined;
    const away = this.tribute?.phase === 'free';
    if (!away) {
      stepShip(this.ship, move, hauling ? 1 : this.load, this.level.halfSize, dt, limit);
      avoidRock(this.ship, this.terrain);
      if (this.containment) stayOnDeck(this.ship);
      if (!this.shotDown) followGround(this.ship, this.terrain, dt);
    }
    if (this.tribute) holdShip(this.tribute, this.ship, dt);

    if (input.drop && !this.dropHeld && !this.shotDown) this.dropCrate();
    this.dropHeld = input.drop ?? false;

    if (!this.shotDown) {
      const { ship, items, terrain, emit } = this;
      const busy = this.beam.phase !== 'idle';
      stepDisguise(this.disguise, { pressed: input.disguise ?? false, beam: input.beam, busy, ship, items, pursuers: this.pursuit.pursuers, terrain, emit, dt });
    }

    const fits = (item: Liftable): boolean => item.kind !== 'vehicle' && fitsAboard(this.cargo, item.massKg, this.ship.stats.capacityKg);
    for (const caught of stepBeam(this.beam, input.beam && !this.shotDown && !away, this.ship, this.liftables, fits, this.emit, dt)) this.takeAboard(caught);

    const world = this.npcWorld();
    for (const p of world.people) stepNpc(p, world, this.rng, dt);
    const pursuit = this.pursuitContext(dt);
    stepMilitia(this.pursuit, this.shelters, pursuit);
    // Nobody hits a ship that has made it out.
    if (away) this.pursuit.bullets.length = 0;
    this.takeFire(pursuit);
    this.world.step();
    for (const item of this.items) syncTransform(item);
    syncPursuers(this.pursuit);
    const wrecking = { ...pursuit, town: this.town, pursuit: this.pursuit, shelters: this.shelters, held: this.beam.held, lights: this.lights, reveal: this.reveal };
    stepImpacts(wrecking);
    stepWrecking(wrecking);
    stepSpills(wrecking);

    if (this.shotDown) {
      this.crash(dt);
      return;
    }
    if (this.docked) this.ship.hull = Math.min(this.ship.stats.hull, this.ship.hull + SHIP.repairPerSec * dt);
    this.sinceHitSec += dt;
    const { hull, selfRepair } = this.ship.stats;
    if (this.sinceHitSec > SHIP.selfRepairDelaySec) this.ship.hull = Math.min(hull, this.ship.hull + selfRepair * dt);
    if ((this.docked || this.tribute) && !this.briefed) {
      this.briefed = true;
      this.emit({ type: 'orders' });
    }
    this.unload(dt);
    for (const { def } of updateRequests(this.requests, this.delivered, this.town.structures)) {
      if (this.briefed) this.emit({ type: 'request-done', label: def.label, credits: def.credits });
    }
    this.elapsedSec += dt;
    if (this.containment) {
      const { world: physics, items, rng, emit, elapsedSec } = this;
      stepContainment(this.containment, { world: physics, items, held: this.beam.held, rng, emit, elapsedSec, dt });
      if (this.containment.outroSec !== null && this.containment.outroSec <= 0) return this.end();
    }
    if (this.tribute) {
      const { world: physics, items, town, ship, rng, emit } = this;
      stepTribute(this.tribute, { world: physics, items, held: this.beam.held, town, ship, rng, emit, dt, dropGuard: this.dropGuard, addCanister: (at) => void this.addProp(DROPPED_ID_BASE + this.nextId++, 'canister', this.onGround(at), 0) });
      if (this.tribute.phase === 'free' && this.tribute.phaseSec >= TRIBUTE.away.sec) return this.end();
    }
    if (!this.departed && this.layout.journey && this.quotaMet && !(this.docked && this.cargo.length > 0)) {
      this.departed = true;
      this.emit({ type: 'mothership-left', next: this.level.journey?.next ?? '', recalled: this.level.journey?.recalled ?? false });
    }
    this.tryToLeave();
    if (this.status === 'playing' && this.elapsedSec >= this.level.durationSec) this.end();
  }

  /** The far end of the road leads to the next place, once the quota is met. */
  private tryToLeave(): void {
    const { journey } = this.layout;
    const there = journey !== null && dist2d(this.ship.pos, journey.exit) <= JOURNEY.exitRadius;
    if (there && this.quotaMet) {
      this.leftByRoad = true;
      this.end();
    } else if (there && !this.atExit) this.emit({ type: 'exit-closed', briefed: this.briefed });
    this.atExit = there;
  }

  drainEvents(): SimEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  dispose(): void {
    this.world.free();
  }

  private readonly emit = (e: SimEvent): void => void this.events.push(e);

  private npcWorld(): NpcWorld {
    const victim = this.beam.held.find((h): h is PersonEntity => h.kind === 'person') ?? null;
    return {
      ship: this.ship.pos,
      beamOn: this.beam.on,
      victim,
      exposure: this.exposure,
      disguise: this.disguisedAs,
      people: this.items.filter((i): i is PersonEntity => i.kind === 'person'),
      shelters: this.shelters,
      bursts: this.town.bursts,
      terrain: this.terrain,
      halfSize: this.level.halfSize,
      callTime: this.ship.stats.callTime,
      fury: furyOf(this.tribute) * (victim?.npc.guard ? TRIBUTE.hostage : 1) / (1 + TRIBUTE.aboard * this.cargo.filter((c) => c.guard).length),
      reportCall: (at) => reportCall(this.pursuit, at),
      shoot: (from, gun) => {
        if (this.shotDown) return;
        const muzzle = { x: from.x, y: from.y + GUN_HEIGHT, z: from.z };
        for (let i = 0; i < gun.pellets; i++) {
          this.pursuit.bullets.push(fireBullet(this.pursuit.nextId++, muzzle, this.ship.pos, this.ship.vel, gun, this.rng));
        }
        this.emit({ type: 'shot-fired', ...(gun.ray && { ray: true }) });
      },
      emit: this.emit,
    };
  }

  private pursuitContext(dt: number): PursuitContext {
    return {
      world: this.world,
      level: this.level,
      terrain: this.terrain,
      streets: this.layout.streets,
      ship: this.ship,
      items: this.items,
      docked: this.docked,
      exposure: this.exposure,
      disguised: this.disguisedAs !== null,
      rng: this.rng,
      emit: this.emit,
      dt,
    };
  }

  private takeFire(ctx: PursuitContext): void {
    const damage = stepPursuit(this.pursuit, ctx);
    if (damage === 0 || this.shotDown) return;
    this.ship.hull = Math.max(0, this.ship.hull - damage);
    this.sinceHitSec = 0;
    breakDisguise(this.disguise, 'hit', this.emit);
    this.emit({ type: 'ship-hit', damage });
    if (this.shotDown) {
      releaseBeam(this.beam);
      this.beam.on = false;
      this.emit({ type: 'shot-down' });
    }
  }

  /** Falls to the ground, then ends the level. */
  private crash(dt: number): void {
    this.crashTimer += dt;
    const { pos } = this.ship;
    // Falling speed grows with time, so height lost per step does too.
    pos.y = Math.max(this.terrain.surfaceAt(pos.x, pos.z) + WRECK_HEIGHT, pos.y - SHIP.crashGravity * this.crashTimer * dt);
    if (this.crashTimer >= SHIP.crashSec) this.end();
  }

  /** Buildings that the ship can't fly through, also a little outside the map. */
  private solids(): SceneryItem[] {
    const { scenery, backdrop } = this.layout;
    const reach = this.level.halfSize + CITY.solidMargin;
    return [...scenery, ...backdrop].filter((s) => SOLID.includes(s.kind) && Math.max(Math.abs(s.x), Math.abs(s.z)) < reach);
  }

  private onGround({ x, z }: Vec2): Vec3 {
    return { x, y: this.terrain.heightAt(x, z), z };
  }

  /** Returns those who are kept in a cell. */
  private spawn(): { person: PersonEntity; cell: number }[] {
    let id = 0;
    const kept: { person: PersonEntity; cell: number }[] = [];
    for (const p of this.layout.people) {
      const person = createPerson(this.world, id++, p.archetype, this.onGround(p), this.rng);
      if (p.pen) Object.assign(person.npc, { home: { x: p.pen.x, z: p.pen.z }, roam: p.pen.roam });
      if (p.route) person.npc.route = { ...p.route };
      if (p.faces) person.npc.faces = p.faces;
      if (p.cell !== undefined) kept.push({ person, cell: p.cell });
      this.items.push(person);
    }
    for (const p of this.layout.props) {
      const item = this.addProp(id++, p.prop, this.onGround(p), p.yaw);
      // Its light goes wherever it goes, until it is in the hold.
      if (p.prop === 'meteorite') this.lights.push({ get pos() { return item.pos; }, def: METEORITE_LIGHT, isOn: () => this.items.includes(item) });
    }
    for (const s of this.layout.scenery) {
      const collider = addObstacle(this.world, OBSTACLES[s.kind], this.onGround(s), s.yaw, s.scale);
      // Slippery walls, or someone in the beam gets stuck against one on the way up.
      if (SOLID.includes(s.kind)) makeSlippery(collider);
      const def = STRUCTURES[s.kind];
      const structure: Structure | null = def
        ? { kind: 'structure', item: s, def, pos: this.onGround(s), health: def.health, wrecked: false, fuseSec: null, collider, shelter: null }
        : null;
      if (structure) this.town.structures.push(structure);
      const light = lightOf(s.kind);
      if (light) this.lights.push({ pos: { x: s.x, z: s.z }, def: light, isOn: () => !structure?.wrecked });
      const shelter = SHELTERS[s.kind];
      if (!shelter) continue;
      const { name, capacity, enterRadius, door = 0 } = shelter;
      const at = this.onGround({ x: s.x + Math.sin(s.yaw) * door, z: s.z + Math.cos(s.yaw) * door });
      const place: Shelter = { ...at, kind: s.kind, name, capacity, enterRadius, occupants: 0, entered: null, rallySec: null };
      this.shelters.push(place);
      if (structure) structure.shelter = place;
      const inside = this.layout.indoors.filter((i) => i.scenery === s);
      inside.forEach(({ archetype }, i) => {
        // Where they will stand once they come out: side by side in front of the door.
        const aside = i - (inside.length - 1) / 2;
        const spot = { x: at.x + Math.sin(s.yaw) * 1.8 + Math.cos(s.yaw) * aside, z: at.z + Math.cos(s.yaw) * 1.8 - Math.sin(s.yaw) * aside };
        const person = createPerson(this.world, id++, archetype, this.onGround(spot), this.rng);
        settleInside(person, place);
        this.items.push(person);
      });
    }
    for (const v of this.layout.vehicles) {
      this.pursuit.pursuers.push(createVehicle(this.pursuit.nextId++, this.world, this.terrain, v, v.yaw, v.def));
    }
    return kept;
  }

  private addProp(id: number, prop: PropId, at: Vec3, yaw: number): PropEntity {
    const { name, massKg, value, half } = propDef(prop);
    const body = addBoxBody(this.world, at, yaw, half, massKg);
    const item: PropEntity = { kind: 'prop', id, prop, name, massKg, value, body, ...initialTransform(body) };
    this.items.push(item);
    return item;
  }

  /** Throws out what was hidden in a building, toward its door. */
  private readonly reveal = (building: SceneryItem): void => {
    for (const s of this.layout.secrets) {
      if (s.scenery !== building) continue;
      const shape = OBSTACLES[building.kind];
      const front = ('radius' in shape ? shape.radius : shape.halfLength) + REVEAL.clearance;
      const [ahead, aside] = [Math.cos(building.yaw), Math.sin(building.yaw)];
      const { x, y, z } = this.onGround({ x: building.x + aside * front, z: building.z + ahead * front });
      const item = this.addProp(DROPPED_ID_BASE + this.nextId++, s.prop, { x, y: y + REVEAL.height, z }, building.yaw);
      item.body.setLinvel({ x: aside * REVEAL.out, y: REVEAL.up, z: ahead * REVEAL.out }, true);
      this.emit({ type: 'found', name: item.name });
    }
  };

  /** One of the hive's guards falls to the deck, gets up again and goes on shooting. */
  private readonly dropGuard = (archetype: string, at: Vec3): void => {
    const person = createPerson(this.world, DROPPED_ID_BASE + this.nextId++, archetype, at, this.rng);
    person.npc.guard = 'fight';
    person.body.setEnabledRotations(true, true, true, true);
    onNpcReleased(person);
    this.items.push(person);
  };

  /** Lets a crate fall out of the hold, straight down. */
  private dropCrate(): void {
    const i = this.nextDrop;
    const crate = this.cargo[i];
    if (!crate || (!crate.prop && !crate.guard) || this.docked || this.beam.phase !== 'idle') return;
    this.cargo.splice(i, 1);
    breakDisguise(this.disguise, 'drop', this.emit);
    const { x, y, z } = this.ship.pos;
    this.beam.needsRelease = true; // a beam that is still on would catch it right away
    if (!crate.prop) {
      this.dropGuard(crate.guard!, { x, y: y - SHIP.hatchDrop - 2, z });
      this.emit({ type: 'crate-dropped', name: crate.name });
      return;
    }
    const { half, name } = propDef(crate.prop);
    this.addProp(DROPPED_ID_BASE + this.nextId++, crate.prop, { x, y: y - SHIP.hatchDrop - half * 2, z }, 0);
    this.emit({ type: 'crate-dropped', name });
  }

  private takeAboard(item: Liftable): void {
    if (item.kind === 'vehicle') return; // never fits
    this.items.splice(this.items.indexOf(item), 1);
    if (item.kind === 'person') loseOfficer(this.pursuit, item);
    this.world.removeRigidBody(item.body);
    const kind = item.kind === 'person' && getArchetype(item.npc.archetype).species ? 'animal' : item.kind;
    this.cargo.push({ name: item.name, kind, massKg: item.massKg, value: item.value, ...(item.kind === 'person' && isEarthling(item.npc.archetype) && { earthling: true }), ...(item.kind === 'person' && item.npc.guard && { guard: item.npc.archetype }), ...(item.kind === 'prop' && { prop: item.prop }) });
    this.emit({ type: 'captured', name: item.name });
    if (item.kind === 'prop' && item.prop === 'meteorite') this.emit({ type: 'found', name: item.name });
  }

  private unload(dt: number): void {
    if (!this.docked || this.cargo.length === 0) {
      this.unloadTimer = 0;
      return;
    }
    this.unloadTimer += dt;
    if (this.unloadTimer < this.level.mothership.secPerUnload) return;
    this.unloadTimer = 0;
    const item = this.cargo.pop()!;
    const metBefore = this.quotaMet;
    this.delivered.push(item);
    this.deliveredValue += item.value;
    if (this.containment && item.earthling) this.containment.returned++;
    this.emit({ type: 'unloaded', name: item.name, value: item.value, kind: item.kind });
    const find = item.prop && propDef(item.prop).find;
    if (find) {
      this.finds.push(find);
      this.emit({ type: 'find-secured', name: item.name });
    }
    if (!metBefore && this.quotaMet) this.emit({ type: 'quota-met', aboard: this.containment !== null });
  }

  private end(): void {
    releaseBeam(this.beam);
    this.beam.on = false;
    const won = this.quotaMet && !this.shotDown;
    this.status = won ? 'won' : 'lost';
    this.emit({ type: 'ended', won });
  }
}
