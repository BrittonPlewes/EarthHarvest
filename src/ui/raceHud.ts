import { RACE } from '../config/race';
import type { RaceEvent, RaceSim } from '../systems/race';

const TITLE_MS = 4200;
const POP_MS = 1100;

/** What you see while racing: the bonus, the beam's charge, how far it is, and a way to skip it. */
export function createRaceHud(root: HTMLElement, skip: () => void) {
  root.innerHTML = `
    <div class="panel stats race-stats">
      <div class="row"><span>Bonus</span><b class="credits" data-id="bonus"></b></div>
      <div class="row"><span>Beam</span></div>
      <div class="bar hold"><i data-id="beam"></i></div>
    </div>
    <div class="race-way"><span data-id="place"></span><div class="bar"><i data-id="way"></i></div></div>
    <button type="button" class="race-skip">Skip</button>
    <div class="arrival" data-id="title"><span>The night road</span><b>Race the sunrise!</b><span class="keys-only">Arrow keys steer, climb and dive. Hold Space to snatch from above. A green outline means you'll fit.</span><span class="touch-only">Drag to steer, climb and dive. Hold the beam to snatch from above. A green outline means you'll fit.</span></div>
    <div class="race-pops" aria-live="polite"></div>`;
  const get = (id: string): HTMLElement => root.querySelector(`[data-id="${id}"]`)!;
  const ui = { bonus: get('bonus'), beam: get('beam'), place: get('place'), way: get('way'), title: get('title') };
  const pops = root.querySelector<HTMLElement>('.race-pops')!;
  root.querySelector('.race-skip')!.addEventListener('click', skip);
  let timer = 0;

  return {
    show(place: string): void {
      ui.place.textContent = place;
      pops.textContent = '';
      root.classList.add('show');
      document.body.classList.add('racing');
      ui.title.classList.add('show');
      window.clearTimeout(timer);
      timer = window.setTimeout(() => ui.title.classList.remove('show'), TITLE_MS);
    },
    hide(): void {
      window.clearTimeout(timer);
      root.classList.remove('show');
      ui.title.classList.remove('show');
      document.body.classList.remove('racing');
    },
    update(race: RaceSim): void {
      ui.bonus.textContent = `${race.bonus}`;
      ui.beam.style.transform = `scaleX(${race.beam.charge})`;
      ui.beam.classList.toggle('low', race.beam.empty);
      ui.way.style.transform = `scaleX(${race.progress})`;
    },
    notify(events: readonly RaceEvent[], race: RaceSim): void {
      for (const e of events) {
        const pop = document.createElement('b');
        if (e.type === 'snatched') pop.textContent = `${e.name} +${e.credits}`;
        else if (e.type === 'crash') {
          pop.textContent = e.cost > 0 ? `Crash! −${e.cost}` : 'Crash!';
          pop.className = 'bad';
        } else if (race.crashes === 0) pop.textContent = `Not a scratch! +${RACE.cleanBonus}`;
        else continue;
        pops.append(pop);
        window.setTimeout(() => pop.remove(), POP_MS);
      }
    },
  };
}
