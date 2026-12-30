# Dark Matter of Perspective

_It takes a shift._ (tagline)

The "dark matter" is the planets hidden behind bigger ones: there, but unseen from a side, and worked out only from
what can be seen, as astronomers infer dark matter.

Puzzle game for a jam with the theme **SHIFT**. A SvelteKit app in the style of `C:\git\BMG\♻️Template` and Unmix:
splash, Home (title, rules, Daily and Binge), a launcher (the economy, then today's six puzzles, or board size, difficulty and Start), Game Page (scoreboard, board, palette, toolbar) on a 450 × 800 page that
scales down to fit, a PWA that plays offline. `npm run dev` serves it on port 1119. The rules, generator and solver come
from the prototype, `edgewise.html`, and its brief, `edgewise-brief.md` (rules, tiers, levels; "Known facts" there are settled).

## Rules

- Planets of three sizes (small, medium, large) on an N × N board, at most one per cell.
- The player sees the board only edge-on, one side at a time, and turns it a quarter or a half at a time.
- A planet hides anything its size or smaller behind it; a bigger one behind still shows over it.
- The player taps a cell (it pulses, and the palette comes up) and marks it small, medium or large, or clears it.
  A blank cell counts as empty; there's no "empty" mark (the designer's call: a blank is an answer too). The game ends
  the moment the map matches the solution: no Done button (the designer's call). It never says which cells are off,
  so guessing can't stand in for turning (the old wrong-cell outlines after a Done let it). Give Up shows the
  solution, after a confirmation ("Average will be affected — give up?" / No). The map changes over to the solution
  through a transition: the wrong planets shrink and fade, then the true ones grow in, cell by cell from the
  north-west corner.
- A planet on the map can be dragged to another cell (the designer's wish), always for `COST_CHANGE` ($1), as one
  change of mind (`startDrag`, `endDrag` in `shared.svelte.js`; the pointer side in `Board.svelte`). Only onto a blank
  cell: on another planet, its own cell or off the map, it goes back, free (so no swap or overwrite, which would be two
  changes by hand). Pointer only, no keyboard way (the designer's call). Only with the board at rest: a drag can't start
  while it turns, and a turn starting mid-drag (an arrow key) calls it off. A press becomes a drag past `DRAG_PX` (8 px),
  short of that it's a tap. The planet follows from where it was grabbed; under a finger it rises to float above it, and
  the cell it goes to is the one under the planet, lit gold if it can go there (the hover tint is off while dragging).
  It stays faint in its own cell while carried, a little larger, with a shadow, and glides into place when let go
  (`GLIDE_MS`). Its old cell is left cleared (0), so marking it again costs. The strip below the tray shows "Moving a
  planet costs $1." (`MSG_MOVE`) while it's carried. The tap hint gets a line under it, "Drag a planet to move it —
  $1.", while there's a planet on the map (it stays after a move, as the tap hint does: the designer's call, also a
  reminder of the price). The tap hint is "Tap a cell to place a planet."; its "Blank cells count as empty." went (the
  designer found it confusing: the game ending by itself once the planets are right shows it).

## Look: deep space

- A starfield with nebulae (`Space.svelte`, on a canvas, seeded, some stars twinkle) behind a dark glass page with a
  violet rim. It has parallax, at the designer's wish: the bigger a star, the nearer it is and the faster it moves. The
  stars drift, swinging to a new heading every 20–40 s, the sky breathes (zooms slowly in and out), and it pans as the
  board turns (the same way as the tray's planets) and leans with a mouse. On a touch screen (the designer's call: a
  phone's page hides nearly all of it) or with reduced motion, it's still.
- The planets (`src/planets.js`, SVG markup on a unit circle, put in by `Defs.svelte` and used through `Planet.svelte`):
  1 a golden cratered moon, 2 a teal ocean world under swirling clouds, 3 a violet banded gas giant, each with a fine
  dark limb, so one in front of another stays apart from it in the tray. Drawn first for the monochrome version, then
  colored for this one; they replaced the designer's Recraft images (`src/lib/images/planet-*.webp`, now unused). A
  plain module, so that the itch art (`scripts/cover.html`, `scripts/rules-2.html`) imports the same planets; the art
  draws them larger, so it gives the limb its own width (`planetSvg`'s third argument; the cover's about 1.5 px, as the
  game's 1 px width came out heavy there). Drawn as vectors they made a turn jitter, visibly to the designer against
  the images, as every gradient and clip was drawn again each frame; so once the page is up, each is drawn once into a
  256 px bitmap and shown as an image (`toImage`; the vectors stay should that fail). Lit from the upper left. Radii as
  the brief: 17, 29, 44 hundredths of a cell.
- **The map** (`Board.svelte`): flat, top-down, `MAP` (330 px) wide, the side being viewed at the bottom with a gold
  edge. It turns with the board (`ss.angle`), live while the tray is dragged; its planets stay upright. Tap a cell to
  select it (`ss.sel`: gold, pulsing), again to let it go; the map itself doesn't swipe. The board turns with a cell
  selected. No compass letters and no "from the South" label: the designer found them unhelpful (the turning map
  shows the orientation). One corner cell, the north-west, has a brighter border and turns with the board, to help keep one's
  bearings (the designer's idea). (Cursors carrying the brush went with the brushes.)
- **Below the tray** (`Game Page.svelte`, the rest of the page's height, its content centred, no separator): with no
  cell selected, the hint (`Message.svelte`: what to do next; the next pushes the first out to the left once the board has turned, by requestAnimationFrame, any other change at once), moved down from above the map at the designer's
  request; with one selected, "Think twice — changing your mind costs $1." The palette (small, medium, large, clear;
  the cell's own planet lit and disabled, Clear disabled on a blank cell) is being tried at the cell (`Picker.svelte`:
  a pill on the map with a notch pointing at the cell, above it or below it near the top, growing out of it; a tap
  off the map lets the cell go), because the designer kept mistaking a palette below the tray for the tray, both
  rows of planets. `PALETTE_AT_CELL` switches back to the old palette there (`Palette.svelte`). Moving the tray above
  the map was weighed and rejected: it belongs against the gold edge it's seen from. Keys: the map is one Tab stop with a cursor on a cell (`ss.cursor`, white; it
  shows only for the keyboard, `ss.cursorOn`). W A S D move it by the screen, however the board has turned (W A S D only, the
  designer's call; ← → and ↑ ↓ turn the board). Enter or Space
  on the map opens the palette; 1–3 a planet,
  0 / Delete / Backspace clear, on the selected cell or else straight on the cursor's, at the same price; the "Think
  twice" warning shows with the cursor too. Esc lets the cell go, then the cursor. ? the shortcuts card (`Keys.svelte`, over the page above the
  toolbar, sliding in from the right over it and back out, as the pages slide, its shade fading; any key or a tap puts
  it away). The toolbar's Keys button opens it too, shown only with a keyboard about
  (`ss.keyboard`: a fine pointer suggests one, a key pressed proves it). Any prompt takes the same place (`Actions.svelte`, 50 px tall
  so the game-over message and Play new, pushing it out, are on one line): the confirmations, which follow the template (the
  question is the yes button, beside No); and at a game's end its message ("No more dark matter!", best / average
  improved, into the red, or the revealed one) for `OVER_MS` (4 s), then Play new.
- **The launcher** (`Launcher.svelte`, as in Triangula; Home's Binge opens it, and Daily, in the daily's form: see
  Daily): a glass panel with the economy
  paragraph, Board (4×4 / 5×5) and Difficulty (Easy / Not Easy / Quite Hard: `DIFF_NAMES`, what the player reads; the code and the saves say `hard` for Not Easy and `expert` for Quite Hard) pills, each difficulty pill as wide as its name, and Start, or Resume when the picked level has a
  game begun (a turn or a mark) and not finished (`inProgress`); picking another level crossfades the word, the pill
  holding still. No stats there (the designer's call). It opens on
  the level last picked, next session too; an untouched new puzzle is kept, under Start. The toolbar's first button is
  Back (text, like the rest: no icons in the toolbar): a game → the launcher → Home. The music's credit (see License)
  shows at the foot of the page while the launcher is up, and only then (`Game Page.svelte`; the designer's call).
- **The tray** (`Tray.svelte`): the true view, edge-on (the board's edge as a 2D being sees it), with no
  lane lines (the designer dropped the dashed ones) and no line under the planets, its lanes under
  the map's columns at the same scale. The planets are centred on one line of sight (`AXIS`: as low as a large planet allows, its bottom on the old floor
  line), not standing on a
  floor: a bigger one behind shows as a ring around the ones in front, like an annular eclipse (the designer's call;
  the hiding rule holds exactly, and the home page's rule says "shows around it"). Swiping it turns the board, as decided with the designer: the planets follow
  the finger and slide off the tray's end, all at one speed, so no depth shows. The next side's lineup slides in from
  the other end only after a release that turns the board (counted), arriving as the turn ends. It sets off only once
  the old lineup is `LAG` (40%) of the way out, so a tap's turn, which starts from rest, plays like a swipe let go of
  partway: the old lineup leaves, then the new one comes in (the designer's call). A drag shows only the current side's, so it can't peek at the next side and come back (the designer
  found that loophole on a wide screen). A lineup that slid in keeps its elements as it lands (keyed by side): new ones made the planets blink at the end of a swipe in Comet, though not in other browsers. A drag can't start while a counted turn plays out. A quarter turn is `SWIPE_PX` of travel; a flick goes on to the next quarter, a slow
  drag settles on the nearest. A swipe to the left turns the board clockwise (East comes round). The turn buttons at
  the tray's ends, and ← →, turn it as a swipe that way (left: clockwise). Holding one (`HOLD_MS`, 0.4 s) turns it a half
  instead (`turnHalf`), straight to the opposite side, as do ↑ ↓ (the designer's call; "hold", in the hint, because it
  reads right for a finger and a mouse alike). A tap acts on release, so the hold costs a tap no delay. Their arrows are Hexodus's shapes
  (`Icon.svelte`), bare, without its rings, upside down, each tilted 35° outwards (left counterclockwise, right
  clockwise) to hint at the way the lineup slides. They don't scale when pressed, and have no hover on a touch screen: on a
  Pixel 6a, each made a tap's turn stagger at its start (38–44% of its frames late, against 1% without; measured on the
  phone over USB; a hover sticks to the arrow last tapped, so changing direction faded both). A swipe's settle takes `TURN_MS` (0.42 s, ease-out); a tap's whole quarter
  turn `TAP_TURN_MS` (0.5 s, linear), slowed at the designer's request; a half turn `HALF_TURN_MS` (0.7 s, linear). A turn to
  another side can't be called off or added to: arrows and keys are ignored till it lands, and Back lands it at once and
  charges it, since tapping back or leaving just before it landed gave a free look at the next side (the designer's
  call: a quick double tap no longer makes a half turn). A new puzzle's planets grow from their
  centres (`ss.rise`, 1 to 0).
- **A game's end**: on a win the map's planets glow, and swell three times (0.5 s each, linear) in a wave from the
  north-west corner. Play new (`playNew`) flips the map a quarter turn about its horizontal axis (`ss.flip`, `FLIP_MS`
  0.5 s, linear), its gold edge coming towards the player, till it's edge-on, makes the next puzzle out of sight, holds
  there edge-on, the new planets growing in above the gold edge (`FLIP_PAUSE_MS`, 0.5 s; the rim in `Board.svelte`, the plate's thickness on that
  edge), and flips the empty map back (the designer's call: x-axis, linear, 0.5 s each way; easing out and in was tried
  and dropped, and so was the y-axis, which left a pause edge-on a blank screen), the planets falling into the tray meanwhile, as at Start (the
  designer's call; they used to grow in on the tray once the map was flat). Coming to the game page plays the second half
  of this: the map starts edge-on (`arriveEdgeOn`; its pause starts as the page slides in, `PAGE_SLIDE_MS`) and flips
  back. So does a game coming back (Resume, or a finished daily reopened), at the designer's wish, with its planets
  hovering above the gold edge as on the itch cover, upright, their centres on one line and a lane's concentric (the
  designer's call), the nearer ones larger and in front (their sizes by half the perspective, `SIZE_DEPTH`: in full, a
  medium in front of a giant left it a thin ring, unlike the tray's; the designer's call), each with a shadow on the plate, and going to their cells as the map comes flat (`ss.stand`; `standing` in
  `Board.svelte`, a layer apart from the tilted map, using the same projection, `hovering` in `utils.js`; `HOVER`, in
  cells). On Start, Resume and Play new alike, the tray's planets start above the gold edge too, at the designer's wish, on
  the same line and in front of the map's, and fall into the tray as the map flips flat (`ss.falling`; `lined` in
  `Tray.svelte`), as if they stood a row nearer than the map's front one. So a planet marked right starts as one with the
  tray's, and they part. On Resume they come in with the page; on Start they grow in above the edge once the page is in
  (`growIn`, `FLIP_PAUSE_MS`), then fall; on Play new, the same once the map is edge-on. Play
  new's first half doesn't lift the old game's planets: those on the map planets flatten with the map, since they're leaving. The board can't be turned
  and its cells can't be tapped while it flips (a turn costs, and would show nothing).
- A real 3D turn of the planets was rejected: their speeds would show their depth, and hidden ones would show
  mid-turn, giving the puzzle away.
- Fonts in `src/lib/fonts`: Cinzel (`CZ`, titles and numbers), Spectral (`SR`, text; its italic `SI` for hints and the
  launcher's economy paragraph, as in Mixed Results, at the designer's wish; it replaced Quicksand, which has no italic,
  except in the home page's rules and the shortcuts card, where the designer preferred Quicksand, `QS`),
  Space Mono (`SM`, labels; its bold on a gold button, selected or hovered, where thin dark letters were hard to read,
  more so on a phone; the same width, so nothing shifts).
- Splash: the template's BMG one. It goes to Home by a push, not a fade (the designer's call, for the theme): the splash
  slides off to the left as the page slides in from the right, in step (`slideX` in `utils.js`, `SPLASH_SLIDE_MS`, 0.7 s,
  ease-in-out). One page goes to another the same way (`PAGE_SLIDE_MS`, 0.5 s): they stand in a row, Home, the launcher,
  a game, so going on pushes to the left and Back to the right. Home and the game page (`Game Page.svelte`, toolbar and
  all, waiting on Home's right, clipped by the glass page) slide together; the launcher and a game push each other above
  the toolbar, which holds still. `ss.launcher` is set from the start, so Daily or Binge brings the page in with the
  launcher already on it. What's below the tray changes by a push too (`STRIP_SLIDE_MS`, 0.4 s; `pushIn`, `pushOut`):
  the hint, the palette's warning and a prompt stand in a row in that order (`wayAlong`), so selecting a cell pushes
  the hint to the left and letting it go brings it back; in `Actions.svelte` what comes next comes from the right (a
  question, the game-over message, Play new after it), and only a question put away after a game brings Play new back
  from the left. Fades stay where nothing moves from place to place: the shade behind the shortcuts card, Start and
  Resume crossfading in their pill, hovers and disabled buttons; planets and the picker grow rather than fade. The music since `f6c4696` isn't Unmix's (see License). It fades up from silence (`MUSIC_FADE_MS`, 5 s) whenever it starts or resumes (the first Start, Music On, back in the window), at the designer's wish; it goes off at once.

## Sounds

Every interaction and transition has a sound, made in `src/sfx.js` with Web Audio (oscillators and band-passed noise,
through a generated reverb), as in Off by One, in place of the template's sprite (the designer's call; its source was
never known). Tuned to the music, whose notes are C, D, F and G (open fifths, no thirds): the pitched sounds keep to
those, and the win is open, with no third, except into the red (a minor third, B flat, which the music has). They were
in C major pentatonic, whose E and A the music hardly plays: the coin's B and F sharp, the win's major third against its
F. Played through `sfx.<name>()` in `sound.svelte.js`, which drops them with SFX off. The audio starts on the
first tap or key (`wakeAudio`, from `+page.svelte`); till then nothing plays, rather than queueing, so the splash's push
is heard only if the splash was tapped, and a phone's first tap is silent (a touch counts only once lifted).

- Any Text Button: `tap` on the press, then its action's own sound, if it has one, after the spring-back.
- Pages: `slide` (Daily, Binge, Start, Resume, a daily: going on; Back: the other way, lower), panned across as the
  page moves. The shortcuts card: `card` in (with a chime) and out.
- The map: `select`, `deselect` (quiet when a button's tap let it go); `place` a planet, its note by size (the giant
  lowest); `change` (another planet, or cleared) with a `coin` for the dollar; Clear All, a sweep and a coin a planet.
  A drag: `lift` as it's picked up (a softer pop), `change` when it moves, `putBack` (a soft drop) when it goes back,
  `bump` when let go on another planet.
  The cursor: `tick` a move, `bump` at the edge, `tock` put away. A spent swatch, or an arrow or key while a turn plays
  out or the map flips: `bump`.
- Turning: `turn`, a rush of air panned the way the lineups slide, over the turn's length, a half turn's lower; `coin`
  as a charged turn lands; `settle` for a swipe let go short; a `tick` as a drag passes halfway to a side.
- Flips: `flipAway` (rising, a glint as it goes edge-on), `flipBack` (falling, a thud as it lies flat); `rise` as
  a new puzzle's planets grow in above the edge, before `flipBack` (a resumed game's are there already: none).
- Prompts: `question` as one comes up, `dismiss` on No, `reset` on Reset Stats (and on tapping the splash, which wipes
  the saves). A win: `win`, chimes running up and ringing on over a bass gliding up an octave, after the old
  sprite's "won" (the designer's wish; its G B C D G made G C D G, as the music has no B), in place of a note at each of
  the map's three swells and a chord; a sparkle for a best or a better average, a minor third (B flat) in the red. A give-up: `lost`, a sigh, then a pop and a drop at each cell's moment as the map
  changes over (`CELL_DELAY_MS`, `GROW_GAP_MS`, shared with `Board.svelte`). Play new (or the countdown) coming in:
  `ready`. Share: `copied`, or a double bump.
- Left silent, as another sound covers the moment: the hint and the warning pushing each other (the select), the
  picker growing, the game-over message (the win or the sigh), the digits rolling (the coin), Start and Resume
  crossfading (the tap).

`scripts/sfx.html` plays each one, with the dev server running (`http://localhost:1119/scripts/sfx.html`; `vite.config.js`
serves `scripts/*.html` in dev, which SvelteKit would 404), with its peak and loudness, and a few scenes. The balance
was set by that loudness: an ending about −19 dB, a turn, a flip or a page −23 to −27, a mark −25, a click about −40;
`SFX_VOLUME` scales them all against the music. Not yet measured on the Pixel 6a for frame timing during a turn (a turn's
sound makes a few audio nodes as it starts; the audio itself runs off the main thread).
- App icon (`scripts/icon.html`, `sh scripts/render-icons.sh`): the eclipse with the moon and the giant.

## Scoring: the bank

As in Mixed Results and Bits and Pieces (the designer's proposal). Each game starts with `BANK` ($10, every level). A
turn costs `COST_TURN` ($1), a quarter or a half alike (so each new side costs $1, and all four still cost $3), every
turn, a side seen before too; turns after the game ends are free. A swipe is one move however far it goes, charged by
where it lands: $1 on another side, $0 full circle on the same one. The
first mark in a cell is free; any change after that costs `COST_CHANGE` ($1): another size, clearing it, or dragging
its planet to a blank cell (one change, wherever it goes) (`pzl.marks`: -1 never marked, 0 cleared, 1–3 a planet; `pzl.turns`, `pzl.changes`). Clear All (toolbar, after
Back; `clearAll`) clears every planet on the map at `COST_CHANGE` each, as by hand, after a prompt that names the price
("Clear 3 planets — $3?" / No; the designer's call: a convenience, not a loophole). The scoreboard: the level's
stats, led by its difficulty (solved M/N, N the plays; average and best balance; the best only from games solved), then
BANK − COST = BALANCE (`Money.svelte`; the balance red below zero). The digits roll (`Roller.svelte`, after Leap of Fate's), by the number's size: down as it
shrinks, so up below zero. On a phone too: `Roller Digit.svelte` moves its strip by requestAnimationFrame, with no mask, because on a Pixel 6a, over a turn every 0.62 s, late frames were
29% with NumberFlow, 42% with a Web Animation on the compositor (mask and glow hardly mattered), 8% by requestAnimationFrame, 1.7% without its mask, against 1% with no rolling. Any
animation on the compositor during a turn seems to do it (the arrows' press scale and hover fade did too). A win scores the balance,
which may be negative ("…but you shifted into the red"). A give-up counts as a play scoring $0, or the balance if lower,
so it never beats breaking even. The stats' row is the map's width, or wider, centred, when the gap between stats would otherwise close up ("Quite Hard" does that). On a touch screen its labels and stats are larger (12 and 16 px, against 10 and 14), in a wider row (410 px) with tighter letter spacing, the board staying put. No board size shown: the board shows it. The sides seen are still recorded
(`pzl.seen`) but not shown. The saves' key went to V2 with the bank (turn-based stats couldn't carry over).

**Par (on the back burner; measured before half turns, which make opposite sides one move apart, so the table is out of date):** the fewest quarter turns from South to see a set of sides that solves the puzzle
(0 to 3; any 3 turns see all four sides). Measured over 1,000 puzzles per level (Nov 2026), by the solver tier that
graded each puzzle; tier 3 and true uniqueness gave the same within a point:

| Level     | par 1 | par 2 | par 3 |
|-----------|-------|-------|-------|
| 4×4 Easy  | 25%   | 38%   | 37%   |
| 4×4 Hard  | 1%    | 33%   | 67%   |
| 5×5 Easy  | 15%   | 37%   | 48%   |
| 5×5 Hard  | 6%    | 35%   | 59%   |

None is solvable from South alone. As a golf score par is weak (looking at every side is never more than 2 over); the
idea left open was showing it up front as the challenge ("par 1: two sides are enough"). 4–190 ms per puzzle to compute.

## Daily

Home offers Daily and Binge, the names and the idea as in Threelogy and Pentagramma. Binge is the game as it was, every
level and Play new. Daily is a puzzle a day at each of the six levels (the designer's call: all six, each its own
button, in place of one Start), one try at each, the same for everyone with that date.

- **The day** is the player's own date (`dayOf`), as in the other daily games, so it turns over at their midnight. There's
  no server: it works offline, and it trusts the device's clock.
- **The board** (`dailyPuzzle` in `logic.js`): the live levels run the normal generator on numbers seeded by the date and
  level (`seeded`). So a change to the generator or to `RULES` changes the puzzles of every day to come, and a test pins
  one day's board to catch that. Quite Hard's boards are the ready-made pool, which random draws didn't suit: the same
  board and orientation came back within weeks. The days walk through the pool instead, a new orientation each pass, so a
  board comes back only after the whole pool: in a year, turned or mirrored, and exactly as it was in 8. Adding to the
  pool (`make-puzzles.js`) changes the boards of the days to come, since the walk goes by its size, and a player partway
  through that day's game keeps the board in their save. Binge's Quite Hard draws from the
  same pool, so it can deal a board the daily also uses. The live levels can repeat by chance: measured over a year, 4×4
  Easy once exactly and 6 times counting turned or mirrored boards, 5×5 Easy 3 times counting those, the others none.
- **The launcher** shows the date and, in place of the pills and Start, six buttons, a row for each board size, each as
  wide as what it says, as in Binge (the designer's call). A tap starts that level. Each is the level's difficulty over
  how its daily stands: nothing yet, "resume", the score, or "gave up"; the last two look the same, lavender (the
  designer's call). A finished one reopens its board to look at. Gold fill shows only on a hover or tap: unlike Binge's
  pills, which select (`ss.picked`, kept with the sound settings), these are buttons that act, so no last selection is
  kept (the designer's call, after trying it). A gold tint for finished was tried against the lavender and came out a
  muddy brown, too near the gold outlines. Share comes under them once one is finished. The time till the next puzzles
  (`Countdown.svelte`) is below. It goes through the launcher, rather than straight from Home, for the economy paragraph.
  The note "Six new puzzles a day, the same for everyone. One try at each." went to make room for Share (the designer's
  call), so the game no longer says it anywhere.
- **Share** copies a text card to the clipboard (`shareCard` in `logic.js`, `copyText` in `utils.js`), the designer's idea:
  the game's name, the date, a line for each finished game (the score, turns and second guesses, or "gave up"; given-up
  ones stay on, or the card would flatter), and `GAME_URL`. A game under way isn't on it, as its score could still change.
  The button says "Copied" or "Copy failed" for `SHARED_MS`. The copy goes in the click itself (`onPress` on
  `Text Button.svelte`), since `onClick` comes later, after the button springs back, and browsers can refuse the clipboard
  by then; `onClick` still makes up for a press that slips off the shrinking button, which gets no click. `navigator.clipboard`
  is refused in a frame of another origin with no rights given, so `copyText` falls back on a selection and
  `execCommand`: that worked in Chrome in such a frame; not yet tried on itch.io itself or on an iPhone.
- **The game** is the same, bank and all, and the scoreboard leads with the difficulty, as in Binge. At the end, the
  countdown takes Play new's place; once midnight has passed, Play new comes back and deals that level's new day's.
  There's no replay: the player knows the answer.
- **The saves**: each level's daily has its own (`APP_STATE • daily <level id>`), stats and puzzle, with `pzl.day`, so the
  stats compare like with like and stay apart from Binge's. Unlike a Binge game, a finished one is kept till its day is
  out. `ss.daily` is Home's choice, `ss.level` the level last played in either, and `ss.slot` the save now loaded. A game
  begun and not finished by the time that level's daily is next opened counts as given up (`closeOldDaily`), once, so
  waiting for midnight is no way out of a bad game (the designer's call); one still open at midnight can be finished.
- `ss.now` is the clock, set each second from `+page.svelte`; `today()` follows it.

## Quite Hard

The designer's aim was a harder puzzle, not a bigger one. A 6×6 board was tried and dropped: it played as just more
cells (6–8 planets in 36). The solver's tiers can't go higher: of about 130,000 random boards, none with a unique answer
needed more than tier 3, so combining a lane's two views adds nothing. Quite Hard is picked from within tier 3 (`fits`
in `logic.js`): a board that takes all four sides, whichever is left out (`needsAllSides`), and at least `DEEP` (4)
rounds of reasoning (`depth`: each round uses only what earlier ones settled, so turning or mirroring a board doesn't
change it). 5×5 Not Easy, by contrast, was about 85% tier 2 when measured. Whether depth is what a player feels as hard
is the designer's judgement from play, not something measured.

Such boards are too rare to generate while the player waits (about 1 s each for 4×4, 13 s for 5×5, on a desktop), so
they ship ready-made: `src/puzzles.js` (365 for each size, a year of dailies, none another turned or mirrored), made by
`scripts/make-puzzles.js`, and turned and mirrored at random by `generate`. The other levels are generated live.

## Files

- `src/logic.js`: the prototype's rules, solver tiers and generator (`generate`, `tierOf`, `elevation`), plus Quite
  Hard's grading and ready-made boards, and the daily's dates and boards, tested in `src/logic.test.js` (`npm test`).
- `scripts/make-puzzles.js`: `node scripts/make-puzzles.js 4expert=365 5expert=365` tops those levels up in
  `src/puzzles.js`, keeping what's there, on most of the cores at low priority (the last 335 boards at 5×5 took 36
  minutes on 5 workers), and skips a board that's another turned or mirrored. The dev server reloads the page when it
  saves, as each level is done.
- `src/shared.svelte.js`: the store `ss`, per-level saves (`APP_STATE • <level id>`: stats and the puzzle), turning
  (`turnBy`, `spinTo`, `ss.angle`, `sideAt`), selecting and marking (`select`, `mark`; a match ends the game), the budget (`cost`, `balance`), reveal, the daily's day (`today`, `dailyGame`, `closeOldDaily`), Back (`goBack`). `pzl.step` is the net count of clockwise quarter turns.
- `src/sfx.js`: the sound effects, synthesized (see Sounds); `src/sound.svelte.js`: the music (howler) and the switches.
- `src/const.js`: title, levels, sizes, sides, swipe and turn timing, the bank and costs, prompts.
- `scripts/build-itch.js`: `npm run build:itch`, a static build without the PWA parts, zipped for itch.io.
- `scripts/cover.html`: the itch.io cover, 630 × 500: the board seen from low down, under the title. The camera is in line
  with one lane and at the planets' height, so that lane's planets are concentric and the board stays square with the
  picture (the designer's calls: the game's even rings, a level gold edge). Its `#embed` layout is the Embed BG, 640 ×
  360 (the only size that has worked on itch, in the designer's experience): the emblem's dark disc behind itch's central
  Run Game button, the planets in the outer lanes, clear of it. Its `#wide` layout is the Wide Cover, 840 × 360 (21:9),
  with no title, as itch's form says it puts the title or logo over promo modules. Its `#social` layout is the social media image, 1200 × 630, with the title, since a link preview has no
  overlay. `scripts/logo.html` is the logo, 1000 × 300 on transparency: cream letters on a dark outline, as itch wants it
  legible on white and black. `scripts/tile.html` is the page's background, a seamless tile, 1024 × 1024: the game's sky on
  a flat base, its nebulae fractal noise that wraps. `scripts/rules.html` is the rules graphic for the page's description,
  900 × 600, in the format of Hexodus's: its wording states the difficulties' names and the price of a turn, so change it
  with the game. `scripts/rules-2.html` is its second version, Home's rules with their planet bullets, 900 wide (twice
  450) and as tall as they make it. `sh scripts/render-cover.sh` writes the stills to `itch/`: `cover.png`,
  `embed-bg.png`, `social.png`, `logo.png`, `tile.png`, `rules.png`, `rules-2.png`. `node scripts/render-screenshots.mjs` writes `itch/screenshots/`, five shots of the real game, with the dev server
  running; the puzzle is random, dealt again (up to 30 times) till the new puzzle's tray shows every size, a ring, no empty lane and no two lanes alike (the designer asked for more variety in the lineup); Home's shot waits till the emblem's three planets are all in sight, and the win's till its swell is over (mid-swell, its wave left one giant larger than another); so look at them. `node scripts/render-resume-gif.mjs` writes `itch/screenshots/1-resume.gif`: the first shot's view, then Back and the flip of Resume, the launcher kept out of the picture (the designer's call), looping, from the real game on a clock of its own (one frame per tick, as a screenshot is too slow to keep up), with a deal that shows an eclipse at 90°; also random, and its size varies with the deal. `node scripts/render-cover-gif.mjs [cover|embed|wide]` writes `itch/cover.gif`, `itch/embed-bg.gif` or `itch/wide-cover.gif`: a
  hold on that view, then one full turn (needs ffmpeg). GIFs work on itch, in the designer's experience. The settings are
  set to come in under 3 MB, itch's limit on GIFs by forum reports (no official figure found; kept under 3.0
  million bytes, in case it means a million). They're dithered (Bayer, which leaves what
  holds still unchanged from frame to frame): the vector planets' smooth gradients banded into rings without it, as the
  Recraft images' texture hadn't.

## License

The code is MIT (`LICENSE`, the designer's choice). `NOTICE.md` lists what that doesn't cover: the art and the logo (all
rights reserved), the music, the fonts (OFL, its texts in `src/lib/fonts`) and the libraries in the
client bundle (howler, Svelte, SvelteKit, clsx). `static/NOTICE.md` is a copy of it, so that it ships with the game (MIT
asks for the libraries' notices in every copy, and minifying strips them): change the two together, and add any new
runtime library. The music's license (Soundimage: CC BY 4.0 with one restriction, not sublicensable) requires its credit
in the game itself, so the launcher's line can't simply go.

Not on record: the music's source. (The sound effects are now the game's own code, `src/sfx.js`; the template's sprite,
whose source was never known either, is gone.) The credit to Eric
Matyas was taken from this file's note on Unmix's track, but `f6c4696` replaced that track with one shared with DLMPY,
Forever Contagion, Now You See Me, Parasite, Total Contagion and ZKT, none of which names a source; it's unconfirmed.
