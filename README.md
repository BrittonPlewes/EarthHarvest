# Earth Harvest

A cartoony 3D browser game for PC and phones. You fly a small saucer for the hive. Each night you come down to Earth and lift people, cows, crates and anything else not bolted down with your tractor beam. Then you bring them back to the mothership before the sun comes up. Stay in the dark: the locals call the police, the farmers have shotguns, and the FBI is never far behind.

**[Play it in your browser](https://brittonplewes.github.io/EarthHarvest/)**, on a computer or a phone.

![The saucer above the Earth, with the hive's first transmission](docs/screenshots/opening.jpg)

| | |
|---|---|
| ![Lifting a van out of a desert camp](docs/screenshots/desert-beam.jpg) | ![Beaming a cow out of a farmyard in Harvest Valley](docs/screenshots/valley-farm.jpg) |
| *The desert: hippie camps, truckers and a truck stop* | *Harvest Valley: farms, livestock and armed farmers* |
| ![The city at night](docs/screenshots/city.jpg) | ![The race along the road between nights](docs/screenshots/race.jpg) |
| *Downtown: streets, towers and parked cars* | *The race along the road to the next place* |

![The hive's orders on its green monitor](docs/screenshots/orders.jpg)

## How it plays

1. You come in at one end of the road. A mothership is hidden somewhere on the map, sending out sonar pulses. Follow them to get your orders and visit the workshop.
2. The night runs from sunset to dawn. Lift what the hive wants with your beam. Hold steady while things rise, or they fall.
3. Your hold fills up, and a heavier ship is slower. Fly back to the mothership to unload.
4. The sky gets lighter as the night goes on, and so does your ship. People who see you get curious, then alarmed. They hide and call the police, and more trouble follows: the militia, the FBI, and worse.
5. Meet the quota, and the mothership flies off. Leave by the far end of the road, race to the next place for bonus credits, and spend them on upgrades.

There are three lands so far: the desert, a valley of farms and small towns, and the city. Along the way you'll find disguises (a cloud, a blimp), fuel and sewage tanks that break in interesting ways, rare finds hidden in barns, and buildings that can be wrecked by dropping things on them.

## Controls

| Action | Keyboard | Phone |
|---|---|---|
| Fly | Arrow keys | Drag with your right thumb |
| Tractor beam | Hold Space | Hold the beam button |
| Drop a crate | X | Drop button |
| Disguise | C | Hide button |

## Running it

You need [Node.js](https://nodejs.org/) 20 or newer.

```
npm install
npm run dev          # http://localhost:5180
npm run dev:phone    # also reachable from a phone on the same network
npm test             # unit tests
npm run build        # production build in dist/
```

Every push to `main` is built, tested and published to GitHub Pages by `.github/workflows/pages.yml`.

A few things you can add to the address for testing:

- `?night=7` plays that night with a typical ship for that point. Nothing is saved.
- `?land=rural` or `?land=urban` goes straight to the valley or the city.
- `?race` (with `&night=6`, for example) goes straight to the race before that night.
- `?debug` shows frames per second.

## How it's made

- [Three.js](https://threejs.org/) for the graphics and [Rapier](https://rapier.rs/) for physics, in strict TypeScript, built with [Vite](https://vitejs.dev/) and tested with [Vitest](https://vitest.dev/).
- Everything you see is made by code: the terrain, the textures, the people, the vehicles, the buildings and the Earth. There are no image or model files.
- The game logic runs at a fixed 60 steps a second, separate from the drawing, so it can be tested without a browser.
- Maps are generated from a seed, so a night can be replayed exactly.
- People, animals and pursuers are data (`src/config/npcs/`), made up of small reusable behaviors (`src/systems/npc/behaviors/`).
- Tuning numbers live in `src/config/`. Saves are kept in the browser and carry a version, so old saves still load.

`CLAUDE.md` has the full design notes and the state of each part of the game.

## Status

This is a hobby project in progress. Still to come: breaking through roofs to reach people hiding indoors in the city, the military, the Men in Black, sound, and a round of balancing.
