# Prompts

Every prompt from Britton, in order, as a transcript of how Earth Harvest was made. New prompts are added at the end. It starts with the questions and answers that shaped the game and the first CLAUDE.md. Where an answer replies to Claude's questions, a short note in italics says what was asked.

## 2026-12-19

### Shaping the game and CLAUDE.md

> This is a project for a game that I will eventually move to Claude code, but I want to start in chat to first build an effective Claude.md file. Ask me questions about the game I want to make and let's figure it out together.

*Claude asked about: 1. platform, 2. view, 3. core loop, 4. opposition, 5. tone and art, 6. progression, 7. controls, 8. scope.*

> 1. Let's make it a browser game, with the option to play both on pc and mobile.
>
> 2. Let's make it 3d, but a 3/4 view.
>
> 3. The core loop will be a quota needed before the timer runs out. The timer will essentially be time of day - start abducting people when the sun goes down, get as many as possible before dawn.
>
> 4. If you fail to get everyone in a house/car/barn, they call the police/FBI/men in black and they chase after you.
>
> 5. It should be cartoony for sure, but let's still leave room in the style for interesting terrain, physics, and lighting.
>
> 6. The progression will be ship upgrades. The further into the game you get, the better your ship will become. Speed/payload size/tractor beam strength will all be in play. Later levels you'll also get the ability to make your ship appear like a cloud or a blimp, or some other mundane object for a period of time.
>
> 7. Controls on pc will be arrow keys, mobile will be a touchscreen joypad.
>
> 8. I don't have long term plans for the game, but if I keep having new ideas I'll keep adding them.

*Claude asked about: 1. tech (Three.js or Babylon.js, TypeScript), 2. how the beam is triggered, 3. how people react, 4. unloading at a mothership, 5. hand-built or generated levels, 6. being shot down and a heat meter, 7. how upgrades are earned, 8. saving.*

> 1. I really don't know the difference between the two. I'd like to keep the setup flexible, but would like the ability to have fairly complex physics. Why do you recommend three over babylon?
> 2. The beam action will be one of the parts of the game requiring some skill. It should have a trigger button, as timing will be important. The tractor beam you use to lift people up from their homes/barn/car/whatever takes a bit of time to get a grip of an object, and lifts them up slowly. If you move the ship too much while lifting an object, then you risk losing hold of the object. Bigger objects/people take longer to lift, which is why tractor beam upgrades will be an important part of the game.
> 3. People will definitely have different behaviors to seeing you. Some people will flee, others, the southern stand-your-ground types, will fight back. Some people, the mulder/scully types, will be actively looking for you.
> 4. Yes, once the payload is full you need to return to a main ship to get back off the ground. Playing payload against time will be important. The longer you stay away from the mothership, the more people you can collect. However, the bigger your payload gets, the more sluggish your ship becomes. Also, the longer you wait to get back to the mother ship, the brighter it gets outside, meaning it's easier for people to spot you. So timing is everything.
> 5. Let's make maps procedurally generated, but each successive level will be a different landscape type. We'll start out in the desert, move into rural areas where there's farms, small towns, and more people. Later levels will be in urban environments where stealth is especially important.
> 6. Yes, there will be a heat meter, that will dictate a person and later a community's behavior. Individuals will be on a spectrum of relaxed, to suspicious, to full-on aware of your existence. Depending on the person, they'll move between that spectrum faster. Some farmers are always tense, so they're always on guard. Other people, like hippies camping in the desert, are more self-involved and less likely to notice you. People with ill intentions toward you can shoot you down, which is why it's dangerous to get the cops called on you.
> 7. Upgrades will happen between levels. Based on the number of people you abduct, you'll come away with credits to upgrade your ship. Some levels will also have you seeking out specific objects in the map (fuel tank, nuclear core, etc) that you need for specific upgrades.
> 8. We'll need the ability to save.

*Claude explained why it recommended Three.js with Rapier, TypeScript and Vite, then asked about: 1. failing, 2. what can be abducted, 3. what breaks a disguise, 4. audio, 5. working style and GitHub.*

> Three/rapier/typescript/vite sounds good to me. I'd rather work with something that claude code is most capable/reliable with to avoid bugs.
>
> 1. For now if you get shot down, you have to retry the level.
> 2. Everything not tied to the ground should be liftable with your tractor beam, however only certain objects are of value. This will be difficult, but if you drop a heavy object on a house/car/etc we should see damage. This will be an important feature later in the game when you need to get into buildings and such. You can't just pull people through windows of bigger buildings, you need to break a hole in the roof to grab the people through.
> 3. Disguises would be broken by moving, letting someone skeptical get too close, or using your beam. Basically anything to break the illusion of the disguise.
> 4. Simple sound effects early on are fine, but we can mostly leave that for later. I'll want a cool soundtrack for sure!
> 5. Let's work locally for now in the provided folder, but later on I'll setup a github for us to commit to.

*Comments on the first draft of CLAUDE.md:*

> On the starting behavior types (fleers, fighters, seekers): Hopefully we can keep this modular and flexible. Based on the terrain we're in there could be many different types of people and responses available.

> On the heat meter: Community awareness at low levels will still have a falloff. Groups of people will feed off each other's awareness, but moving away from them will put you back into a safer zone.

> On the pursuers (police, then FBI, then MIB): Also, in more rural areas, people should form little militias to come after you. Guys in the back of their pickup trucks, that kind of thing. That would be the step between police and FBI. Between FBI and MIB, the military would get involved, with bigger guns. The MIB have more space-aged tech, possibly even other UFOs.

### Building the game

> okay I'm happy with how our first draft of claude.md looks. Let's start coding!

> Given how long it takes to pull someone up, I think the early "lock on" step of the beam is unnecessary

> ok that works well, what's the next phase?

> can we work on the flight mechanics too? maybe this is still being worked on, but the mesas you added seem to have a really wide collision radius, they're hard to navigate between. Maybe that's something we can work on later once we have the behavior of people working well.

> pretty good, however they don't seem to react at all when we're nearby. It's not until we start beaming people that the others react.

> yeah they should notice a bit further away. Their states seem a bit too binary too, there should be a progression of concern before they go straight to panic. Likewise, their panic would subside slowly, so that when they come out of hiding they're still on edge.

> ok that's great, let's go to calls and police

> the police might be a bit too overpowered. They shouldn't be able to shoot you from the car, cops should have to get out and fire at you.

> A bigger map is good, but there should be more variety to the mesa size. Some it should be possible to fly over, but some should be too tall and you have to go around. Let's also add more variation to the general height of the terrain.

> ok we're getting somewhere, although the movement got a bit jittery since we added the varied terrain height.

> is the ability to lift cars setup? I'm not able to pick up the police cars, but maybe that's just because they're too heavy?

> yep that's perfect, currently we have no defense against the cars except running, so being able to pick one up is great. If they're dropped on a mesa they should be stranded there. Also, dropping a crate or another car onto the cop cars should damage them.

> ok what's the next step?

> sure let's setup a local git and then go to phase 3

> that's working well, let's move on to phase 4

> If there's multiple truckers in the diner when someone runs in for shelter, that could spawn a militia as well, provided there's a pickup truck parked there.

> Spawning a militia should happen in lieu of the police.

> Ok, on to phase 5

> Let's make it possible to wreck buildings and vehicles

> Let's work on the graphics a bit before the next phase. Cartoony is good, but I'm not sure the low poly look is what I'm after. Can we get rid of the facetted look on the terrain, add more variety and realism to the shape of the mesas, and add some texture to the ground. Once that's working, we can improve the look of people, cars and tents.

> Looks great, can some the mesas have more of a monument valley kind of look? Fewer flat top spires and more interesting shapes. Possibly even some arches.

> Looks fantastic! Ok, next up let's work on people,  vehicles and buildings.

> The people are cute, like little Playmobil people. Really great. Can we tilt the camera a bit lower to give a better view to the horizon? Like 10 degrees lower

> the militia in the trucks should have one or two people riding in the back that can shoot while driving.

> can we add more haze to the atmosphere? when the sun or moon are low on the horizon we can see a hazy bloom in the direction of the lightsource to indicate the sun is setting/rising.

> based on how the shadows move, the sun isn't really setting. Can we try a realistic sun/moon rotation where they actually rotate across the sky and cross the horizon?

> should it be accessible on my phone?

> the moon should rise a bit sooner, so there's less dark time between sunset and moon rise. Also, can we swap the position of the mobile controls so that the beam button is on the left.

> on mobile the view should be about 30% wider and 25% less hazy to make the contrast better.
>
> Also, let's have a gradient on the cop spotlights so they're not perfect cones. Their headlights and sirens should glow slightly off screen so we know they're close by. Same with the lights from the truck stop, it should be glowing off screen when we're close.

> the arrows pointing to the mothership and police seem to point in the wrong direction when you get close to the edge of the map. Anyway, we should get rid of the arrows for the police, don't want to make it too easy to avoid them.

> the truck stop should have big bright glowing lights around it. This will be critical later when light becomes a stealth element.

> nitpicky thing, but the light banding around the firepits doesn't really fit the aesthetic anymore, let's smooth that out

## 2026-12-20

> ok. What would be the next phase?

> sure, let's do stealth lighting first

> ok that works pretty well! Let's do rural land next

> yes, let's add livestock and more vigilant farmers

> it's a little stuttery on my phone, but my android is a bit old (pixel 4a) so maybe I'm expecting too much

> that managed to run at 45-60fps, with sharpness at 1.35. Felt much better!

> yes, working on the pursuers is a good idea. The farm level is quite easy currently.

> ok, this is fun! we might need to spend some time rebalancing difficult and things at some point, but as a starting point it's great

> special objects is great. We could have a lot of fun with things like fuel tanks and septic tanks, in terms of what happens when they're dropped. Let's explore that next.
>
> The meteor is a fun idea. We should also consider having some rare alien artifacts hidden in people's barns. You only find them if you destroy the barn, but they unlock extras.

> nah let's do disguises!

> ok! that's really cool. What do you think the next phase is? is it time to build the urban environment, or should we work on the transition between the nights?
>
> I think a good game mechanic should be to use the road as entry and exit points. You start the level at one end of the road. In order to get your instructions for the level you have to first find the mothership. Then you achieve the goals, then follow the road to the exit and end up at the next place. The exit should have a big road sign indicating where we're headed next. Maybe we can come up with a mini game to play between levels, something involving following the road.

> great, let's start the first step.

> the title should say "find the mothership for instructions!" when you first drop in. The entry point should always be bottom of the map, and the exit should be at the top.

> the mothership workshop should pop-up the first time you find it in each map

> sure let's fix the patrol car

> let's do the mini game!

> looks great! Although let's not have so many billboards that mention us directly, let's just have regular road signs mentioning future towns/locales and truck stops. The only signs that suggest ufo activity should just be like "See something odd? Report it! It's your civic duty."
>
> Also, the police roadblocks are a bit too much.
>
> Also! I found it surprisingly hard to avoid the overhangs, I think it's hard to judge our height in depth.

> I'm only really able to lift one thing, and then nothing else works. Also, let's have a longer animation of the ship coming up the road when we enter the new map after the race.

> ok I'm happy with this for now. Can we start on the urban biome next?

> Pretty sweet! Let's make the screen when you reach the mother ship just the instructions. Going to the shipyard should be an option on that screen, rather than trying to cram it all onto one page.

> Let's update the writing on the mother ship page to introduce a more distinct voice. The mother ship is the voice of the hive mind, delivering instructions in a creepy manner. Objects of desire should be referred to in disconnected semi-obscure terms. People are referred to as earthlings, trucks/cars are transport machines, livestock are domesticated animals, etc...

> Also, can we spice up the design of the mother ship pages to look more like a retro display monitor displaying transmissions.

> The main hud should be formatted similarly to the mother ship dispatches, to make it look like a consistent set of instruments.
>
> Also, "find the mother ship" should be re-written in the voice of the hive mind, beckoning to us to seek them out. Instead of a blue glow, there should be a sonar like pulsing coming from the mother ship.

> Make sure the writing says "collect and return to us", currently the way it's worded it's not clear that's the objective.
>
> an upgrade option should be to be able to lift more than one thing at a time.

> ok we need an opening screen. Before we go down to level 1, there should be an introductory screen, showing the player ufo hovering over the earth, explaining the game through the voice of the hive.

> great! But when you hit descend, the ship should fly down to the earth.

> there needs to be an animation when things are being beamed up from the hold to the mothership, just to sell the idea that it's happening. Otherwise you just need to watch the bars.

> warnings like "police have been called" should be over the main screen, in the voice of the hive.

> that's good, although the animation to bring up the screen interface shouldn't repeat if there's already a warning up. When multiple people call the police at the same time it flickers. Also, the warning should be lower to not get in the way of visibility.

> the intro dialogue is too long to fit into a single screen on mobile. You'll need to break it up into multiple pages.

> the hud elements like warnings/stability and inventory should be semi-transparent, they're blocking the view.
>
> Also, once you've satisfied our quota for the level, the mothership should take off and the hive should tell you to move on to the exit with text formatted the same as their first beckoning dialogue. More pulsing should come from beyond the exit, to suggest the next mothership location.

> let's change the name of this game from Ufo Harvest to Earth Harvest. I'm making a github repo for it.

## 2026-12-21

> ok the repo is here:
> https://github.com/BrittonPlewes/EarthHarvest

> we should setup a readme.md. Any preferred screenshots you want to include?

> I'd like to set this up to work from github pages. What changes are required?

> yup let's push it

> where do I find "re-run all jobs"?

> great, it's working. Ok, time to work on sound. How would you go about figuring out the soundscapes?

> sure let's start there

> haha sure sounds great

> let's just start part 2 first, we don't need to push until the sound is complete.

> can we include something similar to the wilhelm scream when people are dropped? just occasionally, don't want to overdo it.

> the yelp should be higher pitch than that

> sure, that'll work. Ok, now how are you going to do music?

> sure, let's hear it

> did that sample include the noticed/chased sections?

> I think what you have as an escalation feels really nice just as the general mood. The synth base with the pluck and theremin works great as an energetic baseline. Let's aim for the most dramatic version as the chased section, and then use a midpoint as the "noticed" section. We need a heavier drum line, and more of an imposing bass line for the chased section.

> let's reshuffle one more time. the pluck sounds are good for the noticed, but let's have a calmer version for when there's no attention on us. But the pad and slow bass should still stay there to maintain some momentum.

> ok sounds great. What would you suggest for the rural sound?

> sure, go for it

> what would be the music for the city levels?

> let's do it

> ok let's do the opening theme. What do you have in mind for that?

> yes, love to hear what you come up with

> sounds great. Ok, now the race music. It can be the same music in all situations, but we should really focus on it being exciting and energetic.

> that's great. We should still have a further escalation for the race music as we reach the end.

> I don't think the organ is working, it clashes with the theramin

> ok I had it wrong, it's the synth that clashes. The organ was okay

> ok this works. What's left, the stingers for success and failures?

> yes, let's go

> ok, we need to make some revisions. The beam sound is far too loud, it sounds like the horn of a truck. It should be a low bassy wobble. Also, let's play with the proximity of the police sirens, they should be super quiet unless they're really close. Currently it gets annoying fast.

> the beam sound great. Let's try a different style for the sirens, can we try the british sound instead?

> ok that's a little better. Let me try it out in game.

> ok that works, let's make the beam sound a little louder and the sirens quieter overall.

> ok let's push that

> what's the breakdown of the individual levels?

> let's reduce the desert and valley levels to 3 each

> let's add a fourth desert level that spices things up a bit. Instead of the normal setting, this is alongside a big playa, where a bunch of tents and trailers are circled around a dance stage, with a burning effigy of a person in the background. We've stumbled upon burning man. Everyone should be hippies, and most of them should be fairly relaxed about our presence.

> revelers should have a heart over their heads instead of !, to show they're not alarmed

> ok, next up. The 3rd valley level (level 6 overall) is going to have a similar change of pace. Instead of the normal farms and such, there'll be a big rodeo going on, with people in stands around a big central area with people riding horses and cows.

> ok this is great, push it!

> can you make a file called "prompts.md" and update it with each new prompt from me, just to keep a transcript.

> oh, can we also include the prompts that helped generate the claude.md? a lot of the shape of the game was defined there.

> what's the average time to complete the race levels? I'm trying to make a piece of music to fit it.

> ok, the 9th level (3rd city level) also needs a similar "bonus round" level there there's a big grouping of people. This time, it'll be a massive protest, a big group of people going down a street leading to a park in the centre of down (not the one where the mothership is) where a stage is setup and someone is on a megaphone with signs behind them. The protest should be against random abductions, so people should have signs with pictures of aliens crossed out, and signs like "I want to stop believing!".

> ok, let's have the desert be 3 nights as well, with the festival being the 3rd

> ok, let's start a new thread to work on level 10, which will be back on the mother ship.

> let's do both option 1 and option 2, as two separate levels.
>
> The mothership will be a semi-glass bottom structure, so that we can see that we're in orbit above earth. Level 10 will be a containment leak, as you say. We've been called back to the mothership to clean up the mess. Earthlings all run for airlocks and try to escape (but in actuality can be seen just drifting off to space. All the same, in this case the time factor is about getting a certain percentage of humans back before they escape. We can work on the next level after.

> ok that's great, although the tanks should fail closer together, currently this is a bit too easy

> let's do night 11. Instead of people, the ship is filled with aliens. The mothership wants you to come to the middle of the ship to be paid tribute, but actually it's a trap. Aliens start shooting at you, so you have to pick them up, but your hold can't hold enough to stop all of them. Pick up explosive canisters and drop them on the airlocks to drive the aliens out. Once you've blown up all 4 airlocks, the mothership explodes, and you're free to fly off on your own.

> hah! it's great. Let's push it
