import { SOUNDS } from '../config/sounds';
import { tuning, type SoundEngine } from '../audio/engine';
import { createBeamDrone, createCrickets, createHum, createLiftWhistle, createWind, playCapture, playDrop } from '../audio/voices';
import { playAnimal, playGasp, playScream, playYelp } from '../audio/creatures';
import { ABOARD, CITY, DESERT, OPENING, RACE_PIECE, TRIBUTE_PIECE, VALLEY } from '../config/music';
import { createCountryNight } from '../audio/country';
import { playDoom, playRay, playWarble } from '../audio/hive';
import { createAboard, playAirlock, playAirlockWarning, playFieldFails } from '../audio/aboard';
import { createCityNight } from '../audio/cityNight';
import { createCrowd, createRally, createStage } from '../audio/festival';
import { createMusic, type Intensity } from '../audio/music';
import { playLose, playQuota, playRaceEnd, playRequest, playWin } from '../audio/stings';
import { playDive, createSiren, playChord, playCrackle, playCrash, playExplosion, playHit, playShot, playSplat } from '../audio/world';

/** The one-shot sounds, by the name on their button. */
const SHOTS: Record<string, (ctx: AudioContext, out: AudioNode) => void> = {
  Capture: playCapture,
  Drop: playDrop,
  'Field fails': (c, o) => playFieldFails(c, o),
  'Airlock warning': (c, o) => playAirlockWarning(c, o),
  'Ray gun': (c, o) => playRay(c, o),
  'Guard lifted': (c, o) => playWarble(c, o, Math.floor(Math.random() * 100)),
  'Mothership explodes': (c, o) => playDoom(c, o),
  Airlock: (c, o) => playAirlock(c, o),
  Scream: (c, o) => playScream(c, o, Math.floor(Math.random() * 1000)),
  Yelp: (c, o) => playYelp(c, o),
  Gasp: (c, o) => playGasp(c, o, Math.floor(Math.random() * 1000)),
  Moo: (c, o) => playAnimal(c, o, 'cow'),
  Baa: (c, o) => playAnimal(c, o, 'sheep'),
  Oink: (c, o) => playAnimal(c, o, 'pig'),
  Cluck: (c, o) => playAnimal(c, o, 'chicken'),
  Neigh: (c, o) => playAnimal(c, o, 'horse'),
  Shot: playShot,
  Hit: playHit,
  Thud: (c, o) => playCrash(c, o, false),
  Wreck: (c, o) => playCrash(c, o, true),
  Explosion: playExplosion,
  Splat: playSplat,
  Crackle: playCrackle,
  Warning: playChord,
  'Night won': playWin,
  'Shot down': playLose,
  'Quota met': playQuota,
  'Request done': playRequest,
  'Race end': playRaceEnd,
  Dive: (c, o) => playDive(c, o, 2.6),
};

/** What a slider can reach: from 0 to three times the starting value (the mix only up to 1), finer for small numbers. */
function range(value: number, group: string): { min: number; max: number; step: number } {
  const max = group === 'mix' || value <= 0 ? 1 : value * 3;
  const step = max <= 0.3 ? 0.001 : max <= 3 ? 0.01 : max <= 30 ? 0.1 : 1;
  return { min: 0, max, step };
}
const show = (v: number): string => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toFixed(3));

/**
 * The sound test page (`?sounds`): every sound with its settings on sliders, and stand-ins for the game
 * (speed, how high something is in the beam, how steady it is, how far the night has gone).
 * 'Copy settings' gives the numbers to paste into src/config/sounds.ts.
 */
export function createSoundLab(root: HTMLElement, engine: SoundEngine): void {
  const groups = Object.keys(tuning) as Array<keyof typeof tuning>;
  root.className = 'sound-lab';
  root.innerHTML = `
    <h1>Earth Harvest sound test</h1>
    <p class="hint">Tap anywhere first: browsers keep quiet until then. Change a slider while the sound plays to hear the difference.</p>
    <section class="play">
      <h2>Music</h2>
      <div class="toggles">
        <label><input type="checkbox" data-music> Play</label>
        <label><input type="radio" name="piece" value="desert" checked> Desert</label>
        <label><input type="radio" name="piece" value="valley"> Valley</label>
        <label><input type="radio" name="piece" value="city"> City</label>
        <label><input type="radio" name="piece" value="aboard"> Mothership</label>
        <label><input type="radio" name="piece" value="tribute"> The tribute</label>
        <label><input type="radio" name="piece" value="opening"> Opening</label>
        <label><input type="radio" name="piece" value="race"> Race</label>
        ${['Calm', 'Noticed', 'Chased'].map((k, i) => `<label><input type="radio" name="intensity" value="${i}" ${i === 0 ? 'checked' : ''}> ${k}</label>`).join('')}
      </div>
      <p class="hint">Changes wait for the next bar line, as in the game.</p>
    </section>
    <section class="play">
      <h2>Play</h2>
      <div class="toggles">
        ${['hum', 'beam', 'lift', 'wind', 'crickets', 'breeze', 'country', 'city', 'aboard'].map((k) => `<label><input type="checkbox" data-loop="${k}" ${k === 'hum' || k === 'wind' || k === 'crickets' ? 'checked' : ''}> ${k}</label>`).join('')}
        <label><input type="checkbox" data-loop="siren"> police siren</label>
        <label><input type="checkbox" data-loop="fbi"> FBI siren</label>
        <label><input type="checkbox" data-loop="stage"> festival stage (flies past)</label>
        <label><input type="checkbox" data-loop="crowd"> rodeo crowd (flies past)</label>
        <label><input type="checkbox" data-loop="rally"> protest (flies past)</label>
        <button type="button" data-cheer>Crowd cheers</button>
      </div>
      <div class="toggles">
        ${Object.keys(SHOTS).map((k) => `<button type="button" data-fire="${k}">${k}</button>`).join('')}
      </div>
      <div class="sim">
        ${[
          ['speed', 'Ship speed', 0.3],
          ['height', 'Height in the beam', 0.4],
          ['stability', 'Stability', 1],
          ['night', 'Night gone', 0.3],
        ]
          .map(([id, label, v]) => `<label>${label} <input type="range" min="0" max="1" step="0.01" value="${v}" data-sim="${id}"><output data-out="${id}">${v}</output></label>`)
          .join('')}
        <label><input type="checkbox" data-sim="swing"> Swing the height up and down by itself</label>
      </div>
    </section>
    ${groups
      .map(
        (g) => `<section><h2>${g} <button type="button" class="reset" data-reset="${g}">Reset</button></h2>${Object.entries(SOUNDS[g])
          .map(([k, v]) => {
            const { min, max, step } = range(v, g);
            return `<label>${k} <input type="range" min="${min}" max="${max}" step="${step}" value="${v}" data-group="${g}" data-key="${k}"><output>${show(v)}</output></label>`;
          })
          .join('')}</section>`,
      )
      .join('')}
    <section>
      <h2>Settings</h2>
      <button type="button" data-copy>Copy settings</button>
      <textarea data-text readonly rows="8"></textarea>
    </section>`;

  const q = <T extends Element>(sel: string): T => root.querySelector<T>(sel)!;
  const sim = { speed: 0.3, height: 0.4, stability: 1, night: 0.3, swing: false };
  root.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    const { group, key } = el.dataset;
    if (group && key) {
      (tuning[group as keyof typeof tuning] as Record<string, number>)[key] = Number(el.value);
      el.nextElementSibling!.textContent = show(Number(el.value));
      engine.applyVolume();
    }
    const s = el.dataset['sim'] as keyof typeof sim | undefined;
    if (s === 'swing') sim.swing = el.checked;
    else if (s) {
      sim[s] = Number(el.value);
      q(`[data-out="${s}"]`).textContent = el.value;
    }
  });
  root.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const ctx = engine.ctx;
    const fire = SHOTS[el.dataset['fire'] ?? ''];
    if (fire && ctx && engine.effects) fire(ctx, engine.effects);
    const reset = el.dataset['reset'] as keyof typeof tuning | undefined;
    if (reset) {
      for (const [k, v] of Object.entries(SOUNDS[reset])) {
        (tuning[reset] as Record<string, number>)[k] = v;
        const input = q<HTMLInputElement>(`[data-group="${reset}"][data-key="${k}"]`);
        input.value = String(v);
        input.nextElementSibling!.textContent = show(v);
      }
      engine.applyVolume();
    }
    if (el.dataset['copy'] !== undefined) {
      const text = `export const SOUNDS = ${JSON.stringify(tuning, null, 2).replace(/"(\w+)":/g, '$1:')} as const;`;
      q<HTMLTextAreaElement>('[data-text]').value = text;
      void navigator.clipboard?.writeText(text).catch(() => undefined);
    }
  });

  engine.whenStarted((ctx) => {
    engine.setPaused(false);
    const loops = {
      hum: createHum(ctx, engine.effects!),
      beam: createBeamDrone(ctx, engine.effects!),
      lift: createLiftWhistle(ctx, engine.effects!),
      wind: createWind(ctx, engine.ambience!),
      crickets: createCrickets(ctx, engine.ambience!),
      siren: createSiren(ctx, engine.effects!),
    };
    const pieces = { desert: createMusic(ctx, engine.music!, DESERT), valley: createMusic(ctx, engine.music!, VALLEY), city: createMusic(ctx, engine.music!, CITY), aboard: createMusic(ctx, engine.music!, ABOARD), tribute: createMusic(ctx, engine.music!, TRIBUTE_PIECE), opening: createMusic(ctx, engine.music!, OPENING), race: createMusic(ctx, engine.music!, RACE_PIECE) };
    const breeze = createWind(ctx, engine.ambience!, 'breeze');
    const country = createCountryNight(ctx, engine.ambience!);
    const city = createCityNight(ctx, engine.ambience!);
    const aboard = createAboard(ctx, engine.ambience!);
    const stage = createStage(ctx, engine.music!);
    const crowd = createCrowd(ctx, engine.ambience!);
    const rally = createRally(ctx, engine.ambience!);
    q('[data-cheer]').addEventListener('click', () => (on('crowd') ? crowd.cheer() : stage.cheer()));
    const on = (k: string): boolean => q<HTMLInputElement>(`[data-loop="${k}"]`).checked;
    const tick = (now: number): void => {
      requestAnimationFrame(tick);
      const height = sim.swing ? 0.5 - 0.5 * Math.cos(now / 900) : sim.height;
      loops.hum.set(on('hum'), sim.speed);
      loops.beam.set(on('beam'));
      loops.lift.set(on('lift'), height, sim.stability);
      loops.wind.set(on('wind'));
      loops.crickets.set(on('crickets'), sim.night);
      breeze.set(on('breeze'));
      country.set(on('country'), sim.night);
      city.set(on('city'));
      aboard.set(on('aboard'), true);
      const chosen = q<HTMLInputElement>('[name="piece"]:checked').value as keyof typeof pieces;
      for (const [name, music] of Object.entries(pieces)) {
        music.play(name === chosen && q<HTMLInputElement>('[data-music]').checked);
        music.setIntensity(Number(q<HTMLInputElement>('[name="intensity"]:checked').value) as Intensity);
        music.update();
      }
      // The siren drives past, from left to right and back, coming close in the middle.
      const pass = Math.sin(now / 4000);
      loops.siren.set(on('siren') || on('fbi') ? 1 - Math.abs(pass) * 0.7 : 0, pass, on('fbi'));
      // The ship flies over the stage and away again.
      const by = Math.sin(now / 6000);
      stage.set(on('stage'), 1 - Math.abs(by), by);
      crowd.set(on('crowd'), 1 - Math.abs(by), by);
      rally.set(on('rally'), 1 - Math.abs(by), by, true);
    };
    requestAnimationFrame(tick);
  });
}
