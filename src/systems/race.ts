import { CATCHES, OBSTACLE_KINDS, RACE } from '../config/race';
import { LOOP } from '../config/loop';
import { clamp, lerp } from '../core/math';
import type { InputState } from '../input/InputState';
import { blocksOf, planRace, type RaceCatch, type RaceObstacle, type RaceRoad } from '../world/raceRoad';

export type RaceEvent = { type: 'snatched'; name: string; credits: number } | { type: 'crash'; cost: number } | { type: 'finish' };

export interface Target extends RaceCatch {
  prevS: number;
  /** From 0 on the road to 1 in the hold, or null while nobody has caught it. */
  lift: number | null;
}

/** Whether the ship hits an obstacle if it passes at this spot. */
export const wouldHit = (o: RaceObstacle, x: number, y: number): boolean =>
  blocksOf(o).some((b) => x + RACE.ship.x > b.x[0] && x - RACE.ship.x < b.x[1] && y + RACE.ship.y > b.y[0] && y - RACE.ship.y < b.y[1]);

/**
 * The dash between two nights: the ship flies along the road by itself, and the player steers
 * across and up and down. Costs nothing but a bit of the bonus when it goes wrong.
 */
export class RaceSim {
  readonly road: RaceRoad;
  readonly ship = { s: 0, x: RACE.start.x as number, y: RACE.start.y as number, speed: RACE.speed.start as number, vx: 0, vy: 0 };
  readonly prev = { s: 0, x: RACE.start.x as number, y: RACE.start.y as number };
  readonly beam = { on: false, charge: 1, empty: false };
  readonly targets: Target[];
  /** What was hit. These are broken from then on. */
  readonly broken = new Set<RaceObstacle>();
  credits = 0;
  snatched = 0;
  crashes = 0;
  /** Nothing can hit the ship for this long. */
  safeSec = 0;
  done = false;
  private readonly pace: number;
  private events: RaceEvent[] = [];

  constructor(seed: number, night: number) {
    this.road = planRace(seed);
    this.targets = this.road.catches.map((c) => ({ ...c, prevS: c.s, lift: null }));
    this.pace = Math.min(RACE.speed.most, 1 + (night - 1) * RACE.speed.perNight);
    this.ship.speed *= this.pace;
  }

  get progress(): number {
    return clamp(this.ship.s / RACE.length, 0, 1);
  }
  /** What it all adds up to. */
  get bonus(): number {
    return this.credits + (this.done && this.crashes === 0 ? RACE.cleanBonus : 0);
  }

  step({ move, beam }: Pick<InputState, 'move' | 'beam'>): void {
    if (this.done) return;
    const dt = LOOP.stepSec;
    const { ship, prev } = this;
    Object.assign(prev, { s: ship.s, x: ship.x, y: ship.y });

    const top = lerp(RACE.speed.start, RACE.speed.end, this.progress) * this.pace;
    ship.speed = Math.min(top, ship.speed + RACE.speed.accel * dt);
    const { across, climb, accel } = RACE.steer;
    const toward = (v: number, goal: number): number => v + clamp(goal - v, -accel * dt, accel * dt);
    ship.vx = toward(ship.vx, move.x * across);
    ship.vy = toward(ship.vy, -move.z * climb); // up on the stick is up in the air
    ship.s += ship.speed * dt;
    const { x, low, high } = RACE.bounds;
    ship.x = clamp(ship.x + (ship.vx - this.road.bend(ship.s) * ship.speed ** 2 * RACE.drift) * dt, -x, x);
    ship.y = clamp(ship.y + ship.vy * dt, low, high);

    this.stepBeam(beam, dt);
    this.stepTargets(dt);
    this.safeSec = Math.max(0, this.safeSec - dt);
    this.crashIfHit();
    if (ship.s >= RACE.length) {
      this.done = true;
      this.events.push({ type: 'finish' });
    }
  }

  drainEvents(): RaceEvent[] {
    const { events } = this;
    this.events = [];
    return events;
  }

  private stepBeam(wanted: boolean, dt: number): void {
    const { beam } = this;
    const { lastsSec, chargeSec, restart } = RACE.beam;
    if (beam.charge >= restart) beam.empty = false;
    beam.on = wanted && !beam.empty;
    beam.charge = clamp(beam.charge + (beam.on ? -dt / lastsSec : dt / chargeSec), 0, 1);
    if (beam.charge === 0) beam.empty = true;
  }

  private stepTargets(dt: number): void {
    const { ship, beam } = this;
    const { radius, reach, liftSec } = RACE.beam;
    for (const t of this.targets) {
      t.prevS = t.s;
      if (t.lift !== null) {
        t.lift = Math.min(1, t.lift + dt / liftSec);
        continue;
      }
      if (ship.s < t.s - RACE.wake) continue;
      const def = CATCHES[t.kind];
      t.s += def.speed * dt;
      if (!beam.on || ship.y > reach || Math.hypot(t.s - ship.s, t.x - ship.x) > radius) continue;
      t.lift = 0;
      this.snatched++;
      this.credits += def.credits;
      this.events.push({ type: 'snatched', name: def.name, credits: def.credits });
    }
  }

  private crashIfHit(): void {
    if (this.safeSec > 0) return;
    const { ship, prev } = this;
    const hit = this.road.obstacles.find((o) => {
      const deep = OBSTACLE_KINDS[o.kind].depth + RACE.ship.s;
      if (ship.s < o.s - deep || prev.s > o.s + deep) return false;
      return wouldHit(o, ship.x, ship.y);
    });
    if (!hit) return;
    // Never below zero: a bad race is no worse than skipping it.
    const cost = Math.min(this.credits, RACE.crash.cost);
    this.credits -= cost;
    this.crashes++;
    this.broken.add(hit);
    this.safeSec = RACE.crash.safeSec;
    ship.speed *= RACE.crash.slowTo;
    this.events.push({ type: 'crash', cost });
  }
}
