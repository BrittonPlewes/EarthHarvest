# Prompts

Every prompt from Britton, in order, as a transcript of how Earth Harvest was made. New prompts are added at the end. The prompts from the earlier talks in which the first draft of CLAUDE.md was written are not included.

## 2026-12-19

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
