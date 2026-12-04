# Little Valley

A tiny Alpine valley sandbox. Shape the land with your finger or mouse and watch the water
find its way: lakes fill, rivers spill over ridges, carve gullies and drop sand.

**Play:** open `index.html` (one self-contained file, works offline, phone and tablet friendly).

## Tools
- **Raise / Dig / Smooth**: shape the terrain (brush size S/M/L with *Size*)
- **Rain**: a little cloud follows your finger
- **Spring**: place a spring that keeps flowing (Sponge removes it)
- **Sponge**: soak up water
- **Plant**: sow a little forest with your finger; saplings thrive on moist ground below the
  snow and wither on the dry alp or under a lake
- **Flowers** (key 0): sow a wildflower meadow with your finger. The cottagers scythe it once
  a year, so saplings don't take: it blooms in many colours wherever the ground isn't bone dry,
  soggy or up on the alp, and it keeps the forest out (sow into a wood and the trees thin away).
  A lasting river or lake washes the seed away, and a meadow fades after about two years unless
  you sow it again. Sowing makes a soft swish of seed (with sound on); it is saved with the valley.
  Butterflies like sown meadows best, and a big one earns the "valley in bloom" wish.
  In summer honeybees work a sown meadow, village children pick posies from it, and in late summer it
  seeds itself a little into the open grass around it (see Bees, A posy for home and A straw skep and honey below).
  The meadows change colour through the year: cowslips and daisies in spring, poppies and
  cornflowers in summer (a sown meadow has the most), purple knapweed and scabious in late
  summer, the last mauve heads in autumn and pale brown seed heads in a winter without snow.
  (`screenshot-flowers.png`: a sown meadow in bloom beside a little village.)
- **Cottage**: tap on land to build a little cottage. It is **happy** (heart) on dry ground
  with a lake or stream within a short walk, **sad** (thirsty drop) when it is dry and far from
  water, and **flooded** (blue waves) when water stands on it. A cottage that stays flooded
  turns into a ruin; tap the ruin with the Cottage tool to rebuild it.
  Happy cottages sow **fields** around them (a patchwork of wheat, barley, rapeseed and cabbage
  plots that ripen from green to gold, are harvested and sown again; golden stooks stand in the ripe
  grain, and a freshly brought-in wheat or barley plot gets a round haystack for a while) and tread **footpaths** to
  their neighbours and down to the water. After a while a happy cottage with room around it
  builds a new cottage next to it, so a village grows by itself along a good river (up to 24
  new cottages per valley). Sad cottages let their fields go fallow; a flood wipes them out.
- **Well**: tap a thirsty cottage to dig a well. In the lowland (or where water soaked the ground
  recently) the well finds groundwater and the cottage is happy even far from any river: it sows
  fields and its village grows, each new cottage digging its own well. Up on the high rock there
  is no groundwater. Tapped on a spring (away from cottages), the Well tool builds a spring house
  that keeps the spring going in a drought (see the long river below).
  Now and then a happy well hauls water: the crank turns, the bucket goes down the shaft and comes
  back up full and dripping. A dry well's bucket hangs still.
- **Mill wheels** come by themselves: a cottage right beside a fast river that keeps running
  builds a water wheel in it. The wheel turns with the current, stops when the river dries up,
  and a turning mill makes its fields ripen faster. (Shower runoff doesn't count: the miller
  waits for a real river.) While the wheel grinds, flour sacks pile up by the miller's door,
  one about every 15 seconds, up to three. When the pile is full the miller loads it onto a
  little handcart and pulls it along a dry road to the nearest cottage, unloads with a puff of
  flour and walks back with the empty cart. The cottage bakes: a golden loaf shows on its badge
  and its chimney puffs warm, thick smoke for a while. At night the miller hangs a little lantern
  on the front of the cart, and it glows like the lanterns at the wells and mills.
  (`screenshot-mill.png`: a village by the upper river with three turning mill wheels.)
- **Speed** cycles 1x, 2x, 4x and **8x Time-lapse** (hourglass): erosion and growth run four
  times faster, so you can watch a river carve its gorge and the forest follow the new banks.
  (`river-carving.gif`: a fresh valley with one spring on the high ground, from midsummer into autumn: the river cuts its bed, the forest closes in along the banks and turns red and gold; made with `node tools/carve-gif.js`.)
- **Shower** rains on the whole valley, **Map** switches to a top view, **New** makes a new
  named world, **Reset** restarts the same one, the speaker turns the sound on or off. Keys 1–9 pick tools, Space pauses.
- **Close-up** (the magnifier button beside EN | DE, or key M) shows a round 4x lens under the mouse or just above your finger (scroll zooms 2–8x, the tools wait until you close it), so tiny things like the window cat can be seen (`screenshot-loupe.png`: the lens at 6x over the star singers at a door).
- **Zoom** (the [+] [1×] [−] buttons after Close-up, or the mouse wheel at the cursor) shows the whole view at 2x or 3x: drag with the right mouse button, the arrow keys or two fingers to look around, pinch to zoom on a phone; the view never gets lost off the valley and taps still hit the right spot (`screenshot-zoom.png`: 2x over the spring blossom by the lake).
- **A bigger valley** (2026-12-02): the valley is 1.4x wider and longer than before, with a winding side valley and its own little tarn (desktop 224² cells, phone 192²); springs, forest, meadows and villages spread into the new space. Old saves and links open a fresh valley instead. (`screenshot-bigvalley.png`: the whole bigger valley in mid spring, the side valley with its tarn and three cottages up top right, the mill village by the river)
- **Smoother on phones** (2026-12-02): the ground colour (terrain, plants, fields, snow, sun shading) is cached and refreshed a third of the rows per frame, while everything that moves (cloud shadows, rain, gusts, water, ice) is still drawn every frame; the colour pass costs about half as much (phone 6.1 -> 2.9 ms, desktop 8.2 -> 4.2 ms), desktop 28 -> 33 fps headless. A long frame now only pauses the star singers instead of ending their round.
- **Toolbar labels that fit** (2026-12-02): on an upright phone the names under the tool buttons no longer run into each other ("GrabenGlätten"); a label that is too wide for its button gets a slightly smaller font. Checked by `node tools/label-fit-check.js`.
- **Hints you can read** (2026-12-02): the little hint under the title now sits below the EN|DE, Close-up and zoom buttons (a long hint used to run under the zoom buttons on desktop and tablets), and long hints wrap to a second line in English too instead of ending in "…" on an upright phone. Checked by `node tools/hint-check.js`.

## Day, night and weather
The valley has its own clock (in the title pill, e.g. "☀️ 14:20"). One day lasts about 100 s at
1x and runs faster with the game speed. The sun rises on the left, stands high at noon and sets on
the right, and the light on the hills follows it. Evenings glow gold and the windows of happy
cottages light up; the night is short (about a tenth of the day) and only moonlit blue, with stars
and a moon, so you can keep building. Now and then a **gentle rain** drifts across the valley on
the wind by itself: a grey cloud with rain under it, darker ground in its shadow, more rain on the
mountains than in the lowland, and the rivers swell for a while (in a test about 1.5x the flow).
It is far gentler than the Shower button, and the weather is planned from the seed, so the same
valley gets the same rain.
(`screenshot-dusk.png`: evening with lit windows; `screenshot-rain.png`: a rain cloud over the valley.)

**Seasons**: a year lasts four valley days (one per season, about 7 minutes at 1x) and starts in
spring; the season shows as an emoji in the title pill (🌸 🌻 🍂 ❄️). In early spring the leafy trees
blossom white and pink while their first leaves come (on the map too), for about a third of the spring, and a few petals drift off them on the wind (further in a storm). After rain in early spring a few puddles stand along the paths and river banks; on cold nights they get a thin pale ice skin that the morning sun thaws. On cool spring and autumn mornings soft mist hangs low over the river and lakes at dawn and lifts off as the sun climbs. On a spring day, while those puddles are open, a few children trot out from the nearest cottages and hop in them, droplets flying up at every landing (with a soft splash when the sound is on). In late spring and early summer a mother duck paddles slowly along the river and lake banks by day with a line of yellow ducklings behind her, turning round where the water runs shallow (they shelter in heavy rain and peep softly now and then when the sound is on). On warm summer evenings a little flock of swallows swoops low over the meadows and the river, banking in fast curves and now and then dipping to the water with a tiny ring ripple; when a storm is building they fly lower and busier, even by day, and they leave once the rain comes (a faint twitter now and then with the sound on). In autumn the leafy trees
turn orange, red and gold, then lose their leaves. From late autumn snow falls on the peaks and the
snow line creeps down the mountains through the winter until only the low valley floor stays green.
The snow is real: it is water stored on the ground, and in spring, as the snow line climbs back up,
it melts into the streams, so the rivers swell (keep your cottages off the low banks!). Summer is
drier, with rains about half as often.
(`screenshot-autumn.png`: autumn colours along the river; `screenshot-winter.png`: a snowy valley.)

**Frozen lakes**: from early winter the still lakes freeze over (pale ice with cracks; the fast
rivers keep flowing). Ice holds the water: a frozen lake doesn't drain or evaporate, so it keeps
its level until the spring thaw, and on sunny winter days little skaters glide in loops on the ice
near the village. (`screenshot-ice.png`.)
After a real winter the ice holds a little longer, while the first meltwater piles up behind it,
and then in early spring it breaks up all at once: the held water rushes down the river as a short
spring flood ("The ice breaks up!"): the ice cracks and rumbles, and pale ice floes drift off
down the river for a while before they melt. Keep the cottages off the low banks below a big lake.

**Calendar**: a small strip under the clock shows the year and a four-season bar with a marker for
today ("Year 2 · mid spring" on a big screen, just "Y2" on a phone).
Each new year the valley has a birthday: a little toast says "Daisy Glacier 5 turns 1".
In mid-autumn, the first time the fresh snow whitens the peaks, a hint says "First snow!" (once a year).

**Fireflies and lanterns**: wells and mill wheels carry little lanterns that glow and flicker
through the night, and on spring and summer evenings fireflies blink over the meadows.
(`screenshot-fireflies.png`.)

**Fields under snow**: when snow lies on the fields they rest: nothing ripens or is harvested, the crop
fades to bare brown rows that peek through thin snow, and they are sown again after the thaw.

**Fox tracks**: on winter mornings, when snow lies in the valley, a dotted line of little paw prints
crosses the snowy meadow from the edge of the forest (two tracks on a big screen, one on a phone). They are
crisp after dawn, go soft and fade through the day (gone by late afternoon) and fill in when new snow falls,
so the next morning brings fresh ones. Now and then at dusk the red fox itself trots along the forest edge,
a small orange fox with a white-tipped bushy tail; it stops to sniff the snow and leaves its own prints as it
goes. None in falling snow or storms, or in the map view. (`screenshot-fox.png`: fox tracks on a winter morning.)

**Roe deer at the water**: on calm summer evenings and early mornings (spring to autumn, on about three days in
five) a roe doe steps out of the forest edge and walks down to the nearest place to drink, a dry bank right
beside open, unfrozen water. She stops now and then to look about with her big ears up, lowers her head to
drink (little rings spread on the water at her muzzle; she lifts her head between sips) and then walks back
into the trees. If a summer rill dries up while she is on her way, she heads for deeper water nearby or turns
home rather than drink at dry ground. In early summer a white-spotted fawn trots a little behind her and drinks at her side. A shower
sends them bounding back at once. None in winter (that is the fox's time), at midday or at night, in the
always-day mode or in the map view. (`screenshot-deer.png`: a doe drinking at the river, her fawn beside her.)
With the sound on she is quietly audible too: a soft rustle of leaves and two or three light steps on the
leaf litter (now and then a tiny twig snap) as she steps out of the trees, and a few gentle laps of water when
she starts to drink. Nothing plays with the sound off. And once a spring house is old enough to have its stone
trough, the doe sometimes (about one visit in three) comes to drink there instead: she stands beside the
trough, her muzzle at the water, and little rings spread in the trough; her lapping sounds a touch brighter
on the stone. (`screenshot-deer-trough.png`: a doe drinking at a
spring-house trough.)
When a shower sends her bounding back into the trees she gives two or three short, hoarse alarm barks, the
dog-like 'böh' of a startled roe deer, each a little fainter as she goes.

**A hedgehog in the gardens**: on some summer nights (late spring to early autumn, about three nights in five,
from about ten in the evening until half past three) a little hedgehog trundles out of a cottage garden. It
wanders from garden to garden around the village, keeping to the dry grass close to the houses, and stops now
and then to snuffle with its nose down before it trots on; after a few gardens it slips away under a hedge,
and a while later another one may come by. When rain starts it curls up into a spiny ball and only uncurls
once the rain has passed (if it keeps raining, it slips away). With the sound on you hear one soft snuffle,
a few quick little sniffs and a tiny huff, the first time it snuffles in view. None in winter, by day, in a
valley without cottages, in the always-day mode or in the map view. (`screenshot-hedgehog.png`: a hedgehog
snuffling by the cottages on a summer night.)

**A barn owl over the meadows**: on some calm, dry evenings from spring to autumn (about one evening in two,
from eight until half past ten) a pale barn owl glides in low over the open meadows and quarters them: long,
slow legs back and forth across a patch of open grass, each one a step further along, only a little above
the grass. Now and then it hangs in the air with quick wingbeats, and at least once a visit it drops into
the grass after a vole, sits a moment and rises again; after a few legs it drifts off. Rain or a storm sends
it home. With the sound on you hear one soft screech, a long, hoarse, breathy shriek, the first time it is
seen in view. None in winter, by day, in the always-day mode or in the map view. (`screenshot-barn-owl.png`:
a barn owl hovering over the meadow at dusk.)

**Frogs at the ponds**: on spring evenings and into early summer (from half past seven until eleven) frogs
sit at a few still, shallow water edges, at the lakes, ponds and the millpond but not on the running river:
tiny dark-green frogs on the bank, and every croak sends a small ripple ring out over the water. With the
sound on you hear a soft chorus of short, rough croaks, each from the frog that calls, fuller the more frogs
are in view. Light rain makes them call a little more, a storm silences them, and ice keeps them away. At most
five at a time (three on a phone). None in autumn or winter, by day, in the always-day mode or in the map
view. (`screenshot-frogs.png`: frogs at a pond edge on a spring evening, with ripple rings.)

**A woodpecker drums in the spring woods**: in spring, by day (half past seven until half past five), a great
spotted woodpecker clings to the trunk of a tree in a wooded patch in view, black and white with a red nape and
red under the tail. It likes the trees at a wood's sunny front edge best, where the trunk shows; you see a strip
of bark under it, and between rolls it hops up the trunk. Every few seconds it drums a short roll on the bark: its head jabs at the wood and a few pale
chips flick off and fall. After half a minute or so it flies on to another trunk. With the sound on each roll is
a soft, quick wooden "trrrrr", panned to the bird. Rain or a storm sends it off, and none comes while it rains.
None in summer, autumn or winter, at night or in the map view. (`screenshot-woodpecker.png`: a woodpecker
drumming on a trunk at the edge of a blossoming wood, wood chips flying.)

**A red squirrel buries hazelnuts in autumn**: on dry autumn days a red squirrel now and then runs head-first down a
trunk at a wood's edge, bounds out a few hops with a hazelnut in its mouth, digs a little hole (earth flicking out
behind it), pats the nut in, sits up with its tail curled over its back, then bounds back and runs up into the crown;
a dark fleck of earth marks the spot for a while. Rain sends it straight back up its tree. None in spring, summer or
winter, at night or in the map view. (`screenshot-squirrel.png`: the squirrel digging at the edge of a wood,
`tools/squirrel-check.js`, desktop + phone.)
And when a grown-up shakes a kite out of a tree, now and then (a seeded chance, a bit under half the time) a startled red
squirrel bursts out of the crown on the far side, scrambles head first down the back of the trunk or leaps across to a
neighbouring crown, sits up and scolds with its tail flicking (a quick chatter with the sound on), then vanishes into the
wood. (`screenshot-squirrelshake.png`, `tools/squirrelshake-check.js`, desktop + phone.)
The child, kite safely caught, cheers for a moment, then tucks the kite under one arm, points across the tree at the
squirrel (which has been sitting up there all along) and laughs, shoulders shaking and little laugh marks round its head
(a soft "hee-hee-hee" with the sound on). The squirrel takes offence and scolds back even harder until the child turns
home. (`screenshot-ktrlaugh.png`, `tools/ktrlaugh-check.js`, desktop + phone.)
Sometimes the squirrel has had enough: half a second into its scolding it flings a hazelnut shell at the laughing
child. The little brown half-shell spins across in an arc, falls short a little over halfway, bounces once with a dry
wooden "tock" (sound on) and stays lying in the grass. (`screenshot-ktrshell.png`, `tools/ktrshell-check.js`, desktop + phone.)
Then the child does not leave it lying there: before turning home it walks the few steps over to the shell (kite
still under its arm), crouches, picks it up and holds it up high to show the grown-up, who smiles and gives a small nod
or a shake of the head. Into the pocket it goes, and the two walk home as before. Without a shell nothing changes.
(`screenshot-ktrpick.png`, `tools/ktrpick-check.js`, desktop + phone.)

**Falling leaves**: in autumn, while the leafy trees are orange, red and gold, their leaves let go and tumble
down, swinging to and fro as a real leaf falls and drifting the way the wind blows (the same wind as the spring
petals, harder under rain and in a storm). They come to rest on the ground under and beside the tree, lie there a
moment and fade. Only a few fall at the start of autumn and the most in its last weeks; once the crowns are bare
twigs it stops. Now and then a gust sweeps the valley: for a couple of seconds the wind blows much harder and a
flurry of leaves flies off at once, and with the sound on you hear a soft whoosh of wind and a dry rustle of leaves.
None in spring, summer or winter, or in the map view. (`screenshot-leaves.png`: leaves tumbling off the autumn
crowns by a river in a gust.)

**Leaf litter**: the fallen leaves gather. Through late autumn a faint orange-brown layer of leaves spreads on the
ground under and just in front of the leafy woods (a few tints, rusty to tawny, so it reads as scattered leaves, not
paint); it is the most once the trees are bare, stays through winter wherever no snow lies, and the first snow covers
it. By spring it has rotted away. 3D view only. Leaves that land on a river or pond just in front of their tree no
longer lie still: they touch down with a faint ring and float off on the current for a few seconds (on still water
they only creep with the wind). `screenshot-litter.png` shows the litter round a bare wood by the river.

**Leaf pile**: on a dry autumn afternoon (about 12:00 to 17:30), once the fallen leaves have gathered, a cottage with
leaf litter close by (open ground at the edge of the woods) gets a little raked pile of orange-brown leaves, and two
children in woolly hats come out to it. They take turns: a short run-up, a jump, and they sink into the leaves up to
the shoulders while the pile squashes flat and the leaves burst up and flutter down round them; then they climb out
and the pile fluffs back up for the next one. At most two piles (one on a phone) and four children (two on a phone).
Nobody comes out in the morning, in the evening, in rain, when snow lies or outside autumn, and there are no piles in
the map view. With the sound on every landing crunches (a soft thump and a dry rustle of leaves).
`screenshot-leafpile.png` shows two children at their pile by a cottage at the woods' edge.

**Sledging**: on a snowy winter day (about 10:00 to 16:30) a cottage with a gentle snowy slope close above it (a
straight, open run of a few cells going steadily downhill, not too steep, with snow lying on it) sends two children
out with small wooden sleds. They walk up to the top, sled down one after the other (sitting on the sled, picking up
speed down the run), leaving a faint runner track in the snow, then pull their sleds back up beside the track and go
again. From about 16:30, as dusk comes, they walk home with their sleds. At most two slopes (one on a phone) and four
children (two on a phone). None on a snowless winter day, in the morning, at night, in a storm, outside winter or in
the map view, and they are hidden behind ridges like the other figures. With the sound on every ride gives a soft
snowy whoosh. `screenshot-sledge.png` shows a child sledding down beside its track while a friend waits at the top.

**Snowmen**: on a snowy winter morning (about 10:00 to 15:00, no storm or heavy snowfall) the children of a cottage
walk out to an open snowy spot a few steps from it, clear of the house (not on a sled run) and build a snowman over about two game hours:
they roll the base, the body and the head one after the other, then add a carrot nose and two stick arms, and walk home. A finished snowman wears a small red scarf
(one end hanging down) while its snow holds; each finished snowman you see counts once for the ☃️ 'A snowman' wish.
The snowman stays standing, day and night, as long as snow lies under it. When the snow thaws it shrinks and leans, the
carrot drops first, then the arms, and once the snow is gone a carrot and two sticks lie on the ground for a day. At most
two snowmen (one on a phone). Hidden behind ridges like the other figures, none in the map view. The sledging children
now also look a little further for a slope (a 0.03 N wider search, measured to find a run on 91% instead of 89% of
snowy days). `screenshot-snowman.png` shows children building a snowman beside a finished one.

**Snowball fights**: on a snowy winter afternoon (about 13:00 to 16:00, after the snowman mornings, no storm or heavy
snowfall) children of a cottage walk out to a patch of open snow a few steps from it (clear of the houses, the sled runs
and the snowmen) and have a snowball fight, two sides facing each other: a child crouches to scoop up snow, winds up and
throws; the little white ball flies in an arc and lands with a tiny puff, the one aimed at ducks or runs a few steps
aside, and now and then someone is hit (a small white burst on the coat and a little stagger). From 16:00 they walk home.
Two to four children (two groups of two, or one group of four; two on a phone), hidden behind ridges like the other
figures, none in the map view. With the sound on a landing snowball gives a very soft 'pff'. Children who are still
building a snowman don't join in. `screenshot-snowball.png` shows a snowball in the air between two sides.

**Trampled snow**: where the children had their snowball fight (most where they stood) and round a snowman they built,
the snow looks trodden for a while: a touch darker and blue-grey, speckled with small dents and bright lips. It fades
over about a day, fills in when fresh snow falls and is gone when the snow thaws. It is only a look (the snow itself is
not changed), hidden behind ridges like everything else and not drawn in the map view; it costs about 0.03 ms a frame.
`screenshot-trample.png` shows the trampled patch below a cottage and a snowman the next day at noon;
`tools/trample-check.js` checks it on a desktop and a phone.

**Footprints in the snow**: children walking through snow leave a soft trail of small prints, left and right in turn
(about one every half step): out from the cottage to a snowball patch and home again, out to build a snowman and home,
and up beside a sled run (none while riding down). They have the same look as the trampled snow (a small blue-grey dent,
up close with a longer heel and a bright lip), fade over about a day, fill in when fresh snow falls and are gone in a
thaw or under water. Only a look, hidden behind ridges, none in the map view; at most 120 prints (48 on a phone), and
they cost about 0.02 ms a frame. `screenshot-footprints.png` shows children walking home from a snowball fight with
their trail in the snow; `tools/footprint-check.js` checks it on a desktop and a phone.

**Snowballs at the foot of the run**: now and then (every 20 to 40 seconds per run) a sledging child who has just come
down waits at the foot of the run for the other one, and when the friend arrives the two toss a snowball or two at
each other (the first one is patted together while waiting): the ball flies in a small arc and lands with a tiny puff
as the target ducks, or about one in three bursts white on a coat with a little stagger, and the landing spot is
trodden a little like the snowball-fight patch. Then they pull their sleds back up in their usual turn, still riding
down one at a time. Only with both children at the foot, never in the map view, in a storm or without snow. With the
sound on a landing gives the same soft 'pff' as a snowball fight (at most one per half second).
`screenshot-sledball.png` shows the two sledgers by their cottage at the foot of the run during a snowball break (the
ball is tiny at this size); `tools/sledball-check.js` checks it on a desktop and a phone.

**Star singers**: on midwinter evenings (from about 17:30 to 21:00, no storm or heavy rain) now and then three village
children dressed as the three kings, in paper crowns and long robes (white, crimson and royal blue), go carol singing from
door to door. The first carries a golden paper star on a pole that glows in the dusk. They walk in single file to a
cottage door and stop in a row; the door opens and warm light spills out while they sing (little notes rise over their
heads), then the star bearer reaches up and chalks the blessing over the door, and they walk on along dry ground to the
next cottage, up to three doors a round, before walking off into the evening. The white chalk marks stay over the doors
for the rest of the winter and are gone by spring. The first round in a valley gives a hint (English and German); with
sound on, a soft little three-voice carol at every door. At most doors a grown-up steps into the lit doorway and tosses
a treat, a coin or a cookie, in a little arc into the box the third king carries (the box hops; with sound on a bright clink
for a coin, a soft tock for a cookie). In fresh snow the three leave a trail of footprints from door to door. Never by day, outside midwinter or in the map view; about 0.14 ms
a frame. `screenshot-starsingers.png` shows them singing at a lit door on a snowy evening (small at this size);
`tools/starsingers-check.js` checks it on a desktop and a phone.

**A dog at the door**: now and then (about one round in three) a little brown dog with a white chest trots out of the
lit doorway at one of the doors, stands beside the star singers and yaps at them three times (its head jerks up and little
bark marks fly from its muzzle; with sound on a high little 'wuff' each), then sits wagging its tail until the door closes
and trots back in. Only one dog a round; the first one in a valley gives a hint (English and German).
Often (about three dogs in five) it does not go in at once: it stays out while the lintel is chalked, then trots after
the singers a few steps towards the next door, until the door opens a crack and the grown-up whistles (little whistle
marks over the door; with sound on a short two-note 'pfiff'). The dog stops, turns and trots back in. The first time in
a valley gives a hint too.
Each evening you catch the star singers singing at a door counts for the 🌟 wish 'Star singers at the door' (one per evening; 1, 3 and 6 evenings for the stars).
`screenshot-doordog.png` shows it beside the three kings at a lit door on a winter evening (tiny at this size);
`tools/doordog-check.js` checks it on a desktop and a phone.

**A cat in the window**: now and then (about one door in three) while the star singers sing, a small dark cat
appears on the sill of a lit window of a house nearby (another house when there is one, never the dog's). Its head
follows the singers as they move, its tail sways and flicks now and then, and when they walk off it slips away from the
window. Only one cat a round; the first one in a valley gives a hint (English and German).
`screenshot-catwindow.png` shows it watching the three kings from the next house's yellow window (tiny at this size);
`tools/catwindow-check.js` checks it on a desktop and a phone.

**Shooting stars**: on clear winter nights (from the start of winter to the year's turn, with seasons on, no rain
or storm) a shooting star streaks across the sky every few seconds, high above the far mountains, all of them down to
the right as if from one point in the sky; mid winter is the peak of the shower, with twice as many. About one in five is
a bright fireball with a green glow and sparks dropping off it (with sound on a faint glassy shimmer). Tap or click a
shooting star while it flies and you make a wish: it bursts into a little gold star with glitter and a soft three-note
chime. The first shooting star and the first wish in a valley give a hint (English and German).
Every shooting star you catch counts for the 🌠 wish 'Wishes on shooting stars' (1, 3 and 6 caught for the stars);
a caught fireball counts double. Now and then two shooting stars fall at once from the same point in the sky (a double
meteor), and when a bright fireball goes over, someone (now and then a child) steps out of a lit cottage door onto the
doorstep, looks up and points at it for a moment before going back in. Both give a hint the first time. When another lit
cottage stands nearby, the pointer calls a tiny "Look!" (in German "Lueg!") and a neighbour steps out of that door too,
looks up where it points and goes back in just after it (a hint the first time). Now and then the neighbour calls back a tiny "Where?" ("Wo?"), and the pointer jabs its arm at the sky once more: "Up there!" ("Det obe!"; a hint the first time, `screenshot-wo.png`). `screenshot-lueg.png` is a close-up of the call. `screenshot-meteor2.png` shows a fireball over the valley with a
close-up of someone pointing up from a lit doorstep (tiny at this size).
Late on a star singer evening (shooting stars start once it is properly dark, from about 20:40) a fireball may go over
while the three kings are out: the star bearer stops, tips its head back and lifts its star up after the fireball, and
the other two look up a moment later. On the way the little procession waits until they have looked; at a door the
carol goes on, only the star bearer stops singing (a hint the first time). `screenshot-sgup.png` shows a fireball above
the valley and, in the inset, the star bearer's star raised after it (`tools/starsingers-check.js` checks it).
If the window cat is sitting in its window just then, it looks up too: its head lifts on a stretched neck, its tail gives one
startled flick, its eyes follow the fireball across the sky and stay a moment where it went out, then it settles back to
watching the singers (a hint the first time; `screenshot-catup.png`: the fireball over the valley and, in the inset, the cat
looking up from its yellow window; `tools/catwindow-check.js` checks it).
Often, once it has settled, the cat lifts a paw on the side where the fireball went out and pats the window pane twice
(little tap marks on the glass, a hint the first time), then goes back to watching the singers.
`screenshot-meteors.png` shows a fireball over the snowy valley at night;
`tools/meteors-check.js` checks it on a desktop and a phone.

**New Year's fireworks**: on the night the year turns (the midnight nearest to the turn of the year, from about 23:45 to
00:45, with seasons on), if the valley has a village, the villagers set off a small fireworks show: over about 26 seconds
a handful of rockets (14, or 8 on a phone) rise from the cottages on thin glowing trails and burst into a ball, a ring or
a drooping golden willow of coloured sparks that drift, sag and fade, ending in a little volley of three. Where water or
ice lies just below the launch spot, each burst glows softly on it. With sound on, every burst is a soft, distant pop
with a faint crackle. In a storm or heavy rain the show waits and goes up if the weather clears before the midnight hour
is over (otherwise it is skipped that year). Once a year; the first show of each year gives a hint (English and German:
'Es guets Neus!'). Never by day, in the map view or without cottages; about 0.2 ms a frame. Just before the first rocket a few villagers
step out of their warmly lit doors and stand in front of their cottages, heads tilted up to the sky (one points), lit in
the colour of each burst, and go back in after the closing volley; every burst also throws a faint coloured flash onto
the snow and the cottage walls below it. A few moments before the show one impatient villager sends up a lone early
rocket (a smaller pop, then a pause). Every burst leaves a few soft puffs of smoke that glow in its colour at first,
light up when later bursts go off nearby, and drift slowly downwind and upward, so after the show a thin haze floats away
over the village and fades within about 16 seconds. A 🎆 wish, 'New Year's fireworks', counts the shows you have seen
(German: 'Ein Silvesterfeuerwerk'). A child stands among the watchers waving a crackling sparkler, and the grown-ups
clap briefly after each big burst and once more when the last one has gone off. `screenshot-fireworks.png`
shows the closing volley over a snowy village with its watchers and the first smoke; `tools/fireworks-check.js` checks it on a desktop and a phone.
When the show is over, a faint powder haze lies low over the roofs, drifts off on the wind and is gone after about a minute.
`screenshot-sparkler.png` is a close-up of the watchers mid-show: the child with the sparkler beside a grown-up in front of the lit cottages
(`tools/fireworks-closeup.js` renders such close-ups of the watchers, the applause, the way back in and the haze).
On the way back in, two grown-ups from the same cottage clink glasses at their door ('Prost!': a quiet double tink and a
little white glint in the warm doorway), and the child drops the burnt-out sparkler wire in the snow, where it hisses,
glows orange, cools to red and then to a dark stub, and is gone after half a minute. `screenshot-prost.png` shows the
glints at three doors and the glowing wire in the snow.
On most shows a small child in a red bobble hat rides on a grown-up's shoulders (at another cottage than the sparkler
child when there is one); that grown-up neither points nor claps, and the rider bounces and throws both arms up at each applause.

**Footbridges**: where a cottage's footpath to one of its two nearest neighbours fords a narrow stream (up to about
60 m of water) and the path is well trodden on both banks, the villagers lay a little wooden footbridge across: the
planks go down one by one from the near bank over about 8 seconds, then it stands with posts and two hand rails, a faint
shadow on the water and a white deck under snow. The first finished bridge in a valley gives a hint, and with the sound on
a few light hammer knocks. If the crossing is no longer used (the cottages are gone or a flood moved the path) the bridge
stays a little while, then fades out. It counts for the 🌉 wish, shows as a short plank line in the map view, is hidden
behind ridges and costs about 0.03-0.07 ms a frame (the crossings are looked up every 2 seconds, read-only: bridges do not
change the water or the paths). To get one, build cottages close together on both banks of a stream.
`screenshot-bridge.png` shows a finished footbridge between two cottages; `tools/bridge-check.js` checks it on a desktop
and a phone.

**Poohsticks**: on dry, mild days (spring to autumn, no rain or storm, 10:00-17:30) every 25-45 seconds or so two
village children may run out onto a standing footbridge, lean over the rail and each drop a little stick into the
stream with a small ripple ring. The sticks drift off downstream with the water, bobbing, while the children hop and
cheer, then the two run off to the far bank; a stick that reaches dry ground or still water stays put and fades. The
first game in a valley gives a hint. Never over ice, in winter or in the map view; hidden behind ridges. With sound on,
each stick lands in the water with a small woody 'plip' (fx bus, so mute and volume apply). About 0.02-0.03 ms a frame. `screenshot-poohsticks.png` shows a game; `tools/poohsticks-check.js` checks it (and the
wish line's singular "1 footbridge" in English and German) on a desktop and a phone.

**Stone skipping**: on calm, dry days from late spring to early autumn (no rain or storm, little wind, 10:00-19:00)
every 20-40 seconds or so a village child walks down to the shore of a still lake or pond near a cottage (a dry, open
bank from which a straight line of at least 7 still, open water cells runs, preferring lines across the screen),
crouches, swings and sends a flat stone skimming across: 3 to 7 skips, each hop shorter and quicker than the one
before, a little ring spreading at every touch and a bigger 'plunk' ring with a tiny splash where it sinks. From the
fifth skip on the child hops and cheers with both arms up, then walks off. The first throw in a valley gives a hint.
Never over ice, at night, in winter, in a strong wind or in the map view; hidden behind ridges. With sound on a tiny
bright 'tik' at every skip (a little higher each time) and a soft plunk at the end (fx bus). About 0.01-0.03 ms a
frame, spot search under 1 ms every 3 s. `screenshot-skipping.png` shows a 7-skip throw; `tools/skip-check.js`
checks it on a desktop and a phone. The 🪨 'Skipping stones' wish counts the best throw seen: 4 skips for the first star, 5 for the
second, a full 7 for the third. It is a best, not a count, so resetting the wishes clears it (a later 5-skip throw
gives 2 stars again).

**Stone-skipping duel**: almost every other outing (if there is dry open ground just behind the thrower) two village
children come down to the lake together instead of one. The second waits a step behind; the first throws, and once its
stone sinks its number of skips pops up over its head. Then they swap places, passing side by side, and the second
throws the same line. When both stones are in, the better thrower cheers with both arms up under a gold number and the
other claps (a tie: both cheer), then they walk off together. Both throws count for the 🪨 wish. The first duel in a
valley gives its own hint (English and German). With sound on a tik for every skip and a plunk for each stone.
`screenshot-skipduel.png` shows a 4-to-7 duel; `tools/skipduel-check.js` checks it on a desktop and a phone.

**Autumn kites**: on dry afternoons in the windy second half of autumn (11:00-17:00, no rain or storm; never in summer,
winter, at night or in the map view) every 25-50 seconds or so a village child walks out from a cottage onto open, dry
high ground nearby (the highest bare spot within about 8 cells, away from water, trees, fields and houses, and visible
in the tilt view) with a diamond kite in two colours. It stands a moment, runs a few steps into the wind while the kite
climbs off the grass, then the kite rides high downwind on a sagging string, bobbing and swaying, its ribbon tail with
three little bows rippling. An autumn leaf gust lifts it higher, and once or twice a flight it loops the loop. After
half a minute or so the child reels it in, winding with both hands, and walks home. One kite at a time; the first kite
in a valley gives a hint (English and German). About 0.05-0.07 ms a frame, spot search about 1 ms every 4 s.
`screenshot-kite.png` shows a kite flying high above its child; `tools/kite-check.js` checks it on a desktop and a phone.

**Kite launch helper**: on about half the kite outings (if the ground just downwind of the spot is open) a second
village child comes along carrying the kite under its arm. It walks out about two cells downwind and holds the kite up
high over its head while the flyer pays out a taut string and waits a moment; as the flyer starts to run into the wind
it lets go with a little hop, arms flung up, and the kite climbs straight out of its hands. Then it trots back to stand
beside the flyer and watch, jumps and cheers whenever the kite loops the loop, and walks home with the flyer at the end.
The first pair in a valley gives its own hint (English and German). Same cost as a lone kite (about 0.05 ms a frame).
`screenshot-kitepair.png` shows the kite held up just before the launch; `tools/kitepair-check.js` checks it on a desktop
and a phone.

**Stones from the footbridge**: on the same calm, dry days as the lake stone skipping (late spring to early autumn,
daytime, no rain, little wind), every 30-55 seconds or so a village child runs out to the middle of a standing
footbridge (never one with a Poohsticks game on it), swings and flicks a flat stone off the deck. It drops onto the
stream and skips on downstream with the current along the flow line under the bridge: 2-4 skips, each hop shorter and
quicker than the one before, every ring drifting off downstream with the water, and a bigger ring with a little splash
where it sinks. At three or more skips the child cheers with both arms up, then runs off to the far bank. Each throw
counts for the 🪨 wish like the lake throws. The first one in a valley gives a hint (English and German). With sound on
a tik for every skip and a plunk. Never over ice or in the map view; about 0.01-0.02 ms a frame.
`screenshot-bridgeskip.png` shows the rings drifting downstream under the child; `tools/bridgeskip-check.js` checks it
on a desktop and a phone.

**A kite caught in a tree**: on kite days (dry autumn afternoons) now and then, never while a kite is flying, a village
child's kite is stuck high in the crown of a leafy autumn tree near the cottages, its ribbon tail and a loose end of
string dangling. The child stands under the tree hopping and reaching up for it. A grown-up (taller, with a cap) walks
over from home, looks up shading its eyes, grips the trunk and shakes it: the crown jiggles, a shower of autumn leaves
drifts down and the kite comes loose, tumbling and swinging down into the child's raised hands. The child holds it up
and cheers, and the two walk home together, the kite under the child's arm. No new kite starts while this goes on. The
first one in a valley gives a hint (English and German); with sound on, one leafy rustle when the tree is shaken. Never
in rain, at night, in winter or in the map view; about 0.04 ms a frame.
`screenshot-kite-tree.png` shows the grown-up shaking the tree with the leaves coming down; `tools/kite-tree-check.js`
checks it on a desktop and a phone.

**Mallards at the footbridge**: by day (7:00-18:30), all year while the stream is open (no ice, storm or heavy rain),
a pair of mallards potters about the stream around a standing footbridge (up to 2 pairs at different bridges, 1 on a
phone): a drake with a glossy green head, white collar, chestnut breast and pale grey body, and a mottled brown hen a
little behind him. They paddle up and down a short reach of open water across the bridge line with a faint V of wake,
and now and then stop to dabble, tail up and head under, with a little ring. More often than not the next spot lies on
the other side of the bridge, so they paddle under the deck (the planks are drawn over them). When children come out
for Poohsticks on their bridge the pair hurries off to the far end of the reach with a quack. The first pair in a
valley gives a hint. Tilt view only, hidden behind ridges. With sound on, now and then the hen's soft
'quack-quack-quack' (fx bus). About 0.02-0.04 ms a frame. `screenshot-mallards.png` shows a pair by a footbridge;
`tools/mallard-check.js` checks it on a desktop and a phone.
Bread crumbs: on about 3 in 5 Poohsticks games on their bridge, once the sticks have gone one child leans over the
rail and tosses three handfuls of crumbs onto the water on the ducks' side; the pair forget their fright, paddle
eagerly back (the hen quacks) and peck the crumbs up one by one, head bobbing (`screenshot-crumbs.png`,
`tools/crumbs-check.js`, desktop + phone).
A moorhen steals a crumb: on about every second toss, once a couple of crumbs float on the water, a cheeky
moorhen (slate-black, white flank streak and under-tail, red shield) darts out of the bank at the end of the reach,
paddles fast with its head pumping, snatches a crumb from under the mallards' bills and hurries back with it, while
the drake quacks indignantly; with sound on it gives a sharp 'kr-rruk'. If the ducks are quicker it leaves
empty-billed (`screenshot-moorhen.png`, `tools/moorhen-check.js`, desktop + phone).
The drake chases the moorhen: on about every second steal the drake is having none of it. It flaps up indignantly,
then rushes after the thief a few strokes with its wings half raised and beating and a quick splash of spray, but
never quite catches it (the moorhen is faster). It soon gives up, folds its wings and paddles back to the hen, who
waited where she was, and the pair go on with any crumbs left. With sound on a small slosh, silent when muted
(`screenshot-mhchase.png`, `tools/mhchase-check.js`, desktop + phone).
A gull steals a crumb in winter: there are no Poohsticks in winter, but now and then two children come out onto
the footbridge just to feed the mallards. On about every second toss a greedy black-headed gull in winter plumage
(white with a dark ear spot, pale grey wings with black tips, red bill and legs) glides in from high up, swoops low
over the water, snatches a crumb with its legs dangling while the ducks flinch, and flaps off with it in its bill;
with sound on a short harsh 'kee-ar'. The moorhen keeps to the reeds in winter
([`screenshot-gull.png`](screenshot-gull.png), `tools/gull-check.js`, desktop + phone).

**Hoar frost**: after a clear, cold winter night the trees wake up white-rimed: the pine and leafy crowns
(and the bare winter twigs) go frosty white with a bright rim on their edges and the open grass turns pale.
When the sun is up, little sparkles wander over the frosted crowns, and the frost fades as the day warms
(gone by late morning). None after a cloudy or snowy night, in rain, snowfall or storms, or in the map view.
(`screenshot-frost.png`: a white-rimed winter morning.)

**Bullfinches**: on winter days, when the leafy trees are bare, a little flock of round bullfinches (rose-red
breasts, black caps, grey backs, and a soft grey-buff hen or two) hops about in the bare crowns and flits from
tree to tree. Every cottage puts out a little bird feeder with a snow-capped roof (two on a big screen, one on a
phone), and the birds come down to peck at the seeds. When the fox or a skater comes near they all fly up at once
to a tree further away and keep off the feeder for a while. They go to roost before dusk and stay away at night,
in heavy snowfall and storms, and in the map view. With the sound on they call softly now and then (a low
whistled *pew*) and fly up with a whirr of wings. (`screenshot-bullfinch.png`: bullfinches at the feeder.)

**Wild geese**: in autumn, skeins of wild geese fly south high over the valley, a V of birds (now and then a
long wavy line) with slow, slightly out-of-step wing beats; in early spring they come back the other way. Only by
day, not in heavy rain, storms or the map view. With the sound on you hear a faint, far-off honking.

**Starling murmuration**: on most autumn evenings, around sunset, a huge flock of starlings swirls in the sky above
the valley as one dark, shape-shifting cloud: it stretches into a streaming ribbon, folds over, bunches into a dark
knot and thins out again, then at nightfall pours down in a stream into the trees and is gone by full dark. Not in
rain, storms or the map view. With the sound on you hear the soft rush of their wings as the flock turns.
(`screenshot-murmuration.png`: the murmuration at autumn dusk.)

**Mill race**: a cottage a few steps back from a fast river (too far for a wheel of its own) doesn't give up.
After it has watched the river run for a while (not in the rain), the miller digs a mill race: a short channel
from a little wooden sluice upstream, past the cottage door and back down into the river further on. Small white
stakes with red tips mark the line, and you can watch the miller at the head of the cut, spade going up and
down and clods flying (with the sound on, a soft spade 'chuk'). The channel is real: the river runs through it,
a wheel goes into it right by the door and turns, the cottage is happy with water at its doorstep, and the
miller keeps the race clear when the banks slump. It never cuts through a house, and in the map view you see
the sluice and the stakes too.
(`screenshot-millrace.png`: the miller digging the race beside the river, stakes ahead.)

**Millpond**: once a mill race wheel turns, the miller puts a little weir board across the race just above the
wheel and digs out a small pond behind it. Water spills over the board in a white curtain, and in a dry spell
the pond keeps the wheel turning long after a plain race has stopped. When the flow gets very low the miller
lowers the board, or pulls it right out so the race runs freely again, and puts it back when plenty of water comes.
The map view marks the board with a little plank and a white spill line.
(`screenshot-millpond.png`: a race mill with its weir board and the little pond behind it.)

**Butterflies**: on sunny days from spring to early autumn, butterflies flutter over the flower meadows. They
bob along in a jittery little flight, settle on a flower for a few seconds with their wings slowly opening and
closing, and then flutter on to the next one. There are cabbage whites with black wing tips, lemon-yellow
brimstones, sky-blue common blues and orange tortoiseshells. They stay away in rain, storms and strong wind, at
night and in late autumn and winter, and where there are no flowers. The more meadow in bloom, the more butterflies,
and they favour a sown wildflower meadow: each sown flower counts three times when a butterfly picks where to go next.
(`screenshot-butterflies.png`: butterflies over a summer meadow.)

**Bees**: on sunny days from late spring to late summer (about 9:00 to 17:30), honeybees work your sown
wildflower meadows. Only the sown ones: the wild flowers are left to the butterflies. Little amber bees with a dark
band zip in short quick hops from flower to flower, sip at each for a moment and hop on. With sound on you hear a
soft low hum now and then, and the first time a hint tells you they have come. They stay home in rain, storms and
strong wind, early and late in the day, at night, in early spring, autumn and winter. When the seed heads ripen in
late summer, a well-kept meadow seeds itself a little: a ring of young meadow cells appears in the open grass up to
two cells around it (never into water, woods, fields, paths or gardens) and blooms there the next summer. The
seedlings fade like any sown meadow, so a meadow still needs sowing again now and then.
(`screenshot-bees.png`: bees over a sown meadow in summer.)

**A posy for home**: on fine summer days (about 10:00 to 17:00), now and then a village child steps out of a cottage
door near one of your sown wildflower meadows, walks over and stoops three times to pick flowers: poppies,
cornflowers, daisies, buttercups and clover, two at a time, and the same meadow always gives the same posy. The child
sniffs it, carries it home held out in front and holds it up at the door before going in. With sound on each pick
makes a tiny soft tick; the first time a hint tells you. Nobody goes picking in rain, strong wind, early or late in
the day, outside summer or without a sown meadow in bloom near a door; if the weather turns, the child walks home with
what it has. It only picks for show: the meadow stays as it is.
(`screenshot-posy.png`, zoomed in: a child sniffing its posy at the edge of a sown meadow, bees about, the straw skep beside the cottage.)

**The posy in a vase**: once the child is home, the posy goes into a little blue jug on that cottage's window sill and
stands there for about three in-game days: a fan of blooms in the posy's own colours (a daisy keeps its yellow eye).
Towards the end the stems droop, the blooms sag outward and fade towards straw brown, and then the vase is gone. Each
cottage has one vase at most: a fresh posy for the same house replaces the old one. If the house has honey jars on its
sill, the sill gets a little longer and the vase stands at its right end. Like the jars it hides behind a hill, and the
first vase gives a hint (once per valley). The vase is kept in the autosave and in a saved file.
(`screenshot-vase.png`, zoomed in: the posy in its vase in the cottage window, the straw skep beside the house.)

**A midsummer flower crown**: in the midsummer days (the heart of early summer, about a third of the way into the year),
a posy outing turns into a crown. After its three picks the child kneels in the meadow and weaves the six blooms into a
little green ring that closes bloom by bloom in its hands, lifts it onto its head (with the sound on, a soft two-note
chime), walks home wearing it and gives a little hop and turn at the door. Then the crown hangs on the cottage door as a
wreath with two red ribbon ends for about three in-game days, wilting like a vase at the end (it takes the place of that
cottage's vase). Rain before the weaving sends the child home with an ordinary posy. A hint the first time for each; the
wreath is kept in the autosave and in a saved file. (`screenshot-crown.png`, zoomed in: a child wearing its crown by the
meadow, and the wreath on the door.)

**A midsummer fire**: on the evening of the midsummer day (the middle of the flower-crown days, so the morning's crowns
are worn at the fire), between about twenty past eight and half past eleven, the village lights a small fire once a year
on dry, flat, open ground in front of the cottages. Crossed logs catch, the flames flicker in three layers, a warm glow
spreads over the ground and the walls nearby, and sparks rise and drift away with the wind. The village children (six,
four on a phone, up to three from each cottage) come out of their doors, join hands and dance round the fire in a ring,
the back half of the ring behind the flames, every other child wearing a flower crown. The ring slows, turns the other
way and back again; after about half a minute the children go home and the fire burns down to embers that glow and fade.
With the sound on, the fire crackles softly and the children sing a little ring-dance tune as the dance starts and at
every turn. If it rains in the evening, the fire waits for the rain to stop; rain or a storm during the dance sends the
children home early. Not in the map view; a hint the first time. (`screenshot-mfire.png`, zoomed in: the ring of
children round the fire in front of a cottage.)

**The fire on the lake**: when a pond, lake or river lies within about 18 cells of the midsummer fire, the water mirrors
it: warm orange glints shimmer on the surface, each on its own beat, most along the glitter path on the near side below
the fire, with a soft orange pool where it is brightest. They fade with the flame, glint faintly for the embers and are
gone when the fire is out, so from across the lake you can see where the village is dancing. Frozen or far water stays
dark. (`screenshot-mflake.png`, zoomed in: the ring of children round the fire and its glints on the pond below.)

**Räbeliechtli**: on the evening of the autumn day, once it is dark (from about nine), the village children walk their
carved turnip lanterns through the village, as on a November evening in Zug or Zurich. They come out of their doors in
woolly caps, line up, and walk in a file past up to five cottages along dry ground, each holding a glowing turnip on a
stick that swings as they walk, a warm pool of light under every lantern; with the sound on you hear their lantern song
now and then. At the end they go back to their doors. Once a year; rain makes them wait, and rain or the morning sends
them home early. (`screenshot-raebe.png`, zoomed in: the file of lanterns passing a cottage.)

**Easter egg hunt**: on Easter morning (the spring day, between about half past nine and half past eleven) coloured
eggs lie hidden in the grass round the village. The village children come out of their doors with little baskets and
run from egg to egg, stoop and pop each one in the basket; with the sound on you hear a soft chirp for every egg found.
When all are found they pair up for Eiertütschen, as at Easter in Switzerland: two children knock their eggs tip to tip,
tock, tock, tock, until one cracks, and then they go home. Once a year; rain makes them wait, and rain sends them home
early. Not in the map view. (`screenshot-easter.png`, zoomed in: the children with their baskets among the eggs.)

**Pressed flowers in winter**: the year's last posy or midsummer crown that a child brings home is pressed in a book. On
the winter evenings of that year (from about half past four until ten), a child sits in that cottage's lit window with
the book open on the sill: you see its head bowed over the pages against the lamplight, and the pressed blooms in the
summer's colours, flat and a little faded, each on a thin stem. Every few seconds a page turns over and the next blooms
show; a crown lies pressed as a little ring. Not by day, not in the map view, not behind a hill, and not while the star
singers' cat sits in that window. Next spring the book is put away until the new summer's flowers. A hint the first
time; the pressed flowers are kept in the autosave and in a saved file. (`screenshot-press.png`, zoomed in: the child at
the window over the open book on a winter evening.)

**Snow on the sill and a candle by the book**: when snow lies round that cottage, a soft white cushion of snow lies on
the ledge in front of the book, heaped up a little at one end and warm where the lamplight falls on it. On the darkest
evenings of deep winter, a small red candle in a brass dish stands on the sill beside the book. It is lit at dusk
(the flame grows), flickers and sways, throws a soft warm glow over the book and the snow, and burns down a little
through the evening. A hint the first time. (`screenshot-candle.png`, zoomed in: the child at the window with the book,
the candle and snow on the sill.)

**A straw skep and honey**: a cottage with a sown wildflower meadow near it keeps a straw skep, a coiled straw
beehive on a little wooden stand beside the house (one per valley, at the cottage with the most sown meadow around
it). In the day two or three bees hover at its entrance while the others work the meadows. From about 17:00 the bees
fly home to it, low and straight over the grass, and go in at the dark entrance; around 9:40 the next morning they
come out of it again. With seasons on, the hours of good bee weather near the skep add up over the summer (bees out
on a meadow in bloom). After a good bee summer, golden honey jars with cloth lids stand on the cottage's window sill
from late summer into early winter: one jar, two after a better summer, three after a great one. A poor summer gives
no honey, and by deep winter the jars are gone (eaten); the skep wears a little snow cap. No sown meadow, no skep.
The first time you see the skep and the first time there is honey, a hint tells you (once per valley each).
The good bee hours are kept in the autosave and in a saved file, so a reload in late summer still gives that autumn's
honey. A share link carries no meadows (they regrow), so a shared valley starts without a skep and without bee hours.
(`screenshot-skep.png`: the skep beside a cottage next to a sown meadow, bees flying home at dusk; `screenshot-honey.png`, zoomed in: honey jars on the sill in autumn.)

**A bee swarm in early summer**: once a year, in early summer, a strong colony in the straw skep (one that has already
had a couple of good bee hours that year) swarms on a fine, calm midday (about 10:30 to 15:00): half the colony pours
out of the entrance with the old queen in a swirling cloud of bees (up to 60 on a computer, 28 on a phone), drifts to a
green leafy tree a few steps from the skep and settles as a brown, beard-shaped cluster under one of its branches. It
hangs there for about half a minute while a few scouts fly to and fro (little dark specks with a faint light halo, big
enough to spot on a phone), then melts into a cloud again and flies off out
of the valley, never to come back; the skep keeps its colony (a young queen stays). If rain, dusk or wind come while it
hangs, the cluster waits out the weather for a while before it goes. None at night, in rain, in late summer, without a
skep in view or in the map view (switching to the map ends a swarm in progress). With the sound on a swelling roar of
bees as it pours out and as it flies off; a hint the first time it pours out and the first time it hangs (once per
valley each). The year it swarmed is kept in the autosave and in a saved file, so a reload does not swarm twice.
(`screenshot-swarm.png`, zoomed in: the swarm hanging as a cluster under a branch near the skep, bees still about.)

**The swarm takes up a new home**: if the valley has no wild colony yet, the swarm does not leave the valley: it flies
in an arc to a hollow tree a bit further off (a green leafy tree about 6 to 16 steps from the skep, away from the tree it
hung in) and pours into a dark knot-hole under the crown. From then on a wild colony lives there: the knot-hole shows
all year, and on bee days a few wild bees (five on a computer, three on a phone) fly out of it to the flowers near (a
sown meadow in bloom close by, else the wild flowers in the grass round the tree), sip a moment and fly back in; at
night, in rain or in winter they stay in. Fell or flood the tree and the colony is gone. One wild colony per valley:
later swarms fly off out of the valley as before. A hint the first time; the hollow tree is kept in the autosave and in
a saved file. (`screenshot-swhome.png`, zoomed in: the knot-hole in the woods with wild bees about.)

**The wild colony swarms too**: from the year after it moved in, the wild colony in the hollow tree has its own swarm
day in early summer (same dates, hours and bee weather as the skep's, once a year): half of it pours out of the knot-hole
in a swirling cloud, hangs as a cluster in a leafy tree nearby while scouts fly to and fro, and then flies off out of the
valley to find a home of its own. The colony in the hollow tree stays. A hint the first time; the year is kept in the
autosave and in a saved file.

**Bumblebees on the first blossoms**: in early spring, while the leafy trees are white and pink with blossom and before
the honeybees are out, a few big fuzzy bumblebee queens visit the blossoming crowns on mild, dry, calm days (about 9:30
to 16:30): two to four on a computer, one or two on a phone. Each sits on a blossom for a few seconds, crawling about a
little, then lumbers off in a slow, heavy, wobbly flight, sagging and swaying, to another blossom on the same tree or a
tree nearby. They are black with a yellow collar and a yellow band, a white tail and a blur of small wings. With the
sound on you hear a soft, deep buzz now and then (rarer than the honeybees' hum). None in rain, a strong wind, at night,
in the map view or behind a ridge (raise a hill in front of a blossoming tree, and its bumblebee leaves and comes back on
blossom you can still see); the first time you see them, a hint tells you (once per valley).
(`screenshot-bumble.png`, zoomed in: bumblebees on the spring blossom.)

**Cranes**: on fair autumn days around midday, a loose flock of common cranes glides in high over the valley,
long necks stretched forward and legs trailing behind. Over the valley they find a thermal and circle in it for a
while, a slow turning wheel of birds that rises bit by bit, and then they stream off south in a ragged line. In
early spring they pass the other way. They mostly glide and only beat their broad, dark-tipped wings now and then.
Not in the morning or late afternoon (no thermals), in rain, storms or the map view, and never at the same time
as a skein of geese. With the sound on you hear their far, rolling trumpet call.
(`screenshot-cranes.png`: cranes circling in a thermal over the autumn valley.)

**Grey herons**: by day, all year round, a grey heron or two stands in the shallows where a lake or river meets
the bank, still as a post on long legs, neck tucked in or stretched up. Now and then it strikes: the neck shoots
down into the water, and sometimes it comes up with a little silver fish. Or it wades a few slow, high steps
along the edge. When its shallows freeze or dry up, or just now and then, it flies off low with slow beats of its
broad wings to another edge (with the sound on you hear a hoarse *fraank* as it takes off). Not at night, in
storms or heavy rain, or in the map view.
(`screenshot-heron.png`: a grey heron in the shallows.)

**The dawn heron**: on calm mornings from spring to autumn, between half past five and half past nine, one grey
heron comes to fish. If the villagers have laid a footbridge it stands right by the bridge post, otherwise in the
shallows at a bank. It stands still for a long time, then slowly leans forward and makes a quick stab into the water
(a little ring spreads where the bill went in), and now and then it comes up with a tiny silver fish, holds it crosswise for a moment and swallows it with a quick
head toss. When a cart
rumbles by, children run out onto the bridge, the morning ends or the weather turns, it flies off with slow beats, legs
trailing (with the sound on you hear its harsh *fraank*). Not in winter, in rain, at night or in the map view.

**Kingfishers**: by day, all year where a stream runs open, a tiny bright blue and orange bird flashes low and
fast along the water, following the stream for a second or so, then lands on the bank right next to it and sits
there bobbing its head. Now and then it dives straight into the stream with a little splash (sometimes it comes
up with a fish), or darts on along the water. With the sound on you hear a high, thin *tseee* as it darts off.
Not at night, in storms or heavy rain, on frozen streams, or in the map view.
(`screenshot-kingfisher.png`: a kingfisher perched on a stream bank.)

**Dippers**: in winter and late autumn, by day, a small plump dark-brown bird with a bright white bib stands on a
stone in a fast stream, bobbing up and down all the time and blinking its white eyelid. Now and then it walks right
into the current and under the water, and pops up again on its stone with a little splash, or flits low and straight
along the stream to the next stone. With the sound on you hear a short, sharp *zit* as it flits off. Not in summer,
without seasons, at night, in storms, on frozen streams, or in the map view.
(`screenshot-dipper.png`: a dipper on its stone in a winter stream.)

**Snowmen**: when the snow reaches the village, little snowmen with red scarves and dark hats
appear in the cottage gardens, and they melt with the snow in spring.

**Washing day**: about half the cottages (not the mills, whose flour sacks stand there) have a washing line on two
posts beside the house. On dry days from spring to early autumn about two in three of them hang out their washing: from
about 8:30 one piece after another goes up (shirts, a white sheet, trousers, socks, in cheerful colours), the pieces hang
skewed downwind and their hems flutter in the breeze, and from about 16:30 they are taken in again one by one. When rain or
a storm comes everything is taken in at once. Never in winter, at night, at a sad or flooded cottage, or in the map view;
the empty lines stay all year, and no line is ever strung across a river or pond. While the washing goes up in the morning and comes down in the evening, a washerwoman in a red headscarf and white apron stands at the line: her arms go up to the pegs and down to the wicker basket at her feet, which empties as the pieces go up and fills again as they come in. (`screenshot-washerwoman.png`.) (`screenshot-laundry.png`: washing on the line beside a cottage; `tools/laundry-check.js`.) Now and then a storm catches the washing before it is in: one white sheet tears loose, tumbles away downwind across the valley and lands crumpled in the grass (or snags in a tree), and the line keeps a gap for the rest of the day; by the next morning it has been fetched (`screenshot-stormsheet.png`).

**Summer gust**: on summer days with washing out, now and then a short breeze runs over the valley for about three seconds: the white sheets on the lines billow out downwind like little sails, their hems lift and a belly of cloth swells on the downwind side, while the shirts, trousers and socks swing harder; then everything hangs and flutters again. (`screenshot-billow.png`.) With sound on you hear it too: a soft whoosh of wind and a few flaps as the sheets fill. If the washerwoman is at the line just then, she holds her red headscarf on while its ends stream out in the wind. Sometimes a gust tears a shirt off the line: it tumbles away downwind and lies in the grass, until the washerwoman comes out, walks over, picks it up, carries it back and pegs it up again (one that hangs in a tree stays there until the next day; `screenshot-shirtfetch.png`). You can see the gust coming: a pale wave of bending grass runs across the meadows ahead of it. Each summer day you catch a gust billowing the sheets counts for the 🌬️ wish 'A breezy washing day' (one per day; 1, 3 and 6 days for the stars).

**Winter smoke**: in late autumn and winter every lived-in cottage heats, so its chimney puffs thicker, slower, greyer smoke. The smoke takes the light of the hour: at sunset the higher puffs catch the low sun and turn
pink-orange, and at night the smoke goes a dim blue-grey with a faint warm glow from the hearth just above the chimney.

**Weather events**: now and then a rain is a **storm**: a dark, bigger, faster cloud with
slanting rain and lightning (⛈ in the clock) that pours almost three times as hard, so low cottages
by the river can flood. In about every other summer a **drought** comes (🌵): no rain for a while,
rivers shrink, the meadows turn yellow and cottages without a well grow thirsty (the ones with a
well stay happy). And when a rain passes while the sun is out, a **rainbow** appears.
(`screenshot-storm.png`: a storm with lightning.)

Worlds are seeded by name in the URL hash, e.g. `index.html#Daisy%20Glacier%205` (a shared valley adds its packed changes after a `/`, see Save and share).

## Life
Meadows and pine forests follow the water: ground near lakes and rivers gets moist, forests
spread along streams, dry high ground turns to straw, a lake that stays drowns the trees under
it and a fast river scours its bed. Leafy trees grow in the warm lowlands and pines on the
slopes, and rich moist meadows bloom with buttercups, daisies, clover, gentians and poppies.
The stats pill counts the trees (and how many of them are happy: moist ground, below the snow,
not flooded; unhappy crowns turn yellow-brown), the flower patches and the cottages (how many
are happy, the turning mills, any ruins, and on desktop the number of fields), plus the harvests: whole plots brought in so far (on desktop and tablet).

Plants and cottages remember water: only water that *stands* for a while (a lake that stays)
drowns trees or ruins a cottage, and only a river that *keeps* running fast and deep scours its
bed. The sheet runoff and puddles of a big Shower flow past and are forgotten once it is dry.

## Sound
Tap the speaker (**Muted** / **Sound**) for a gentle soundscape made entirely in code with WebAudio
(no sound files). It is off until you tap it; the choice is remembered, but the browser still
waits for your first tap or key press before it plays. What you hear follows the valley: the
river murmurs louder the more water flows, rain hisses under a cloud (heavier in a storm, with
thunder rolling in a moment after each lightning flash), the wind blows softly and stronger in
winter and storms, birds chirp by day where the forest is, the owl hoots at night, crickets chirp
on summer evenings, turning mill wheels creak and clack (silent when paused or the river is dry),
and distant cowbells ring near the village by day. Winter and rain hush the birds; the sound fades
out when the tab is hidden. The river murmur sits where the water flows on your screen (a river
on the left side of the valley sounds from the left). When snow (or ice) lies on the valley, rain sounds
muffled: a soft hush instead of a hiss. In the spring thaw, where the snow melts below the climbing snow
line, you hear a thin meltwater trickle and little drips, from the side where the snow is melting. `window.LV_AUDIO` shows the current layer levels for testing.

**Volume**: hold the speaker button (or right-click it) for a small slider from 0 to 150%; on a keyboard
**+** and **-** turn it up or down by 10%, Escape closes it. The volume is remembered on this device, and
sliding it up while muted turns the sound on.

Your finger makes small sounds too, panned to where you touch: Raise, Dig or Smooth in the water
gives a soft splash, the Sponge slurps, planting rustles like leaves, a new spring bubbles up with a few drops, each new cottage
gets three hammer taps and a tiny house-warming bell, and a new well drops its bucket down the shaft
with a splash far below (a dull knock if the ground is dry or rocky). The flour cart's wooden wheel squeaks
softly as it rolls (a little lighter on the way home), and the sacks come off with two dull thumps.
In winter, digging or raising dry snow crunches softly under the spade, and the little skaters on a
frozen lake push off now and then with a soft swish of their blades. When spring sun thaws a snowy roof, the icicles
on the eaves drip: little drops swell, fall and splash with a soft plip, then the icicles shrink away (they
freeze again at night). On winter days the bullfinches in the bare trees call now and then with a soft,
low, slightly wistful whistled *pew*, and when the fox or a skater sends them up you hear a quick whirr of small wings.

## Valley wishes
Tap the **Wishes** star for a small panel of thirty-one gentle goals, each with three stars:
a lake to row on (one still lake covering 3.5%, 6% or 10% of the valley), a deep green forest
(32%, 38%, 45% forest), a little village (3, 6, 10 cottages), the mill wheel turns (1, 2, 3 mills
turning), dry feet in a storm (1, 3, 5 cottages kept dry until a storm has passed), rainbow hunter
(1, 2, 3 rainbows seen), skaters on the ice (1, 2, 3 skating spots), a golden harvest (20, 80, 240
field plots brought in by the village), snowmen in the gardens (1, 3, 6 snowmen), a well for a
thirsty cottage (1, 3, 6 thirsty cottages saved by a well you dug; droughts make more of them), fresh
bread for the village (3, 9, 18 sacks of flour carted from a mill to a cottage), a valley in bloom (a sown
wildflower meadow in bloom on 2%, 5% or 10% of the valley; the wild flowers don't count, as they start lush and thin
out by themselves) and a
waterfall (the tallest fall right now, 12, 25 or 45 m: a strong stream pouring over a drop twice as steep as
wet ground settles; dig a steep pit just below a fast stream, and catch it quickly, because the wet cliff
slumps within seconds; storms on the steep slopes make wild ones too), a long river (1.6, 2 or 2.5 km
from a spring all the way to the valley's edge; see below) and a bridge over the stream (🌉, 1, 2, 3 little wooden
footbridges standing right now; see Footbridges), a game of Poohsticks (🪵, 1, 3, 6 games seen from a footbridge; see Poohsticks) and skipping stones (🪨, a throw seen with 4, 5 or 7 skips; the best throw since the page opened counts, so the stars stay but the count starts again after a reload; see Stone skipping). Ten more are for the valley's quiet
animals and weather, counted when you see them on screen: a doe at the spring house (1, 2, 4 visits where the roe doe
drinks at a spring-house trough), a hedgehog in the gardens (1, 3, 6 summer-night visits where it snuffles
in view), a startled doe barks (1, 2, 3 alarm barks heard with the sound on when a shower sends her off),
a barn owl at dusk (1, 3, 6 evening visits where the owl is seen quartering the meadows),
frogs at the ponds (1, 3, 6 spring evenings where the frogs are seen calling at the water),
a woodpecker drumming (🪶, 1, 3, 6 spring-day visits where the woodpecker is seen drumming on a trunk in the woods; one per bird visit),
a windy autumn day (🍂, 1, 3, 6 autumn days on which a leaf-fall gust is seen sending a flurry of leaves flying in the 3D view: one per clock day, however many gusts; a gust only counts while at least 3 leaves are in view at its peak, so not in summer, in the map view or once the crowns are bare)
a sledging day (🛷, 1, 3, 6 snowy winter days on which a child is seen riding a sled down a slope above the cottages in the 3D view: one per clock day, however many rides),
a snowman (☃️, 1, 3, 6 finished snowmen seen standing in the 3D view: each snowman counts once, the first time it is drawn whole, so not in the map view or hidden behind a ridge; unlike 'snowmen in the gardens' above, which counts the snowmen standing in the village right now)
a snowball fight (❄️, 1, 3, 6 snowy winter afternoons on which a snowball fight is seen in the 3D view, with at least two children out on the snow: one per clock day, however many throws; not in the map view, in a storm or hidden behind a ridge)
star singers at the door (🌟, 1, 3, 6 midwinter evenings on which the star singers are seen singing at a cottage door in the 3D view: one per clock day, however many doors or rounds; see Star singers)
and wishes on shooting stars (🌠, 1, 3, 6 shooting stars caught with a tap or click while they fly on a clear winter night; a tap on empty sky does not count; see Shooting stars).
Like rainbows, sightings count from when the page opened; the stars are kept. Each line shows live
progress, the next goal and a short tip. Wishes are checked against the real valley twice a
second (they only read it; the simulation is unchanged). Reaching a goal gives a star with a
cheerful toast and sparkles (and a little chime if the sound is on). The star badge counts all
stars; your best is saved on this device (localStorage). Wishes are optional: the panel closes
with ✕ or a tap on the valley, and free play never waits for them. `window.LV_WISHES` is the test hook.

**A long river** (🛶): from every spring the wish follows the water downhill, always to the neighbour
that gets the most outflow. When the stream runs into a lake it crosses it to the lake's strongest outlet;
a lake without a real outlet (less than `RIVER_Q` 0.5 of outflow) keeps the river, and so does dry ground.
Only a river that reaches the edge of the valley counts, measured along its smoothed course (lakes as a
straight line, 10 m per cell on a 128 valley, the valley is 1.28 km across at every size). Measured on 8 fresh
valleys over a whole year: the first shower drains to the edge as a 1.2-1.7 km flood in the first ~6000 steps
(the wish ignores the first 9000 steps), after that the springs end in lakes or dry out, and only the spring
melt lets a river through now and then (1.2-1.47 km). With effort (three more springs on the longest stream
and a deep channel from the lake where it stops to the outlet) rivers reached 1.1-2.0 km. The panel line also
says how far the longest stream gets and whether it stops in a lake or dries out. `tools/river-check.js`.
While no river reaches the edge, a small pulsing ring (blue for a lake, sandy for dry ground, pale green
where it spreads out) marks where the longest stream stops, so you know where to dig an outlet or add a spring.
It shows while the wishes panel is open and for 12 s after it closes, in the tilted and the map view, dimmer
behind a ridge, and goes once the wish has all three stars. (`screenshot-river-hint.png`: the ring where a stream dries out.)
When a counted river reaches the edge, a little wooden canoe (a paddler in a red jacket and a straw hat,
the paddle dipping left and right, a soft V of wake, a lantern at the bow at night) drifts down it from the
spring to the edge at a calm pace (about 40 s for a 1.6 km river), fades out at the edge and sets off again after
a short rest. It follows the river's own walk (smoothed once whenever the wish check finds a new one, twice a
second), hides behind ridges and on ice, and never shows while no river reaches the edge. In the map view the
counted river, or the longest stream while none gets through, is a faint glowing line.
(`screenshot-boat.png`: the canoe on its way down a river to the edge.)
Where the river crosses a lake on its way, the canoe slows to a drift over the still water, rests for a moment
in the middle (paddle laid across the boat, a gentle bob, small ripple rings) and then paddles on.
With sound on you hear it come to rest: the paddle knocks softly on the gunwale and water laps at the hull
(only when the canoe is on screen).
(`screenshot-boat-lake.png`: the canoe resting on a small lake.)
Droughts hit the springs too: in a long dry summer spell a bare spring runs low (its drop shrinks and turns
pale, down to 30% of its water at the drought's height), so a long river can fall short of the edge. Tap a spring
with the **Well** tool to build it a **spring house**, a little stone chamber with a slab roof that taps the
deeper water: that spring keeps going at full flow all summer, and the share link keeps it.
(`screenshot-spring-house.png`: in a drought, a bare spring running low next to one with a spring house.)
Which springs need one? In a drought, take the **Well** tool (or look right after the drought hint): every bare
spring that runs low gets a sandy pulsing ring and a small dashed ghost house above it, the Well's tip counts them,
and the long river wish line says how many springs run low. Once a spring house stands, its ring goes away.
(`screenshot-spring-nudge.png`: two low springs marked while the Well tool is in hand.)
A spring house weathers in over the years: a new one has a bare grey slab roof, then moss creeps over the roof
and up the walls (all green after about three years), and after its first year the cottagers set a stone trough
under its spout, with a thin overflow. Save files keep its age; a share link keeps the house but its moss starts
fresh (so do houses from saves made before this).
(`screenshot-spring-age.png`: a new spring house next to a five-year-old one with moss and its trough.)

## English / Deutsch
The small **EN | DE** button beside the wishes and share buttons switches the whole valley between
English and Swiss German (with "ss", never "ß"): tools, buttons, hints, tooltips, the wishes and their
toasts, the calendar, the stats pill and the save/share panel. The choice is kept in the browser
(`playbot-lang`, shared with the other Playbot arcade toys; the first visit follows the browser
language). Valley names stay as they are, since they are also the seed. German hints wrap to a second
line instead of being cut off. The language layer is the shared Playbot runtime (Little Valley keeps
its own copy in `src/i18n-runtime.js`, with patterns for sentences that carry names and numbers and a
cache so the busy stats pill costs nothing); the German text lives in `src/i18n-de.json` and
`node tools/build.js` puts both into `index.html`. `node tools/lang-check.js` switches to German and
back at desktop, phone portrait (360x740) and landscape (844x390) size.
(`screenshot-de.png`: the valley in German on a phone.)

## Save and share
Tap **Share** (next to the wishes star) for a small panel with three buttons and a postcard:
- **Copy link** makes a link that opens your valley for anyone: the seed name plus the land you
  shaped, the lakes and rivers, the springs and the cottages (with their wells), packed with the
  browser's built-in deflate into the address after a `/` (e.g. `index.html#Daisy%20Glacier%205/1…`).
  Forests, meadows and fields regrow on the shared land. Small changes the valley makes by itself
  are smoothed out to keep the link short: the land goes on a half-resolution grid plus fixes
  wherever that is more than 1 height unit off, so every spot comes back within 1 unit. An
  untouched valley is about 100 characters, a valley that has run for a while about 4,000–12,000
  (about 3x shorter than the first link format, which still opens).
  The link is copied when the browser allows it and is always shown in a box to copy by hand.
- **Save file** downloads `little-valley-<seed>.json` with everything (terrain, water, sediment,
  snow, ice, forests, flowers, fields, paths, cottages, clock and weather), about 0.65–1 MB.
- **Open file** loads such a file back (you can also drop it on the valley). The valley comes back
  exactly as it was saved, with the summer's good bee hours (for the honey) and any posy vases in the
  windows; older files without them open fine.
- **🖼️ Postcard picture** (new 2026-12-03) turns the valley as you see it right now into a picture postcard
  and downloads it as `little-valley-<seed>-postcard.png`: the view (without the toolbars) on a cream card,
  a perforated stamp with a little piece of the same view, a round postmark with the valley's name, the year
  and the time of day, and a caption "Greetings from <name>!" with the season and a few counts (🌲 trees,
  🌼 flowers, 🏠 cottages, ⚙ mills). A small preview shows in the panel; on a phone, hold it to keep the
  picture. A camera shutter clicks (with sound on). In German the card says "Grüsse aus …" and the panel
  is German too. Zoomed in, at night or in the snow: the card shows exactly that.
  **Card styles** (new 2026-12-03): the little menu beside the button picks the card: 🖼️ Classic (cream),
  ❄️ Winter (cool white paper, a frosty rim, snow drifts on the photo's top edge and the card's foot,
  snowflakes), 🌙 Night (deep blue paper with stars, a navy stamp with gold stars) or 📜 Sepia (an old
  brown-toned photo with dark corners and specks on warm paper). ✨ Auto (the default) follows the valley:
  Night after dusk, Winter in winter, else Classic. The choice is remembered. The stamp now shows the
  season's animal in a little roundel (🐝 spring, 🦋 summer, 🦔 autumn, 🦊 winter, 🦉 on a night card), and
  the postmark turns pale on a dark night sky so it stays readable.
  (`screenshot-postcard.png`: the four styles of one spring valley from the desktop view.)
  **Send it from a phone** (new 2026-12-03): on a phone or tablet whose browser can share pictures, 🖼️ opens
  the phone's share sheet with the postcard (WhatsApp, Messages, mail, "Save image" …) instead of a download; there the button reads
  **🖼️ Share postcard** ("Postkarte teilen"). Close the sheet and the card stays in the preview; a browser that refuses the share gets the normal download.
  On a computer it is still a download. On a phone held upright the share panel now leaves room on the right
  for the + / 1× / − zoom buttons, so you can still zoom to frame the card while the panel is open.
  **Postcard of the year** (new 2026-12-03): through each year the valley quietly keeps one photo per season
  (the first daylit moment a third into the season; at the season's end it takes what it sees). At the
  valley's birthday the toast adds **🖼️ Tap for the year's postcard** (it stays 6 s instead of 3): tap it
  and the Share panel opens and makes `little-valley-<seed>-year-<N>.png`, a cream card with "A year in
  <name>!", a 🎂 Y<N> postmark, the four seasons in a 2x2 (spring, summer / autumn, winter) and up to four
  highlights of that year along the foot (new wish stars, fields brought in, rainbows, new cottages,
  New Year's fireworks, snowmen; else trees and flowers). Missed the toast? The style select now also has
  **🎂 Year N**. A year needs at least two seasons seen; a new valley, a loaded save file or a calendar
  jump starts a fresh album. Since the evening of 2026-12-03 the autosave keeps the album (the year so far
  and the last finished year, as small JPEG photos, about 200 KB), so a reload keeps both the card and the
  year in progress.
  (`screenshot-yearcard.png`: a year card from `tools/yearcard-check.js`, desktop, English.)

A broken or cut-off link opens a fresh valley of that name with a short hint; a wrong file is refused
and your valley stays. `window.LV_SHARE` is the test hook.

**Autosave:** the valley also keeps itself. Every 30 seconds, and whenever you hide the tab or leave
the page, the whole valley (the same text as a save file) goes into the browser's IndexedDB
(localStorage as a fallback). A reload brings it back with "Welcome back". A share link in the
address wins over the autosave (unless you kept playing after opening it), the dice still gives a
fresh valley (which the next autosave keeps), and a broken or old autosave is simply ignored.
`window.LV_AUTO` is the test hook.

## Arcade card GIF
`node tools/make-gif.js` records `little-valley.gif` (440x275, 36 frames, under 1 MB): a summer
afternoon turns into a moonlit night over a little village by the river while a rain passes;
the windows and lanterns light up and fireflies come out. The controls are hidden for the recording.

## How it works
Heightmap terrain from seeded noise, shallow water with the virtual-pipes method (mass
conserving), sediment erosion and deposition with semi-Lagrangian transport, and thermal
slumping of steep slopes. Rendering is a software-drawn tilted 3D view on a 2D canvas.

See `PLAN.md` for where it is going.

**Always day:** hold the 🔊 speaker button and tap "☀️ Always day" if you prefer the valley without nights. Only the light changes; time, seasons and weather run as usual. The choice is remembered.

**Footpaths** now find their way: the villagers walk around hills instead of straight over them (a small A* search that dislikes climbing and likes old paths).

**Listen closely**: with the sound on, hover the mouse (or hold a finger) over a rushing stream and its murmur gets louder and brighter and moves toward where you point.
