import { UPGRADE_IDS, UPGRADES, type UpgradeId } from '../config/progression';
import type { GameSim } from '../core/sim';
import { nextPrice, statAt, type Earnings, type Progress } from '../systems/progression';

interface ScreenContent {
  title: string;
  bodyHtml: string;
  button: string;
  action: () => void;
  wide?: boolean;
}

const HOW_TO_PLAY = `
  <ul class="keys-only">
    <li><kbd>Arrow keys</kbd> fly</li>
    <li><kbd>Space</kbd> hold for the tractor beam</li>
    <li><kbd>X</kbd> drop a crate on something</li>
  </ul>
  <ul class="touch-only">
    <li><kbd>Right thumb</kbd> drag to fly</li>
    <li><kbd>Beam button</kbd> hold for the tractor beam</li>
    <li><kbd>Drop button</kbd> drop a crate on something</li>
  </ul>
  <p class="hint">Stay still while lifting, or you'll drop them. People who panic will hide and call the police. Stay out of the light: you're much harder to spot in the dark.</p>`;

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
    root.innerHTML = `<div class="card${c.wide ? ' wide' : ''}"><h1>${c.title}</h1>${c.bodyHtml}<button type="button" class="main">${c.button}</button></div>`;
    root.querySelector('.main')!.addEventListener('click', confirm);
    root.scrollTop = 0;
    root.classList.add('show');
  };

  return {
    title(quota: number, start: () => void): void {
      show({
        title: 'Ufo Harvest',
        bodyHtml: `<p>Beam up ${quota} points of people and cargo, and get them to the mothership before dawn.</p>${HOW_TO_PLAY}`,
        button: 'Start abducting',
        action: start,
      });
    },
    /** The title screen when there is a saved game. */
    welcomeBack(progress: Progress, resume: () => void, startOver: () => void): void {
      show({
        title: 'Ufo Harvest',
        bodyHtml: `
          <dl>
            <div><dt>Night</dt><dd>${progress.night}</dd></div>
            <div><dt>Credits</dt><dd class="credits">${progress.credits}</dd></div>
          </dl>${HOW_TO_PLAY}`,
        button: 'Continue',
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
    result(sim: GameSim, earned: Earnings, next: () => void): void {
      const count = (kind: string): number => sim.delivered.filter((c) => c.kind === kind).length;
      const animals = count('animal');
      const won = sim.status === 'won';
      const lostAboard = sim.cargo.length;
      show({
        title: won ? `${sim.level.name} survived` : sim.shotDown ? 'Shot down' : 'The sun is up',
        bodyHtml: `
          <p>${won ? 'The mothership is pleased.' : sim.shotDown ? 'You took too many hits. Keep moving to dodge shots, and repair at the mothership.' : `You were ${sim.level.quota - sim.deliveredValue} points short of the quota.`}</p>
          <dl>
            <div><dt>People</dt><dd>${count('person')}</dd></div>
            ${animals ? `<div><dt>Animals</dt><dd>${animals}</dd></div>` : ''}
            <div><dt>Cargo</dt><dd>${count('prop')}</dd></div>
            <div><dt>Points</dt><dd>${sim.deliveredValue} / ${sim.level.quota}</dd></div>
          </dl>
          <p class="earned"><b class="credits">+${earned.total} credits</b>${
            earned.bonus ? `<span>including ${earned.bonus} for beating the quota</span>` : won ? '' : '<span>a quarter of the usual pay</span>'
          }</p>
          ${lostAboard ? `<p class="hint">${lostAboard} still in your hold didn't count.${won || sim.shotDown ? '' : ' Unload before dawn.'}</p>` : ''}`,
        button: 'Upgrade your ship',
        action: next,
      });
    },
    /** `purchase` returns the progress after buying, or null if that wasn't possible. */
    shop(start: Progress, next: { quota: number; place: string; isNew: boolean }, saved: boolean, purchase: (id: UpgradeId) => Progress | null, go: () => void): void {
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
      const list = (): string =>
        `<p class="purse"><b class="credits">${progress.credits}</b> credits</p><ul class="shop">${UPGRADE_IDS.map(row).join('')}</ul>`;
      show({
        title: 'Mothership workshop',
        bodyHtml: `<div data-list>${list()}</div>
          ${next.isNew ? `<p class="new-land">New hunting ground: <b>${next.place}</b></p>` : ''}
          <p class="hint">Night ${progress.night}, ${next.place}: deliver ${next.quota} points before dawn.${saved ? '' : ' Your browser is blocking saves, so progress is lost when you close the game.'}</p>`,
        button: `Start night ${progress.night}`,
        action: go,
        wide: true,
      });
      const box = root.querySelector<HTMLElement>('[data-list]')!;
      box.addEventListener('click', (e) => {
        const id = (e.target as HTMLElement).closest<HTMLElement>('[data-buy]')?.dataset['buy'] as UpgradeId | undefined;
        const after = id && purchase(id);
        if (!after) return;
        progress = after;
        box.innerHTML = list();
        box.querySelector<HTMLElement>(`[data-buy="${id}"]:not(:disabled)`)?.focus({ preventScroll: true });
      });
    },
    error(message: string): void {
      root.innerHTML = '<div class="card"><h1>Could not start</h1><p></p></div>';
      root.querySelector('p')!.textContent = message;
      root.classList.add('show');
    },
  };
}
