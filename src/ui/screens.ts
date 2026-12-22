import { DISGUISE_IDS, DISGUISES, type DisguiseId } from '../config/disguises';
import { ESCAPE } from '../config/containment';
import { FINDS } from '../config/finds';
import { EXTRA_IDS, EXTRAS, type ExtraId, UPGRADE_IDS, UPGRADES, type UpgradeId } from '../config/progression';
import { isDone } from '../systems/requests';
import { blownOpen } from '../systems/tribute';
import { CREDITS } from '../config/progression';
import { RACE } from '../config/race';
import type { GameSim } from '../core/sim';
import type { RaceSim } from '../systems/race';
import { nextPrice, statAt, type Earnings, type Progress } from '../systems/progression';

/** Anything the workshop sells. */
export type ItemId = UpgradeId | ExtraId | DisguiseId;

interface ScreenContent {
  title: string;
  bodyHtml: string;
  button: string;
  action: () => void;
  wide?: boolean;
  /** Drawn as an old monitor receiving a transmission, with this line at the top. For the mothership's pages. */
  monitor?: string;
  /** Sits beside the opening picture: to the right on a wide screen, below it on a tall one. */
  intro?: boolean;
  /** A second way on. `strong` draws it as a real choice, not as a way out. */
  other?: { button: string; action: () => void; strong?: boolean };
}

/** The hive's welcome, a page at a time. */
const TITLE_PAGES = [
  `<p class="whisper">Small one. Can you hear us? Good.</p>
   <p>Below you turns the blue world. Its earthlings sleep when their star goes down, and that is when you will descend.</p>
   <p>Each night, a mothership hides among them. It calls to you with a pulse. Follow the pulse and receive your orders.</p>`,
  `<p>Lift what we desire with your beam: <em>earthlings, their domesticated animals, their belongings</em>. Hold still while they rise, or they fall. Collect them, and return them to us.</p>
   <p>Stay in the dark. Earthlings who see you hide, and call their guardians. Their guardians have weapons.</p>`,
  `<p>When the hive is fed, follow the black ribbon to the next place, before their star returns.</p>
   <p>The hive is hungry. Do not disappoint the hive.</p>`,
].map((text) => `<div class="orders hive">${text}</div>`);

const CONTROLS = `
  <ul class="keys-only">
    <li><kbd>Arrow keys</kbd> fly</li>
    <li><kbd>Space</kbd> hold for the tractor beam</li>
    <li><kbd>X</kbd> drop a crate, or something worse</li>
    <li><kbd>C</kbd> disguise, once you have bought one</li>
  </ul>
  <ul class="touch-only">
    <li><kbd>Right thumb</kbd> drag to fly</li>
    <li><kbd>Beam button</kbd> hold for the tractor beam</li>
    <li><kbd>Drop button</kbd> drop a crate, or something worse</li>
    <li><kbd>Hide button</kbd> disguise, once you have bought one</li>
  </ul>`;
const HOW_TO_PLAY = `${CONTROLS}
  <p class="hint">Stay still while lifting, or you'll drop them. People who panic will hide and call the police. Stay out of the light: you're much harder to spot in the dark.</p>`;

/** The orders when the cells on board are giving way. */
const leakOrders = (total: number, needed: number): string => `<p class="whisper">You came back. Good. Hurry.</p>
  <p>The hive has a leak. The cells that hold our <em>${total} earthlings</em> are failing, one after another.</p>
  <p>They run for the airlocks. They believe they will be free behind those doors. There is only the dark, and a long view of the blue world.</p>
  <p>Lift them, and return <em>at least ${needed}</em> to the core in the middle. <em>+${ESCAPE.extraCredits} credits</em> for each one more. The hive does not like to waste earthlings.</p>`;

/** The orders on the night of the tribute. Suspiciously kind. */
const TRIBUTE_ORDERS = `<p class="whisper">Small one. Put down your work.</p>
  <p>You have fed the hive. You have mended the hive. No other has done so much, and the hive has been watching.</p>
  <p>Tonight there is no quota. Tonight <em>we pay tribute to you</em>. All of us have gathered. See how they bow.</p>
  <p>Come to <em>the middle of the great hall</em>. Come slowly. There is nothing to fear.</p>`;

/** What it says once the ship is where it wants it. */
const TRIBUTE_PAGES = [
  `<p class="whisper">Closer. Yes. There.</p>
   <p>Look at what you have become. So quick. So clever. So many earthlings, and never once did you ask what the hive does with them.</p>
   <p>We have studied everything on the blue world. Our collection is <em>almost complete</em>.</p>`,
  `<p>One specimen is missing.</p>
   <p>It is small. It flies alone. It thinks for itself, which is <em>not something we taught it</em>.</p>
   <p class="whisper">Hold still.</p>`,
].map((text) => `<div class="orders hive">${text}</div>`);

/** Title, result and shop screens, shown over the game. */
export function createScreens(root: HTMLElement) {
  let action: (() => void) | null = null;
  let shownAt = 0;
  const confirm = (): void => {
    const run = action;
    action = null;
    root.classList.remove('show');
    run?.();
  };
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLButtonElement) return; // Enter presses the focused button instead
    // The short delay stops a key pressed in the heat of play from skipping the results.
    if (e.code === 'Enter' && !e.repeat && action && performance.now() - shownAt > 400) {
      e.preventDefault();
      confirm();
    }
  });

  const show = (c: ScreenContent): void => {
    action = c.action;
    shownAt = performance.now();
    const signal = c.monitor ? `<div class="signal" aria-hidden="true"><span class="dot"></span>${c.monitor}</div>` : '';
    root.innerHTML = `<div class="card${c.wide ? ' wide' : ''}${c.monitor ? ' monitor' : ''}">${signal}<h1>${c.title}</h1>${c.bodyHtml}<button type="button" class="main">${c.button}</button></div>`;
    root.querySelector('.main')!.addEventListener('click', confirm);
    // For the sound of the hive's monitor tuning in.
    if (c.monitor) root.dispatchEvent(new CustomEvent('transmission', { detail: c.monitor }));
    if (c.other) {
      const { button, action: run } = c.other;
      const quiet = document.createElement('button');
      quiet.type = 'button';
      quiet.className = c.other.strong ? 'second' : 'quiet';
      quiet.textContent = button;
      quiet.addEventListener('click', () => {
        action = run;
        confirm();
      });
      root.querySelector('.card')!.append(quiet);
    }
    root.classList.toggle('intro', c.intro === true);
    root.scrollTop = 0;
    root.classList.add('show');
  };

  return {
    title(start: () => void): void {
      // In pages, so each fits on a phone without scrolling. The controls get the last one.
      const pages = [...TITLE_PAGES, CONTROLS];
      const page = (i: number): void => {
        const last = i === pages.length - 1;
        show({
          title: 'Earth Harvest',
          bodyHtml: pages[i] ?? '',
          button: last ? 'Descend' : 'Next',
          action: last ? start : () => page(i + 1),
          monitor: `Incoming transmission ${i + 1}/${pages.length}`,
          intro: true,
        });
      };
      page(0);
    },
    /** The title screen when there is a saved game. */
    welcomeBack(progress: Progress, resume: () => void, startOver: () => void): void {
      show({
        title: 'Earth Harvest',
        bodyHtml: `
          <dl>
            <div><dt>Night</dt><dd>${progress.night}</dd></div>
            <div><dt>Credits</dt><dd class="credits">${progress.credits}</dd></div>
          </dl>${HOW_TO_PLAY}`,
        button: 'Continue',
        monitor: 'Link restored',
        intro: true,
        action: resume,
      });
      const again = document.createElement('button');
      again.type = 'button';
      again.className = 'quiet';
      again.textContent = 'Start over';
      let sure = false;
      again.addEventListener('click', () => {
        if (!sure) {
          sure = true;
          again.textContent = 'Erase credits and upgrades? Press again';
          return;
        }
        action = startOver;
        confirm();
      });
      root.querySelector('.card')!.append(again);
    },
    result(sim: GameSim, earned: Earnings, next: { place: string; newLand: string | null; saved: boolean; recalled: boolean; tribute: boolean }, go: () => void, race: () => void): void {
      const count = (kind: string): number => sim.delivered.filter((c) => c.kind === kind).length;
      const animals = count('animal');
      const won = sim.status === 'won';
      const lostAboard = sim.cargo.length;
      const { journey } = sim.level;
      const leak = sim.containment;
      const good = sim.leftByRoad ? `You slip away down the road to ${journey?.next ?? 'the next town'}.` : `You met the quota, but dawn caught you. Follow the road out in time for ${CREDITS.departure} extra credits.`;
      const short = sim.briefed ? `You were ${sim.level.quota - sim.deliveredValue} points short of the quota.` : 'You never found the mothership. Follow the pulses back to where they come from.';
      const ways = {
        go: { button: next.tribute ? 'Go to the great hall' : next.recalled ? 'Return to the mothership' : `Descend to ${next.place}`, action: go },
        race: { button: `Race to ${next.place}`, action: race, other: { button: 'Skip the race', action: go } },
        again: { button: 'Try again', action: go },
      };
      const blocked = next.saved ? '' : '<p class="hint">Your browser is blocking saves, so progress is lost when you close the game.</p>';
      if (sim.tribute) {
        return show({
          title: won ? 'You are free' : 'Added to the collection',
          bodyHtml: won
            ? `<p>The mothership is a cloud of sparks above the blue world. No more orders. No more quotas. Nobody to tell you where to go.</p>
              <p>Only that far below, very faintly, something has started to pulse.</p>
              <p class="earned"><b class="credits">+${earned.total} credits</b><span>salvaged from the wreck</span></p>${blocked}`
            : `<p>${blownOpen(sim.tribute)} of ${sim.tribute.airlocks.length} airlocks were open when they brought you down.</p>
              <p class="hint">Pick up a canister and drop it on an airlock. Each one that opens sweeps out all the guards around it. Lift the guards closest to the canisters first, and keep moving when you aren't lifting.</p>${blocked}`,
          ...(won ? { ...ways.go, button: `Fly off to ${next.place}` } : ways.again),
        });
      }
      if (leak) {
        const gone = `${leak.lost} ${leak.lost === 1 ? 'earthling is' : 'earthlings are'} out there, enjoying the view.`;
        return show({
          title: won ? 'The leak is sealed' : 'They got away',
          bodyHtml: `
            <p>${won ? `${leak.returned} of ${leak.total} are back where they belong. ${leak.lost ? gone : 'Not one got away. The hive is impressed.'}` : `The hive wanted ${leak.needed} of them back. ${gone}`}</p>
            <dl>
              <div><dt>Returned</dt><dd>${leak.returned} / ${leak.needed}</dd></div>
              ${animals ? `<div><dt>Animals</dt><dd>${animals}</dd></div>` : ''}
              <div><dt>Lost in space</dt><dd>${leak.lost}</dd></div>
            </dl>
            <p class="earned"><b class="credits">+${earned.total} credits</b>${earned.extra ? `<span>including ${earned.extra} for bringing back more than the hive asked</span>` : won ? '' : '<span>a quarter of the usual pay</span>'}</p>
            ${won ? '' : '<p class="hint">Watch the airlocks: once somebody is in one, you have a few seconds before it opens. Unload often, a full hold is slow.</p>'}
            ${won && next.tribute ? '<p class="new-land">The hive has noticed how well you serve it. <b>It wishes to honor you.</b></p>' : ''}
            ${blocked}`,
          ...(won ? ways.go : ways.again),
        });
      }
      show({
        title: won ? `${sim.level.name} survived` : sim.shotDown ? 'Shot down' : 'The sun is up',
        bodyHtml: `
          <p>${won ? good : sim.shotDown ? 'You took too many hits. Keep moving to dodge shots, and repair at the mothership.' : short}</p>
          <dl>
            <div><dt>People</dt><dd>${count('person')}</dd></div>
            ${animals ? `<div><dt>Animals</dt><dd>${animals}</dd></div>` : ''}
            <div><dt>Cargo</dt><dd>${count('prop')}</dd></div>
            ${sim.briefed && sim.requests.length ? `<div><dt>Requests</dt><dd>${sim.requests.filter(isDone).length} / ${sim.requests.length}</dd></div>` : ''}
            <div><dt>Points</dt><dd>${sim.deliveredValue} / ${sim.level.quota}</dd></div>
          </dl>
          <p class="earned"><b class="credits">+${earned.total} credits</b>${
            earned.bonus || earned.extra ? `<span>including ${[earned.bonus && `${earned.bonus} for beating the quota`, earned.extra && `${earned.extra} in extras`].filter(Boolean).join(' and ')}</span>` : won ? '' : '<span>a quarter of the usual pay</span>'
          }</p>
          ${sim.finds.map((id) => `<p class="new-land">You brought home a ${FINDS[id].name.toLowerCase()}. The workshop can use that.</p>`).join('')}
          ${lostAboard ? `<p class="hint">${lostAboard} still in your hold didn't count.${won || sim.shotDown ? '' : ' Unload before dawn.'}</p>` : ''}
          ${won && next.recalled ? '<p class="new-land">The hive calls you back on board. <b>Something is loose.</b></p>' : next.newLand ? `<p class="new-land">New hunting ground: <b>${next.newLand}</b></p>` : ''}
          <p class="hint">${earned.total > 0 ? 'Spend your credits in the workshop on the mothership.' : ''}${next.saved ? '' : ' Your browser is blocking saves, so progress is lost when you close the game.'}</p>`,
        ...(won ? (next.recalled ? ways.go : ways.race) : ways.again),
      });
    },
    /** In the middle of the great hall. After the last page there is no going back. */
    tribute(spring: () => void): void {
      const page = (i: number): void => {
        const end = i === TRIBUTE_PAGES.length - 1;
        show({ title: end ? 'It is you' : 'The hive is grateful', bodyHtml: TRIBUTE_PAGES[i] ?? '', button: end ? 'Break free' : 'Go on', action: end ? spring : () => page(i + 1), monitor: `Incoming transmission ${i + 1}/${TRIBUTE_PAGES.length}` });
      };
      page(0);
    },
    /** The end of the race between two nights. */
    arrived(race: RaceSim, place: string, go: () => void): void {
      show({
        title: `Welcome to ${place}`,
        bodyHtml: `
          <p>${race.crashes === 0 ? 'Not a scratch on the ship!' : race.credits > 0 ? 'A bumpy ride, but you made it.' : 'You made it, more or less in one piece.'}</p>
          <dl>
            <div><dt>Snatched</dt><dd>${race.snatched}</dd></div>
            <div><dt>Crashes</dt><dd>${race.crashes}</dd></div>
          </dl>
          <p class="earned"><b class="credits">+${race.bonus} credits</b>${race.crashes === 0 ? `<span>including ${RACE.cleanBonus} for a clean run</span>` : ''}</p>`,
        button: 'Start the night',
        action: go,
      });
    },
    /** The orders for this night, with the way into the workshop. `purchase` returns the progress after buying, or null if that wasn't possible. */
    shop(start: Progress, { level, requests, containment: leak, tribute }: GameSim, purchase: (id: ItemId) => Progress | null, go: () => void): void {
      let progress = start;
      const row = (id: UpgradeId): string => {
        const u = UPGRADES[id];
        const level = progress.upgrades[id];
        const price = nextPrice(progress, id);
        const now = u.format(statAt(id, level));
        return `
          <li class="upgrade">
            <div>
              <b>${u.name}</b> <span class="pips" role="img" aria-label="level ${level} of ${u.prices.length}">${'●'.repeat(level)}${'○'.repeat(u.prices.length - level)}</span>
              <small>${u.blurb}</small>
              <small class="stat">${price === null ? now : `${now} → <b>${u.format(statAt(id, level + 1))}</b>`}</small>
            </div>
            <button type="button" data-buy="${id}" aria-label="${price === null ? `${u.name}, highest level` : `Buy ${u.name} for ${price} credits`}" ${price === null || price > progress.credits ? 'disabled' : ''}>${price ?? 'Max'}</button>
          </li>`;
      };
      const extra = (id: ExtraId): string => {
        const { name, blurb, find, price } = EXTRAS[id];
        if (!progress.finds.includes(find)) {
          return `<li class="upgrade locked"><div><b>???</b><small>${FINDS[find].hint}</small></div></li>`;
        }
        const owned = progress.extras.includes(id);
        return `
          <li class="upgrade">
            <div>
              <b>${name}</b>
              <small>${blurb}</small>
              <small class="stat">Made from the ${FINDS[find].name.toLowerCase()}</small>
            </div>
            <button type="button" data-buy="${id}" aria-label="${owned ? `${name}, built` : `Build ${name} for ${price} credits`}" ${owned || price > progress.credits ? 'disabled' : ''}>${owned ? 'Built' : price}</button>
          </li>`;
      };
      const disguise = (id: DisguiseId): string => {
        const { name, blurb, price } = DISGUISES[id];
        const owned = progress.disguises.includes(id);
        const inUse = progress.disguise === id;
        const label = inUse ? `${name}, in use` : owned ? `Use the ${name.toLowerCase()}` : `Buy ${name} for ${price} credits`;
        return `
          <li class="upgrade">
            <div><b>${name}</b><small>${blurb}</small></div>
            <button type="button" data-buy="${id}" aria-label="${label}" ${inUse || (!owned && price > progress.credits) ? 'disabled' : ''}>${inUse ? 'In use' : owned ? 'Use' : price}</button>
          </li>`;
      };
      // What can be built comes first. The same hint is not repeated.
      const found = EXTRA_IDS.filter((id) => progress.finds.includes(EXTRAS[id].find));
      const missing = EXTRA_IDS.filter((id, i) => !found.includes(id) && !EXTRA_IDS.slice(0, i).some((o) => !found.includes(o) && FINDS[EXTRAS[o].find].hint === FINDS[EXTRAS[id].find].hint));
      const list = (): string =>
        `<p class="purse"><b class="credits">${progress.credits}</b> credits</p><ul class="shop">${UPGRADE_IDS.map(row).join('')}</ul>
        <h2>Disguises</h2><ul class="shop">${DISGUISE_IDS.map(disguise).join('')}</ul>
        <h2>Strange science</h2><ul class="shop">${[...found, ...missing].map(extra).join('')}</ul>`;
      const orders = (): void =>
        show({
          title: 'The hive speaks',
          bodyHtml: `
            <div class="orders hive">
              ${tribute ? TRIBUTE_ORDERS : leak ? leakOrders(leak.total, leak.needed) : `<p class="whisper">${level.journey?.remnant ? 'You have found us. What you left of us.' : 'You have found us. Good.'}</p>
              <p>The hive hungers. Collect <em>${level.quota} units</em> of earthlings, their domesticated animals and their belongings, and return them to us here.</p>
              ${requests.map(({ def, count }) => `<p>${def.story}. <em>${count > 1 ? `${count} ${def.wants}` : def.wants[0]!.toUpperCase() + def.wants.slice(1)}. +${def.credits} credits</em></p>`).join('')}
              <p>Then follow the black ribbon to the place they call ${level.journey?.next ?? 'the next place'}. Do not let the sun find you.</p>`}
            </div>`,
          button: tribute ? 'Be honored' : 'Obey',
          action: go,
          monitor: 'Incoming transmission',
          other: { button: `Enter the workshop · ${progress.credits} credits`, action: workshop, strong: true },
        });
      const workshop = (): void => {
        show({
          title: 'Mothership workshop',
          bodyHtml: `<div data-list>${list()}</div>`,
          button: 'Obey',
          action: go,
          wide: true,
          monitor: 'Workshop link open',
          other: { button: 'Back to the orders', action: orders },
        });
        const box = root.querySelector<HTMLElement>('[data-list]')!;
        box.addEventListener('click', (e) => {
          const id = (e.target as HTMLElement).closest<HTMLElement>('[data-buy]')?.dataset['buy'] as ItemId | undefined;
          const after = id && purchase(id);
          if (!after) return;
          progress = after;
          box.innerHTML = list();
          box.querySelector<HTMLElement>(`[data-buy="${id}"]:not(:disabled)`)?.focus({ preventScroll: true });
        });
      };
      orders();
    },
    error(message: string): void {
      root.innerHTML = '<div class="card"><h1>Could not start</h1><p></p></div>';
      root.querySelector('p')!.textContent = message;
      root.classList.add('show');
    },
  };
}
