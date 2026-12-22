import { LIT_UP } from '../config/lights';
import { isDone } from '../systems/requests';
import { STRUCTURES } from '../config/structures';
import { getPursuer, type Force } from '../config/pursuers';
import { DISGUISE, DISGUISES } from '../config/disguises';
import type { DisguiseBreak, DisguiseRefusal, SimEvent } from '../core/events';
import type { Vec3 } from '../core/math';
import type { GameSim } from '../core/sim';
import type { Bearing } from '../render/bearing';
import { brightness, clockLabel } from '../systems/dayClock';
import { isActive } from '../systems/vehicles';
import { toSpare } from '../systems/containment';
import { cargoMass, nextCrate } from '../systems/payload';

const TOAST_MS = 2200;
/** How long a word from the hive stays up. */
const ALERT_MS = 3400;
const TITLE_MS = 4500;
/** Turns the bar red once only this many more may get away on board. */
const LOW_SPARE = 5;
const ARROW_GAP = 48;
const ARROW_MARGIN = 56;
/** Keeps the arrow below the panels along the top. */
const ARROW_MARGIN_TOP = 176;
/** Keeps it above the messages at the bottom, and above the thumb controls on an upright phone. */
const ARROW_MARGIN_BOTTOM = { normal: 150, uprightPhone: 300 };
/** Events that are bad news for the player. */
const BAD: ReadonlySet<SimEvent['type']> = new Set(['dropped', 'hold-full', 'too-heavy', 'hid', 'called', 'fbi-called', 'filmed', 'disguise-refused', 'pursuer-arrived', 'spotted', 'militia-rallying', 'militia-formed', 'shot-down', 'cell-failed', 'airlock-cycling', 'escaped']);

/** What gave the ship away. */
const GAVE_AWAY: Readonly<Record<Exclude<DisguiseBreak, 'skeptic'>, string | null>> = {
  done: null,
  beam: 'The beam gave you away',
  drop: "Clouds and blimps don't drop things! Disguise gone",
  moved: 'Too fast! The disguise is gone',
  hit: 'A hit broke your disguise',
  empty: 'The disguise has run out',
};
const REFUSED: Readonly<Record<DisguiseRefusal, string>> = {
  beam: 'Finish beaming first',
  watched: "Not while they're watching! Get out of sight first",
  charging: 'The disguise is still charging',
  moving: 'Slow down before you put on a disguise',
};

/** What the earthlings' guardians are called, in the hive's words. */
const GUARDIANS: Readonly<Record<Force, string>> = {
  police: 'Their guardians',
  militia: 'Armed earthlings',
  fbi: 'The ones in dark suits',
  nobody: 'Earthlings',
};

/**
 * Warnings that matter, said by the hive itself over the middle of the screen.
 * Like the orders, it never uses the earthlings' words for things.
 */
export function alertFor(e: SimEvent): string | null {
  switch (e.type) {
    case 'called':
      return `An earthling has summoned its guardians. They are coming.`;
    case 'filmed':
      return 'An earthling captured your image and gave it to its guardians.';
    case 'fbi-called':
      return 'You are too loud. The ones in dark suits have been summoned.';
    case 'pursuer-arrived':
      return e.force === 'fbi' ? 'The ones in dark suits are here. They hunt together.' : `${GUARDIANS[e.force]} approach in a transport machine.`;
    case 'spotted':
      return `${GUARDIANS[e.by]} have seen you. Do not stay still.`;
    case 'militia-rallying':
      return `Earthlings in the ${e.place.toLowerCase()} are taking up weapons. Remove their transport machine.`;
    case 'militia-formed':
      return 'Armed earthlings hunt you from a transport machine.';
    case 'militia-foiled':
      return 'No machine, no hunters. The hive approves.';
    case 'lost-them':
      return 'They have lost you. Good.';
    case 'cell-failed':
      return e.left === 0 ? 'The last cell has failed. All of them are loose.' : `A cell has failed. ${e.left === 1 ? 'One more still holds.' : `${e.left} more still hold.`}`;
    case 'escaped':
      return e.first ? 'They opened the door. There is no air behind it. Bring us the others.' : null;
    case 'quota-met':
      return e.aboard ? 'Enough of them are back. The hive will reward you for the rest.' : null;
    default:
      return null;
  }
}

function messageFor(e: SimEvent): string | null {
  switch (e.type) {
    case 'dropped':
      return `Dropped the ${e.name.toLowerCase()}! Hold steady while lifting`;
    case 'captured':
      return `${e.name} aboard`;
    case 'hold-full':
      return 'No room aboard. Unload first';
    case 'too-heavy':
      return `${e.name} is too heavy to keep. Let go to drop it`;
    case 'tank-burst':
      return e.spill === 'fire' ? 'Boom! Stay out of the firelight' : 'Splat! Nobody in that stink can see, shoot or call';
    case 'found':
      return `A ${e.name.toLowerCase()}! Take it to the mothership`;
    case 'find-secured':
      return `${e.name} secured! The workshop can build something new`;
    case 'structure-damaged':
    case 'vehicle-damaged':
      return `${e.name} damaged`;
    case 'vehicle-wrecked':
      return `${e.name} wrecked!`;
    case 'structure-wrecked':
      if (e.name === STRUCTURES.fuelPump?.name) return 'Boom!';
      if (e.name === STRUCTURES.lampPost?.name) return "Lights out! You're harder to spot there now";
      return e.people > 0 ? `${e.name} wrecked! Nowhere left to hide for ${e.people} inside` : `${e.name} wrecked!`;
    case 'vehicle-stranded':
      return `${e.name} stranded on a mesa!`;
    case 'hid':
      return `${e.name} hid in a ${e.place}`;
    case 'unloaded':
      return `${e.name} delivered, +${e.value}`;
    case 'quota-met':
      // The hive says it in big letters when the mothership leaves.
      return null;
    case 'request-done':
      return `Request done: ${e.label.toLowerCase()}, +${e.credits} credits`;
    case 'exit-closed':
      return e.briefed ? 'The road is closed until you meet the quota' : 'The road is closed. Find the mothership first';
    case 'cell-failed':
      return 'Another cell has failed';
    case 'airlock-cycling':
      return "They're in an airlock! Get them before it opens";
    case 'escaped':
      return e.people > 0 ? `${e.people} drifted off into space` : 'An animal drifted off into space';
    case 'called':
      return `${e.name} called the police`;
    case 'filmed':
      return `A ${e.name} sent their video of you to the police`;
    case 'disguise-on':
      return `You look just like a ${e.name.toLowerCase()}`;
    case 'disguise-off':
      return e.why === 'skeptic' ? `${e.by}: "That's no ${e.name.toLowerCase()}!"` : GAVE_AWAY[e.why];
    case 'disguise-refused':
      return REFUSED[e.why];
    case 'fbi-called':
      return 'Too much noise! The FBI is on its way';
    case 'pursuer-arrived':
      return e.force === 'fbi' ? 'The FBI is here. They search as a team' : `${e.name} on the way`;
    case 'spotted':
      return `The ${e.by === 'fbi' ? 'FBI' : e.by} spotted you! Keep moving`;
    case 'militia-rallying':
      return `Truckers in the ${e.place} are grabbing their guns! Take their pickup`;
    case 'militia-foiled':
      return 'No pickup, no militia';
    case 'militia-formed':
      return 'The local militia is after you!';
    case 'lost-them':
      return 'You lost them';
    case 'shot-down':
      return "You've been shot down!";
    case 'crate-dropped':
    case 'shot-fired':
    case 'ship-hit':
    case 'lift-started':
    case 'ended':
    case 'mothership-left':
    case 'orders':
    case 'arrived':
      return null;
  }
}

export function createHud(root: HTMLElement) {
  root.innerHTML = `
    <div class="panel stats">
      <div class="row"><span data-id="goal">Quota</span><b data-id="quota"></b></div>
      <div class="bar"><i data-id="quotaBar"></i></div>
      <div class="row"><span>Hold</span><b data-id="hold"></b></div>
      <div class="bar hold"><i data-id="holdBar"></i></div>
      <div class="row" data-id="crates" hidden><span>Drop <kbd>X</kbd></span><b data-id="crateCount"></b></div>
      <div data-id="disguise" hidden><div class="row"><span><span data-id="disguiseName"></span> <kbd>C</kbd></span><b data-id="disguiseState"></b></div>
      <div class="bar disguise"><i data-id="disguiseBar"></i></div></div>
      <div class="row on-ground"><span>Hull</span><b data-id="hull"></b></div>
      <div class="bar hull on-ground"><i data-id="hullBar"></i></div>
      <ul class="requests" data-id="requests" hidden></ul>
    </div>
    <div class="panel clock">
      <div class="row"><span data-id="nightName"></span><b data-id="clock"></b></div>
      <div class="row on-board"><span>On board</span><b data-id="aboard"></b></div>
      <div class="row on-board"><span>Lost</span><b data-id="lost"></b></div>
      <div class="bar hull on-board"><i data-id="spareBar"></i></div>
      <div class="night on-ground"><i data-id="sun"></i></div>
      <div class="row heat on-ground"><span>Police</span><span class="dots" data-id="dots" role="img"></span></div>
      <div class="row heat militia" data-id="militia" hidden><span>Militia</span><span class="dots" data-id="militiaDots" role="img"></span></div>
      <div class="row heat fbi" data-id="fbi" hidden><span>FBI</span><span class="dots" data-id="fbiDots" role="img"></span></div>
      <div class="row heat on-ground"><span>Visibility</span><div class="bar seen"><i data-id="seenBar"></i></div></div>
      <button type="button" class="row sound" data-id="sound"><span>Sound <kbd class="keys-only">M</kbd></span><b>On</b></button>
      <button type="button" class="row sound" data-id="music"><span>Music <kbd class="keys-only">N</kbd></span><b>On</b></button>
    </div>
    <div class="beam-meter" data-id="meter" hidden><span data-id="meterLabel"></span><div class="bar"><i data-id="meterBar"></i></div></div>
    <div class="arrival" data-id="arrival" role="status"></div>
    <div class="toast" data-id="toast" role="status"></div>
    <div class="alert" data-id="alert" role="alert"><span class="signal" aria-hidden="true"><span class="dot"></span>The hive</span><b data-id="alertText"></b></div>
    <div class="home-arrow" data-id="arrow" hidden><i></i><span>Mothership</span></div>
    <div class="home-arrow exit" data-id="exit" hidden><i></i><span>Way out</span></div>
    <div class="hurt" data-id="hurt"></div>`;
  const el = (id: string): HTMLElement => {
    const found = root.querySelector<HTMLElement>(`[data-id="${id}"]`);
    if (!found) throw new Error(`Missing HUD element: ${id}`);
    return found;
  };
  const ui = {
    goal: el('goal'),
    aboard: el('aboard'),
    lost: el('lost'),
    spareBar: el('spareBar'),
    quota: el('quota'),
    quotaBar: el('quotaBar'),
    hold: el('hold'),
    holdBar: el('holdBar'),
    crates: el('crates'),
    crateCount: el('crateCount'),
    disguise: el('disguise'),
    disguiseName: el('disguiseName'),
    disguiseState: el('disguiseState'),
    disguiseBar: el('disguiseBar'),
    hull: el('hull'),
    hullBar: el('hullBar'),
    dots: el('dots'),
    militia: el('militia'),
    militiaDots: el('militiaDots'),
    fbi: el('fbi'),
    fbiDots: el('fbiDots'),
    seenBar: el('seenBar'),
    hurt: el('hurt'),
    clock: el('clock'),
    nightName: el('nightName'),
    sun: el('sun'),
    requests: el('requests'),
    arrival: el('arrival'),
    exit: el('exit'),
    meter: el('meter'),
    meterLabel: el('meterLabel'),
    meterBar: el('meterBar'),
    toast: el('toast'),
    alert: el('alert'),
    alertText: el('alertText'),
    arrow: el('arrow'),
  };
  let requestList = '';
  const arrowText = ui.arrow.querySelector<HTMLElement>('span')!;
  const exitText = ui.exit.querySelector<HTMLElement>('span')!;

  // Touching the page only when text changes keeps the HUD cheap.
  const text = (node: HTMLElement, value: string): void => {
    if (node.textContent !== value) node.textContent = value;
  };
  const fill = (node: HTMLElement, amount: number): void => {
    node.style.transform = `scaleX(${Math.min(1, amount).toFixed(3)})`;
  };
  /** Places the arrow at the edge of the screen, pointing at something out of view. */
  const pointAt = (arrow: HTMLElement, { visible, angle }: Bearing, lower = 0): void => {
    arrow.hidden = visible;
    if (visible) return;
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const upright = document.body.classList.contains('touch') && window.innerWidth < 640;
    const marginY = dy < 0 ? ARROW_MARGIN_TOP : ARROW_MARGIN_BOTTOM[upright ? 'uprightPhone' : 'normal'];
    const k = Math.min((cx - ARROW_MARGIN) / Math.max(Math.abs(dx), 1e-6), (cy - marginY) / Math.max(Math.abs(dy), 1e-6));
    arrow.style.transform = `translate(${cx + dx * k}px, ${cy + dy * k + lower}px)`;
    arrow.querySelector<HTMLElement>('i')!.style.transform = `rotate(${angle}rad)`;
  };
  let toastTimer = 0;
  let alertTimer = 0;
  let titleTimer = 0;
  const showTitle = (place: string, words = 'Come to us. We are calling.', hint = 'Follow the pulse to its source'): void => {
    ui.arrival.innerHTML = `<span>${place}</span><b>${words}</b><span>${hint}</span>`;
    ui.arrival.classList.add('show');
    window.clearTimeout(titleTimer);
    titleTimer = window.setTimeout(() => ui.arrival.classList.remove('show'), TITLE_MS);
  };
  return {
    setVisible: (on: boolean): void => void root.classList.toggle('hidden', !on),

    notify(events: readonly SimEvent[]): void {
      for (const e of events) {
        if (e.type === 'arrived') showTitle(e.place);
        if (e.type === 'mothership-left' && e.recalled) showTitle('Come back to us', 'Something is loose in our halls. We need you.', 'Follow the pulse beyond the road');
        else if (e.type === 'mothership-left') showTitle(e.next ? `Onward to ${e.next}` : 'Onward', 'We are fed. Go. We will find you.', 'Follow the pulse beyond the road');
        if (e.type === 'orders') ui.arrival.classList.remove('show');
        if (e.type === 'ship-hit') {
          ui.hurt.animate([{ opacity: 0.9 }, { opacity: 0 }], 350);
        }
        const alert = alertFor(e);
        if (alert) {
          ui.alertText.textContent = alert;
          ui.alert.classList.toggle('bad', BAD.has(e.type));
          // Comes on with a flicker only when nothing is up yet; a new word just replaces the text.
          ui.alert.classList.add('show');
          window.clearTimeout(alertTimer);
          alertTimer = window.setTimeout(() => ui.alert.classList.remove('show'), ALERT_MS);
          continue;
        }
        const message = messageFor(e);
        if (!message) continue;
        ui.toast.textContent = message;
        ui.toast.classList.toggle('bad', BAD.has(e.type));
        ui.toast.classList.add('show');
        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(() => ui.toast.classList.remove('show'), TOAST_MS);
      }
    },
    clearToast: (): void => {
      ui.toast.classList.remove('show');
      ui.alert.classList.remove('show');
      ui.arrival.classList.remove('show');
    },

    update(sim: GameSim, bearingTo: (p: Vec3) => Bearing): void {
      const leak = sim.containment;
      root.classList.toggle('aboard', leak !== null);
      text(ui.goal, leak ? 'Returned' : 'Quota');
      if (leak) {
        const spare = Math.max(0, toSpare(leak));
        text(ui.quota, `${leak.returned} / ${leak.needed}`);
        text(ui.aboard, `${leak.total - leak.returned - leak.lost - sim.cargo.filter((c) => c.earthling).length}`);
        text(ui.lost, `${leak.lost} / ${leak.total - leak.needed}`);
        fill(ui.spareBar, spare / (leak.total - leak.needed));
        ui.spareBar.classList.toggle('low', spare <= LOW_SPARE);
      } else text(ui.quota, sim.briefed ? `${sim.deliveredValue} / ${sim.level.quota}` : '? ? ?');
      ui.requests.hidden = !sim.briefed || sim.requests.length === 0;
      if (!ui.requests.hidden) {
        const list = sim.requests.map((r) => `<li${isDone(r) ? ' class="done"' : ''}><span>${r.def.label}</span><b>${isDone(r) ? '✓' : `${r.have}/${r.count}`}</b></li>`).join('');
        if (list !== requestList) ui.requests.innerHTML = requestList = list;
      }
      fill(ui.quotaBar, leak ? leak.returned / leak.needed : sim.deliveredValue / sim.level.quota);
      text(ui.hold, `${cargoMass(sim.cargo)} / ${sim.ship.stats.capacityKg} kg`);
      fill(ui.holdBar, sim.load);
      const next = sim.cargo[nextCrate(sim.cargo)];
      ui.crates.hidden = !next;
      text(ui.crateCount, next?.name ?? '');
      document.body.classList.toggle('has-crates', next !== undefined);
      const { id, on, charge, coolSec } = sim.disguise;
      const ready = coolSec === 0 && charge >= DISGUISE.minCharge;
      ui.disguise.hidden = id === null;
      if (id) {
        text(ui.disguiseName, DISGUISES[id].name);
        text(ui.disguiseState, on ? 'On' : ready ? 'Ready' : 'Charging');
        fill(ui.disguiseBar, charge);
      }
      document.body.classList.toggle('has-disguise', id !== null);
      document.body.classList.toggle('disguised', on);
      document.body.classList.toggle('disguise-ready', ready);
      const hull = sim.ship.hull / sim.ship.stats.hull;
      text(ui.hull, `${Math.ceil(hull * 100)}%`);
      fill(ui.hullBar, hull);
      ui.hullBar.classList.toggle('low', hull < 0.4);
      const { pursuers } = sim.pursuit;
      const hunters = pursuers.filter(isActive);
      const count = (force: Force): number => hunters.filter((p) => getPursuer(p.def).force === force).length;
      const active = count('police');
      const slots = sim.level.response.reduce((sum, r) => sum + (getPursuer(r.pursuer).force === 'police' ? r.count : 0), 0);
      // The others only get a line while they are out.
      for (const [force, row, dots] of [['militia', ui.militia, ui.militiaDots], ['fbi', ui.fbi, ui.fbiDots]] as const) {
        const out = count(force);
        row.hidden = out === 0;
        text(dots, '●'.repeat(out));
        dots.setAttribute('aria-label', `${out}`);
      }
      text(ui.dots, '●'.repeat(active) + '○'.repeat(Math.max(0, slots - active)));
      ui.dots.setAttribute('aria-label', `${active} of ${slots}`);
      ui.dots.classList.toggle('seen', pursuers.some((p) => p.mode === 'chasing' && getPursuer(p.def).force === 'police'));
      const { exposure } = sim;
      fill(ui.seenBar, exposure);
      ui.seenBar.classList.toggle('lit', exposure - brightness(sim.progress) > LIT_UP);
      text(ui.nightName, sim.level.name);
      text(ui.clock, leak ? 'In orbit' : clockLabel(sim.progress));
      ui.sun.style.left = `${(sim.progress * 100).toFixed(1)}%`;

      const { beam } = sim;
      ui.meter.hidden = beam.phase === 'idle';
      if (beam.phase !== 'idle') {
        text(ui.meterLabel, sim.hauling && beam.blocked ? 'Let go to drop' : beam.blocked ? 'No room aboard' : 'Stability');
        fill(ui.meterBar, beam.stability);
        ui.meter.dataset['state'] = beam.stability > 0.5 ? 'good' : 'bad';
      }

      const { x, z } = sim.level.mothership;
      // Until it is found there is only a glow to go by, and once the quota is met it matters less than the way out.
      const wanted = sim.briefed && !sim.departed && (!sim.quotaMet || sim.cargo.length > 0 || !sim.layout.journey);
      if (wanted) pointAt(ui.arrow, bearingTo({ x, y: sim.terrain.heightAt(x, z), z }));
      else ui.arrow.hidden = true;
      const exit = sim.layout.journey?.exit;
      // On board, it shows the way to the airlock that opens first, if that is out of view.
      const urgent = leak?.airlocks.reduce<{ x: number; z: number; cycleSec: number } | null>((first, { x: ax, z: az, cycleSec }) => (cycleSec !== null && cycleSec < (first?.cycleSec ?? Infinity) ? { x: ax, z: az, cycleSec } : first), null);
      ui.exit.classList.toggle('alarm', leak !== null);
      text(exitText, urgent ? `Airlock ${Math.ceil(urgent.cycleSec)}` : 'Way out');
      text(arrowText, leak ? 'Core' : 'Mothership');
      if (urgent) {
        const way = bearingTo({ x: urgent.x, y: 0, z: urgent.z });
        // Below the other arrow if both point about the same way.
        const same = !ui.arrow.hidden && Math.cos(way.angle - bearingTo({ x, y: 0, z }).angle) > 0.85;
        pointAt(ui.exit, way, same ? ARROW_GAP : 0);
      }
      else if (exit && sim.quotaMet) pointAt(ui.exit, bearingTo({ x: exit.x, y: sim.terrain.heightAt(exit.x, exit.z), z: exit.z }));
      else ui.exit.hidden = true;
      arrowText.style.opacity = sim.load > 0.6 ? '1' : '0.75';
      ui.arrow.classList.toggle('urgent', sim.load > 0.6);
    },
  };
}
