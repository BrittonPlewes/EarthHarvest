import type { GameSim } from '../core/sim';

interface ScreenContent {
  title: string;
  bodyHtml: string;
  button: string;
  action: () => void;
}

/** Title and result screens, shown over the game. */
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
    // The short delay stops a key pressed in the heat of play from skipping the results.
    if (e.code === 'Enter' && !e.repeat && action && performance.now() - shownAt > 400) {
      e.preventDefault();
      confirm();
    }
  });

  const show = (c: ScreenContent): void => {
    action = c.action;
    shownAt = performance.now();
    root.innerHTML = `<div class="card"><h1>${c.title}</h1>${c.bodyHtml}<button type="button">${c.button}</button></div>`;
    root.querySelector('button')!.addEventListener('click', confirm);
    root.classList.add('show');
  };

  return {
    title(quota: number, start: () => void): void {
      show({
        title: 'Ufo Harvest',
        bodyHtml: `
          <p>Beam up ${quota} points of people and cargo, and get them to the mothership before dawn.</p>
          <ul class="keys-only">
            <li><kbd>Arrow keys</kbd> fly</li>
            <li><kbd>Space</kbd> hold for the tractor beam</li>
          </ul>
          <ul class="touch-only">
            <li><kbd>Left thumb</kbd> drag to fly</li>
            <li><kbd>Beam button</kbd> hold for the tractor beam</li>
          </ul>
          <p class="hint">Stay still while lifting, or you'll drop them. People who panic will hide and call the police.</p>`,
        button: 'Start abducting',
        action: start,
      });
    },
    result(sim: GameSim, next: () => void): void {
      const people = sim.delivered.filter((c) => c.kind === 'person').length;
      const cargo = sim.delivered.length - people;
      const won = sim.status === 'won';
      const lostAboard = sim.cargo.length;
      show({
        title: won ? 'Quota met' : sim.shotDown ? 'Shot down' : 'The sun is up',
        bodyHtml: `
          <p>${won ? 'The mothership is pleased.' : sim.shotDown ? 'The police got you. Dodge their shots, and repair at the mothership.' : `You were ${sim.level.quota - sim.deliveredValue} points short of the quota.`}</p>
          <dl>
            <div><dt>People</dt><dd>${people}</dd></div>
            <div><dt>Cargo</dt><dd>${cargo}</dd></div>
            <div><dt>Points</dt><dd>${sim.deliveredValue} / ${sim.level.quota}</dd></div>
          </dl>
          ${lostAboard ? `<p class="hint">${lostAboard} still in your hold didn't count.${won || sim.shotDown ? '' : ' Unload before dawn.'}</p>` : ''}`,
        button: won ? 'Next night' : 'Try again',
        action: next,
      });
    },
    error(message: string): void {
      root.innerHTML = '<div class="card"><h1>Could not start</h1><p></p></div>';
      root.querySelector('p')!.textContent = message;
      root.classList.add('show');
    },
  };
}
