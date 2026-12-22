# Earth Harvest

A cartoony 3D browser game for PC and mobile. You pilot a UFO, abducting people (and anything else not bolted down) between sunset and dawn to hit a quota, while avoiding the locals, the police, the FBI and the Men in Black.

This is an open-ended hobby project. New ideas get added over time, so keep systems modular and easy to extend.

## Status

- Phase 1 (minimal playable prototype) is built.
- Phase 2 (NPC awareness) is built: stages of concern, hiding, phone calls, community heat, patrol cars, hull damage, repair at the mothership, and being shot down. Patrol cars can be lifted, dropped, stranded on mesas, and damaged by things dropped on them.
- Terrain is built: a bigger desert with rolling hills, low mesas to fly over, tall mesas and spires to fly around (they also block sight and bullets), and cliffs marking the map edge. The ship follows the height of the ground.
- Phase 3 (progression and saves) is built: credits, the upgrade shop, harder nights, and versioned saves in `localStorage`. Tuning lives in `src/config/progression.ts`.
- Phase 4 (desert variety) is built: a road with a truck stop (`src/world/road.ts`, `src/config/road.ts`), hippie camps, and truckers. Camp kinds and their rosters are data in `src/config/level.ts`. Nothing drives on the road yet.
- A first militia is built (`src/systems/militia.ts`): if someone runs into the diner while at least two truckers are inside and a pickup is parked outside, the truckers arm themselves and drive after the ship. The militia comes instead of the police: nobody in the diner calls, and no new patrol cars set off while it is out. Lifting the pickup away first stops them, and then they call the police after all. One of them drives and the others (one or two) stand in the back and shoot while the truck circles the ship (`bed` in `src/config/pursuers.ts`). A hard hit throws them out.
- Phase 5 (destruction) is built: tents, vans, trucks, the diner, fuel pumps and the donut sign have health (`src/config/structures.ts`) and are wrecked by dropping things on them (`src/systems/wrecking.ts`). Wrecked hiding places throw everyone out, fuel pumps explode, and the noise alarms people.
- Graphics pass, part 1 is done: smooth ground with sand, gravel and mud textures, and weathered, layered mesas. `src/world/mesaShape.ts` defines each mesa's shape for physics, flying, sight and rendering alike. Rocks stand alone or in formations (buttes, mittens, rows of needles; `FORMATIONS` in `src/config/terrain.ts`), and there are arches the ship can fly through (`src/world/arch.ts`). Textures are made by code in `src/render/textures.ts` and applied by the materials in `src/render/surfaces.ts`.
- Graphics pass, part 2 is done: smooth people, vehicles and buildings, all made by code in `src/render/models/`. `shapes.ts` there has the building blocks (`loft` makes most smooth shapes), and `src/render/modelMaterial.ts` gives every part a finish (gloss, glow, dust) within one draw call. People have jointed limbs, posed in `src/render/poses.ts`; what they wear is part of `look` in their archetype. Only what the camera can see, or whose shadow it can see, is drawn (`src/render/viewArea.ts`), up to `VIEW.drawDistance` from the ship.
- Haze: distant ground fades into colored air, and a low sun or moon glows through it from its own side (`src/render/haze.ts`). The sun and moon move along tilted arcs and cross the horizon (`src/render/skyPath.ts`): the sun sets early in the night and rises near the end, and the moon is up in between. Their paths and colors are `SKY_BODIES` in `src/config/view.ts`, next to the sky colors in `SKY_KEYS`. This is only for looks; how easily the ship is spotted is `BRIGHTNESS_KEYS` in `src/config/awareness.ts`.
- Touch devices get a wider view with thinner haze (`VIEW.touch`, `src/render/device.ts`). Sirens, headlights and the truck stop glow in from the edge when they are just out of view (`src/render/glowsView.ts`, `GLOWS`).
- The truck stop is lit by tall lamps (`lampPost`) that use real lights (`src/render/lampsView.ts`), and a wrecked lamp goes dark. Reach and brightness are data in `src/config/lights.ts`.
- Light is a stealth element: `GameSim.exposure` (`src/systems/exposure.ts`) combines the sky with lamps and campfires near the ship, and decides how far and how fast people and pursuers spot it. The HUD shows it as "Visibility". New light sources only need an entry in `LIGHTS`.
- Phase 6, step 1 (the rural land) is built: 'Harvest Valley' takes over from night 4 (`LANDS` in `src/config/level.ts`, `landFor`). It has a small town on a winding road, farms with dirt tracks and crop fields, groves, and woods around the edge. Where things go is `src/world/countryside.ts` with data in `src/config/countryside.ts`; looks are `src/render/countrysideView.ts` and the models `farm.ts`, `town.ts` and `plants.ts`. Tracks and furrows are painted on the ground from a map texture (`src/render/landMap.ts`). Open the game with `?land=rural` to play there right away.
- Phase 6, step 2 (the locals) is built. Farmers walk a round through their yard (`patrol`, `FARMYARD.round`) with flashlights: they see further where the light points (`watch` in their archetype), and once suspicious they hold it on the ship, which raises `GameSim.exposure` (`FLASHLIGHT_EXPOSES`). Each farm has an armed farmer who takes aim as a warning when alarmed, and shoots once fully aware (`gun`, `src/systems/npc/behaviors/defend.ts`). Villagers are still plain civilians.
- Livestock (`src/config/npcs/animals.ts`): cows, sheep, pigs and chickens are archetypes with a `species`, so they share awareness, lifting and falling with people. They live in paddocks, yards and open herds (`countryside.herds`). Their fear spreads to people nearby. Drawn by `src/render/animalsView.ts` with models in `src/render/models/animals.ts`.
- Phase 6, step 3 (tougher pursuers) is built. In the valley, heat brings one patrol car, then the farm militia, then the FBI (`response` in `src/config/level.ts`; `reinforcements` adds more on later nights). Farm trucks are `local`: they only set off from where they are parked on the map, so taking or wrecking them beforehand weakens the militia. The FBI has `travelSec` (a warning, then 20 s), works as a `team` (shares sightings, cuts the ship off, sweeps a growing circle together) and holds a `spotlight` on the ship, which raises `GameSim.exposure`.
- The game opens on the player's saucer above the Earth among the stars (`src/render/introView.ts`, numbers in `src/config/intro.ts`, all drawn by code), with the hive explaining the game on its green monitor, a page at a time with the controls last (`TITLE_PAGES` in `src/ui/screens.ts`). 'Descend' sends the saucer diving down to the Earth (`INTRO.dive`), and night 1 fades in from the evening light. The welcome-back card uses the same picture.
- `?sounds` is the sound test page.
- Three nights in each land (Britton's choice), the third of them a special night: desert 1 and 2, the festival on night 3, valley 4 and 5, the rodeo on night 6, city 7 and 8, the protest on night 9, on board the mothership on nights 10 and 11, and the city again from 12 on (`returns` in `LANDS`, so it isn't announced as new). Requests come from nights 2, 4 and 7, UFO hunters from 3, 5 and 7, extra pursuers per land in `reinforcements`.
- The containment leak (night 10, `CONTAINMENT_LEVEL`, `?land=mothership` or `?night=10`): called back on board, in orbit. Six cells of earthlings from all lands fail one after another, and everyone makes for an airlock, some of them dancing or with their signs. An airlock opens a few seconds after the first gets there (until then they can still be lifted), and whoever is in it drifts off into space, most of them below the glass floor. Bring half of them back to the core in the middle (`share`); each one more pays credits. The night ends once everyone is back or gone, or too many are lost. No road, race, quota, clock, police or disguise. The deck is round and flat (`DECK`), and all numbers are in `src/config/containment.ts`; layout and the way to an airlock are `src/world/containment.ts`, rules `src/systems/containment.ts` (`GameSim.containment`), running `src/systems/npc/behaviors/escape.ts`. Looks are `src/render/deckView.ts` (floor, fields, doors) and `src/config/orbit.ts`; the Earth is `src/render/earth.ts`, shared with the opening and baked into a texture once. Lighting is fixed there, without haze. Its sound is `src/audio/aboard.ts` (`aboard` in `SOUNDS`) and its music `ABOARD`. `roadPlaceFor` keeps the mothership off the road signs. A simulated pilot in `tests/containment.test.ts` helps with balancing.
- The tribute (night 11, `TRIBUTE_LEVEL`, `?land=tribute` or `?night=11`): the same ship, filled with the hive's own, who bow and invite the pilot to the middle to be honored. It is a trap: a cage closes, the guards shoot, and nothing can be unloaded any more. Phases are `invited`, `held`, `fight`, `doomed`, `free` (`src/systems/tribute.ts`, `GameSim.tribute`; numbers in `src/config/tribute.ts`, layout `src/world/tribute.ts`). Canisters come up on four racks; two dropped on an airlock blow it open, which sweeps everyone near it out into space and brings a few reserves. With all four open the mothership breaks up: fly out through a gap, and it explodes behind the ship (the camera looks back). Lost only by being shot down. Guards are `drone` and `enforcer`, with ray guns (`ray` in a gun); `acolyte`s have none and run about (`hive` in an archetype gives the alien head; behaviors in `src/systems/npc/behaviors/guard.ts`). There are more guards than fit in the hold, but each one aboard makes the rest shoot slower (`aboard`), and so does one hanging in the beam (`hostage`); X drops canisters first, then throws guards out. Looks are `src/render/tributeView.ts` (`createHall` in `deckView.ts` is shared with night 10), sounds `src/audio/hive.ts`, music `TRIBUTE_PIECE`. `isAboard(level)` is true for both nights in orbit. A simulated pilot in `tests/tribute.test.ts` helps with balancing.
- After night 11 a piece of the hive has survived, and it calls the ship back to work (`journey.remnant`), so the city goes on from night 12. This was Claude's choice, to keep the game going; Britton may want something else.
- The rodeo (night 6, `RODEO_LEVEL`, `?land=rodeo` or `?night=6`): a dirt ring behind a fence, with stands all round but for the gate, built on a bank of raised ground (`Bank` in `src/world/terrain.ts`, set on a `Flat`), so the fans in them stand on the seat rows. Layout is `src/world/rodeo.ts` with data in `rodeo` in the level and `src/config/rodeo.ts`; the stands are drawn by `src/render/rodeoView.ts` (no colliders), floodlights are lamps (`floodlight`). Riders go round the ring on horses and bucking bulls (`MOUNTS` in `src/config/npcs/animals.ts`: animals with `rider`, and `bucks`; a rider is drawn by `RIDER` in `src/render/models/animals.ts` at the animal's `saddle`, and screams when lifted). Fans are `rodeoFan` in cowboy hats (`cowboyHat`). Pens of cows and horses wait behind the stands, the ranchers' farm trucks by the gate are the militia, and horse trailers behind them are where people hide and call. The stands murmur and cheer (`createCrowd` in `src/audio/festival.ts`, `crowd` in `SOUNDS`), louder when someone is taken from the ring. Horses whinny.
- The protest (night 9, `PROTEST_LEVEL`, `?land=protest` or `?night=9`): the city, with a march against abductions along the street below one of the parks (not the mothership's) and into it, where a stage stands at the back with a banner and signs (`src/render/protestView.ts`, textures by code in `src/render/signs.ts`) and an `organizer` with a `megaphone` (`shout` pose, `rally` behavior) speaks to the crowd. Layout is `src/world/protest.ts`, data `protest` in the city config and `src/config/protest.ts` (sign designs in `PROTEST.signs`). `protester`s carry a sign held up (`sign` in their look; boards drawn in `src/render/peopleView.ts`), march along a `route` with `once` and then stand in the crowd facing the stage (`faces`). The speaker stands on the stage's platform, a `Plinth` on a `Flat` that raises `Terrain.heightAt` without changing the ground. Sound: murmur, the megaphone and a "no more!" chant (`createRally` in `src/audio/festival.ts`, `rally` in `SOUNDS`); the megaphone stops once the speaker is gone.
- The festival (night 3, `FESTIVAL_LEVEL`, `?land=festival` or `?night=3`): a ring of tents, tepees, vans and silver trailers around a dance stage on a pale dry lakebed (`layout.playa`, where no rock or cactus stands), with a burning effigy behind the stage. Layout is `src/world/festival.ts` with data in `festival` in the level and `src/config/festival.ts`; models `src/render/models/festival.ts`. Nearly everyone is a `reveler`, a hippie who barely notices the ship and waves and keeps dancing (`PARTY` behaviors); `charmed` shows a heart over their head instead of ? and ?!, and only real panic shows !. A few ordinary hippies are mixed in. The stage and the effigy are lights (`LIGHTS`, with `cone: false`) and structures; knocking them down puts them out. Fuel and septic tanks stand beside the stage (`FESTIVAL.tanks`). The stage plays a house beat that carries across the playa, muffled from afar, while the night's music steps back near it, and the crowd cheers now and then and when someone is taken up nearby (`src/audio/festival.ts`, `stage` in `SOUNDS`).
- `?night=8` tries out a night with a typical ship for that point. Nothing is saved.
- Phase 6, step 4 (special objects) is built. Tanks (`spills` in `src/config/props.ts`, numbers in `src/config/spills.ts`, rules in `src/systems/spills.ts`) break when dropped from high enough or when something explodes next to them. Fuel explodes and leaves a fire that eats away at buildings and lights up the ship. Sewage leaves a cloud in which people gag (`sickSec`) and cars are blind (`blindSec`), and whoever was covered in it is worth half.
- Rare finds (`src/config/finds.ts`): a glowing meteorite in a field on some nights from night 2, and three artifacts hidden in barns, which come out when the barn is wrecked. Each is found once. Bringing one to the mothership makes one extra available in the workshop (`EXTRAS` in `src/config/progression.ts`; `finds` and `extras` in the save). Where they and the tanks go is `specials` in `src/config/level.ts` and `src/world/specials.ts`, which comes last so the rest of a map stays the same. Finds can't be dropped from the hold.
- Phase 6 is done.
- Phase 7 (disguises) is built. The workshop sells a cloud (must hold still) and a blimp (drifts slowly); numbers are in `src/config/disguises.ts`, rules in `src/systems/disguise.ts`, looks in `src/render/disguiseView.ts`. While `GameSim.disguisedAs` is set, nobody sees the ship, and people even come out of hiding. It is broken by the beam, dropping things, moving too fast, a hit, an empty charge, or a `skeptic` (armed farmers, the FBI, UFO hunters) inside the purple ring. It can't be put on while a pursuer, gun or camera is on the ship.
- UFO hunters (`ufoHunter`) come in pairs from nights 3, 5 and 7 (`NIGHTS.seekers`). They walk up to odd clouds and film the ship, and the tape goes to the police (`src/systems/npc/behaviors/investigate.ts`).
- The trip between nights, step 1 (arrive and leave by road) is built. Set by `journey` in the level config, which `nightLevel` fills in; a level without it starts at the mothership as before. The ship always comes in at the bottom of the map (+z) and leaves at the top (-z), so roads always run that way and the camera is turned only a little (`VIEW.camera.yaw`). The mothership is somewhere else on every map (`hideMothership`, so always read `sim.level.mothership`). Until it is found (`GameSim.briefed`), it sends out rings like sonar that sweep past the ship (`src/render/sonarView.ts`, `SONAR` in `src/config/view.ts`), and only then do the quota, the requests and the arrow show. Reaching it shows the orders, with a button into the workshop (`openShop` in `src/main.ts`, `shop` in `src/ui/screens.ts`), once per map; time stands still meanwhile, and `GameSim.refit` fits what was bought. There is no shop between nights. Once the quota is met and the hold is unloaded, the mothership takes off (`GameSim.departed`, `DEPART` in `src/config/view.ts`), the hive says to move on in big letters like its first call, and the sonar pulses come from beyond the exit (`SONAR.beyond`); nothing more can be unloaded. The exit at the top opens (`src/world/journey.ts`, `src/render/exitView.ts`), with a road sign naming the next place (`places` in `LANDS`). Leaving there sets `leftByRoad` and pays `CREDITS.departure`. Dawn with the quota met still counts, without that bonus.
- Each new night starts with the ship coming up the road from outside the map, seen from behind, while the camera swings up to its usual place (`src/render/arrival.ts`, `ARRIVAL` in `src/config/journey.ts`). This is only drawn: the simulation waits until it is over. The mothership is hidden meanwhile, so the view doesn't give it away. The beam button skips it, and trying a night again has none.
- The mothership speaks as the voice of the hive mind, a little creepy, and never uses earthling words for what it wants: people are earthlings, cars transport machines, livestock domesticated animals, a crate a wooden cube (`story` and `wants` in `src/config/requests.ts`, the orders in `src/ui/screens.ts`). Its pages look like an old green phosphor monitor receiving a transmission (`monitor` in `ScreenContent`, `.card.monitor` in `src/ui/style.css`), and the HUD panels match them, see-through so they don't block the view. The list during the night keeps plain words (`label`).
- The Multi-beam upgrade (`beamGrip`) lets the beam hold up to four things at once (`BeamState.held`; `target` is the first). Each extra one slows them all a little (`BEAM.sharedSlowdown`). A vehicle always fills the beam on its own.
- Warnings that matter (police called, filmed, the FBI or militia coming, spotted, lost them, quota met) are said by the hive in a panel at the bottom of the screen, in its own words (`alertFor` in `src/ui/hud.ts`, `.alert` in `src/ui/style.css`). Smaller news in the toast waits while it is up, and a new warning replaces the text without the flicker again.
- Unloading at the mothership is drawn by `src/render/unloadView.ts` (numbers in `src/config/unload.ts`): a stream of light from the ship, and each thing rising up it as a glowing shape.
- Special requests are optional and pay credits (`src/config/requests.ts`, `src/systems/requests.ts`, `NIGHTS.requests`). They are only picked if the map has enough of what they ask for.
- The trip between nights, step 2 (the race) is built. After a won night, 'Race to ...' on the result screen starts a dash of about 40 seconds along the road, seen from behind the ship: steer, climb and dive past obstacles, and hold the beam over traffic and crates for bonus credits. A crash costs some of the bonus, never more than there is, and the next night is already saved before it starts. It can be skipped before and during. Rules are `src/systems/race.ts` (`RaceSim`, separate from `GameSim`), the road and what is on it `src/world/raceRoad.ts`, numbers `src/config/race.ts`, looks `src/render/raceView.ts` and `raceModels.ts`, and the display `src/ui/raceHud.ts`. The beam works for as long as it is held, as in the rest of the game: a version that ran dry and had to recharge left players with one catch. An outline on the next obstacle shows where the ship will pass: green if it fits, red if not (`wouldHit`). Road signs name the towns ahead and truck stops (`src/systems/roadSigns.ts`); keep hints at UFOs rare and indirect, at most one notice per race. No police on this road: Britton found roadblocks too much. A new obstacle or thing to snatch is an entry in `OBSTACLE_KINDS` or `CATCHES` plus a model. The scenery changes on the way if the next night is in another land, and the sun comes up. `?race` (with `&night=4` for example) goes straight to the race before that night.
- Phase 8, step 1 (the city) is built: 'Downtown' takes over from night 7 (`CITY_LEVEL`, `?land=urban` or `?night=7`). A grid of streets (`src/world/streets.ts`, numbers in `src/config/city.ts`) with the road as its avenue; blocks of shops, mixed blocks with one tower, towers with a plaza, parking lots and parks (`src/world/city.ts`). Buildings are `SOLID` kinds in `src/config/props.ts`: low ones can be flown over, tall ones block the ship, sight and bullets (`src/world/buildings.ts`, used by `Terrain`). Buildings outside the map (`layout.backdrop`) are only drawn. Their walls are slippery, or people in the beam catch on roof edges. Offices and warehouses are locked at night; homes, shops, the cinema and hotels take people in. Streets and sidewalks are painted per pixel by `cityMaterial` from a strip texture (`src/render/streetMap.ts`), the ground inside blocks comes from `layout.lots`. Models are `src/render/models/city.ts`; buildings between the camera and the ship open up (`modelMaterial({ seeThrough: true, wide: true })`). Police cars keep to the streets (`routeAlongStreets`) and get out further from the ship (`DRIVING.city`). City people: commuters, night owls, night-shift workers, watchmen with flashlights, and conspiracy bloggers (seekers). Parked sedans and taxis are pursuer defs with force `nobody`. The race to the city shows its skyline on the horizon (`SKYLINE` in `src/config/race.ts`).
- Next: Phase 8, step 2: breaking holes in roofs to reach people hiding inside. Then the military and the Men in Black. A round of balancing at some point.
- Sound, part 1 is built, all made by code with the Web Audio API: the ship's hum (rises with speed), the beam's low, bassy wobble (a brighter drone sounded like a truck horn), a whistle that climbs as something rises and wobbles as stability runs out, a blip and chime on a catch, a slide whistle on a drop, and desert air (wind, and crickets that fall silent toward dawn; none in the city). The engine is `src/audio/engine.ts` (starts on the first tap or key, ambience and effects groups, mute and volume kept in `localStorage`), the sounds `src/audio/voices.ts`, what the game drives `src/audio/gameAudio.ts`, settings `SOUNDS` in `src/config/sounds.ts`. `?sounds` opens a test page with sliders for every setting and 'Copy settings'. Sound switch in the clock panel, or M.
- Sound, part 2 is built: people gasp when they panic near the ship and scream when lifted (each in their own pitch), and now and then one dropped from the beam gives a stock movie yelp (`yelpChance`, at most every `yelpEvery` seconds), livestock moo, bleat, grunt and cluck, police and FBI sirens are a British two-tone nee-naw (Britton's pick over the wail), pan to their side and stay very quiet until they are close (`falloff`; louder from afar got annoying fast, nearest three), gunshots, clangs on the hull, thuds and wrecks, explosions, a sewage splat, radio crackle when the hive's monitor comes on, and an uneasy chord with each hive warning. People and animals are `src/audio/creatures.ts` (voices shaped by vowel filters), the rest `src/audio/world.ts`, shared pieces `src/audio/nodes.ts`. Next: other lands' ambience (valley, city).
- Music, step 1 is built: the desert night's piece, made by code like the sounds. Pieces are data in `src/config/music.ts` (chords, and parts as 16-step patterns, each in a layer: `calm`, `noticed`, `chased`), played by the step sequencer in `src/audio/music.ts` (bass, a growling heavy bass, twangy pluck with an echo, pad, brass stabs, light and heavy drums with toms and a crash, a theremin lead). Britton's direction: calm is only the pad, the slow bass and the theremin, noticed adds the pluck and shaker, and chased is as dramatic as it gets. Layers fade in on a bar line: noticed while heat is up or people nearby are suspicious, chased while a pursuer sees the ship; it calms down a level at a time after `MUSIC.holdSec`. Music has its own switch under Sound (N), and its own volume group.
- Harvest Valley has its own music (`VALLEY`, a country waltz in 6/8 that drifts into minor: organ and boom-chick when calm, banjo, fiddle drone and washboard when noticed, a sinister hoedown when chased) and its own night (`src/audio/country.ts`: frogs, an owl, far-off dogs that bark sooner when people panic, and a softer `breeze`). Each land's piece is `PIECES` in `src/audio/gameAudio.ts`; a piece can set `stepsPerBar`.
- Downtown has its own music (`CITY`: swung noir jazz in C minor with a walking bass, brushes and electric piano when calm, a creeping spy riff, snaps and hi-hat when noticed, a straight synth chase with a pulsing bass, electronic drums, stabs and a rising alarm) and its own night (`src/audio/cityNight.ts`: traffic roar, neon hum, passing cars, far sirens, horns, pigeons, a train). Pieces can `swing`, chords can have a `seventh`, and pattern letters `a`..`l` are notes whatever the chord.
- The opening has its theme (`OPENING`: a drone and pads moving in strange steps, the desert's theremin tune at half speed as the main theme, twinkling stars from the second page, strings and organ on the controls page). Each hive page crackles and the music dips under it (`transmission` in `src/audio/gameAudio.ts`); Descend plays a rising rush (`playDive`) and the first night's music takes over.
- The race has its own piece (`RACE_PIECE`, 140 beats per minute, the same throughout: four-on-the-floor, an octave-bouncing synth bass, offbeat brass stabs, a pluck arpeggio, the main theme on the theremin). It steps up past halfway (claps on every beat, a fast shaker, a busier snare; a synth line there clashed with the theremin) and again for the final stretch (the key goes up a step with `raise`, an eighth-note bass, more crashes, an organ, a snare roll); where is `RACE_MUSIC` in `src/config/race.ts`.
- Stings (`src/audio/stings.ts`, on the music group): a fanfare when a night is won, a cartoon "wah-wah-wahhh" when shot down (the night's music stops behind the result), a three-note chime when the quota is met and a ding for a request (the music dips under both), and a drum fill into a final chord at the end of the race. The sound plan is complete; later ideas can be new entries in `SOUNDS` and new pieces in `src/config/music.ts`.
- Only the lamps nearest the ship use real lights (`VIEW.maxLamps`: 6, or 3 on phones), so levels can have as many lamps as they like.
- Speed on phones: simpler crops without shadows, shadows redrawn every other frame, and a resolution that goes down by itself when frames take too long (`src/render/sharpness.ts`, `SHARPNESS`). Britton's test phone is a Pixel 4a. `?debug` shows frames per second and the sharpness.
- `prompts.md` is a transcript of every prompt from Britton, in order. Add each new prompt to the end of it, word for word, under its date.
- Working locally in `E:\Projects\UFOHarvest`. The repository is on GitHub at https://github.com/BrittonPlewes/EarthHarvest (`origin`, branch `main`). Commit locally as you go, and push only when Britton asks. Every push to `main` is published to GitHub Pages (https://brittonplewes.github.io/EarthHarvest/) by `.github/workflows/pages.yml`; the build uses relative paths (`base: './'`), so it works from that sub-folder.

## Core loop

0. You fly in at the bottom end of the road and find the **mothership**, which gives you your orders and opens its workshop, where you spend **credits** on **upgrades**. You can abduct on the way.
1. A level starts at **sunset**. The level timer is the time of day; the level ends at **dawn**.
2. Abduct people and valuable objects to meet the **quota**.
3. Your ship has a **payload capacity**. A heavier payload makes the ship more sluggish (lower acceleration, top speed, turn rate).
4. Fly back to the **mothership** to unload. Staying out longer means more abductions, but the sky keeps brightening toward dawn, so you're **easier to spot** the later it gets. Balancing payload against time is the core tension.
5. Meet quota, then leave at the top end of the road (or last until dawn, without the bonus) → level complete → earn **credits** → race along the road for a bonus (optional) → next level.
6. **Fail:** if you're shot down, retry the level. (No other fail states yet.)

## Tech stack

- **Three.js** for rendering, **Rapier** (`@dimforge/rapier3d-compat`, which embeds its WASM and works with Vite with no plugin) for physics, **TypeScript** (strict), **Vite** for dev server and bundling.
- Runs in modern desktop and mobile browsers. Test on both.
- **Camera:** 3D world, fixed 3/4 (isometric-ish, angled down) follow camera.
- **Art:** cartoony with smooth shapes and textured surfaces, not a faceted low-poly look, but leave room for interesting terrain, physics and lighting (the day/night cycle is a gameplay mechanic, so lighting matters).
- **Audio:** simple SFX early on (beam hum, abduction, sirens). A proper soundtrack later.
- **Saves:** `localStorage` (or IndexedDB if it outgrows it). Version the save format and migrate old saves instead of breaking them.

## Controls

| Action | PC | Mobile |
|---|---|---|
| Move ship | Arrow keys | On-screen virtual joypad (right thumb) |
| Tractor beam | Trigger button (hold), default Space | On-screen beam button (left thumb) |
| Drop a crate from the hold | X | On-screen drop button (only while carrying crates) |
| Disguise on or off | C | On-screen hide button (only with a disguise) |

Keep input behind an abstraction (`InputState` with `move: Vec2`, `beam: boolean`, …) so keyboard, touch and future gamepad all feed the same game logic.

## Game systems

### Tractor beam (skill-based)
- Hold the trigger to beam. Timing matters.
- **Instant catch:** lifting starts as soon as the beam touches a target. There is no lock-on step (tried and removed: the slow lift is enough of a wait).
- **Slow lift:** the target rises slowly into the ship.
- **Stability:** moving the ship too much while lifting risks **dropping** the object. After a drop, the trigger must be released and pressed again.
- **Mass matters:** bigger/heavier targets take longer to lift.
- Beam **upgrades** (strength, lift speed, stability tolerance) are a key progression path.

### Physics and destruction
- **Everything not anchored to the ground is liftable.** Only some things are valuable (people, livestock, special objects).
- Dropping heavy objects on houses, cars, etc. causes **damage**.
- Later levels: you can't pull people through the windows of big buildings, so you **break a hole in the roof** first (by dropping heavy objects) to reach people inside.
- Start simple (health per building, swap to damaged mesh) and keep room for fancier destruction later.

### NPCs (modular, data-driven)
NPC variety should grow with each biome, so NPCs are built from **archetypes defined as data**, not hard-coded classes. Adding a new kind of person should mean adding a config entry (and maybe one new behavior module), not touching existing code.

- **Archetype = data** in `src/config/npcs/`: model/look, move speed, awareness rates and thresholds, which **behaviors** it uses at each awareness level, and what it does when it's aware (flee, hide, call it in, fight, film you, hunt you…).
- **Behaviors = small, reusable modules** in `src/systems/npc/behaviors/` (wander, flee, hide-in-shelter, call-authorities, shoot, seek, record-video, gather-crowd, …), each with one shared interface. Archetypes mix and match them.
- **Biome rosters:** each biome lists which archetypes spawn and how often (desert: campers, hippies, truckers; rural: farmers, townsfolk, sheriffs; urban: commuters, night-shift workers, conspiracy bloggers…). New biomes bring their own rosters.
- **Starting archetypes** (examples, not a fixed list):
  - **Fleers:** run and hide in houses/cars/barns. Anyone who gets inside **calls the authorities**.
  - **Fighters:** stand-your-ground types who shoot back.
  - **Seekers:** Mulder/Scully types who actively hunt for you.
- **Awareness spectrum per person:** relaxed → curious (glances) → suspicious (stares) → alarmed (edges toward shelter) → aware (panics, hides). Distant sights only make people curious. Panic subsides slowly, stage by stage, and people who come out of hiding stay jumpy for a while. Each archetype moves along it at its own rate (tense farmers are always on guard; hippies camping in the desert barely notice).
- Things that raise awareness: seeing the ship, beam light, ambient brightness (dawn), proximity, noise, seeing others get abducted. Keep these as pluggable **stimuli** with per-archetype sensitivity, so new ones can be added.
- **Heat is local first, then community-wide:**
  - **Local heat:** nearby people feed off each other's awareness (one person spotting you makes their group more alert), spreading with distance falloff. Local heat **decays over time**, so flying away from a group puts you back in a safer zone.
  - **Community heat:** only when local heat gets high enough (someone reaches safety and calls it in, too many witnesses, etc.) does it raise a level-wide **community heat** that changes how the whole area behaves and decays much more slowly.
  - Spread radius, falloff and decay rates are tuning constants in config, and can differ per biome (dense towns spread faster).
- **Pursuers escalate in tiers** as heat rises, each tougher and better armed:
  1. **Police:** patrol cars, handguns, spotlights. Nobody shoots from a car: it has to stop and let officers out, and they have to climb back in before it can follow you. Officers can be abducted.
  2. **Local militia** (mostly rural): armed locals in the backs of pickup trucks.
  3. **FBI:** organized searches, better coordination.
  4. **Military:** bigger guns, heavier vehicles, possibly helicopters/anti-air.
  5. **Men in Black:** space-age tech, possibly their own UFOs.
  - Which tiers can appear depends on the biome (militia mostly in rural areas). Pursuers are archetypes too, so new tiers or biome-specific responders (park rangers, the National Guard) are just data. Hostiles can **shoot you down**.

### Disguises
- Temporarily look like something mundane: a cloud, a blimp, etc.
- **Broken by:** moving, letting a skeptic get too close, or using the beam. Anything that breaks the illusion.

### Maps and levels
- **Procedurally generated** maps; each successive level is a new landscape type:
  1. **Desert** (sparse people, campers, hippies)
  2. **Rural:** farms, small towns, more people
  3. **Urban:** dense and stealth-heavy, buildings with roofs to break
- Generation should be **seeded** so a level can be replayed and bugs reproduced.

### Progression
- Credits earned per level based on abductions → spend on upgrades between levels.
- Upgrade tracks: **speed, payload capacity, beam strength** (and beam sub-stats), later **disguises**.
- Some levels hide **special objects** (fuel tank, nuclear core, …) needed to unlock specific upgrades.

## Folder structure (proposed)

```
/
├─ index.html
├─ package.json / tsconfig.json / vite.config.ts
├─ public/              # static assets (models, textures, audio)
├─ src/
│  ├─ main.ts           # bootstrap: renderer, physics, loop
│  ├─ core/             # game loop, time, events, RNG, save/load
│  ├─ config/           # tuning constants and data tables (ship stats, npcs/ archetypes + biome rosters, upgrades, levels)
│  ├─ input/            # keyboard, touch joypad, InputState
│  ├─ physics/          # Rapier world setup, helpers, collision groups
│  ├─ render/           # scene, camera, lighting, day/night, materials
│  ├─ entities/         # ship, npc, vehicle, building, prop, mothership
│  ├─ systems/          # beam, payload, awareness, heat, pursuit, disguise, damage, quota
│  ├─ world/            # procedural generation per biome
│  ├─ ui/               # HUD, menus, upgrade shop, touch controls
│  └─ audio/            # SFX and music
└─ tests/               # unit tests for pure logic
```

## Coding conventions (reliability first)

- **Strict TypeScript:** `"strict": true`, `noUncheckedIndexedAccess`, no `any` without a comment explaining why.
- **Small, focused modules.** One system or entity per file. Prefer plain functions and data over deep class hierarchies.
- **Data-driven tuning:** all gameplay numbers (speeds, masses, lift speeds, awareness rates, prices) live in `src/config/`, never as magic numbers inside logic.
- **Fixed-timestep loop:** physics and game logic step at a fixed rate (e.g. 60 Hz) with an accumulator; rendering runs every animation frame and interpolates. Never put gameplay logic in render code.
- **Separate sim from presentation:** game state should be updatable without Three.js so logic can be unit tested.
- **Seeded RNG** everywhere randomness affects gameplay. No bare `Math.random()` in game logic.
- **Dispose** Three.js geometries, materials and textures, and Rapier bodies, when entities are removed or levels unload.
- **Mobile performance:** keep draw calls and physics body counts low, use instancing for repeated props, cap pixel ratio, put physics bodies to sleep when idle.
- Unit test pure logic (awareness, heat, beam math, payload, save migration) with **Vitest**.
- Run `npm run typecheck` and `npm test` before calling a task done.

## Dev commands

```
npm install          # install dependencies
npm run dev          # Vite dev server on http://localhost:5180
npm run dev:phone    # same, but also reachable from a phone on the same network
npm run build        # production build to dist/
npm run preview      # serve the production build
npm run typecheck    # tsc --noEmit
npm test             # vitest
```

## Roadmap

**Phase 0: Scaffold.** Vite + TS + Three + Rapier, fixed-timestep loop, 3/4 camera, flat ground, debug overlay (FPS, physics wireframe toggle).

**Phase 1: Minimal playable prototype.** Ship moves with arrows/touch joypad. Beam with slow lift and drop-on-movement. A few wandering people and liftable crates. Payload weight slows the ship. Mothership drop-off. Sunset-to-dawn timer with changing light. Quota and win/lose screen.

**Phase 2: NPC awareness.** Relaxed/suspicious/aware states, flee and hide in buildings, phone calls → heat meter → police that chase and shoot. Shot down = retry.

**Phase 3: Progression and saves.** Credits, upgrade shop between levels, save/load with versioning.

**Phase 4: Procedural desert level.** Seeded terrain and prop placement, campers/hippies archetypes.

**Phase 5: Destruction.** Dropped objects damage buildings and cars.

**Phase 6: Rural biome.** Farms, towns, barns, farmers (tense) and fighters, militia and FBI tiers, special objects for upgrades.

**Phase 7: Disguises.** Cloud/blimp disguise and break conditions; seekers.

**Phase 8: Urban biome.** Stealth focus, big buildings, roof breaking, military and MIB tiers (including enemy UFOs).

**Ongoing:** SFX early, soundtrack later, polish, new ideas.
