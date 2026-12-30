import {
	APP_STATE,
	BANK,
	CELL_DELAY_MS,
	FLIP_MS,
	FLIP_PAUSE_MS,
	GROW_GAP_MS,
	HALF_TURN_MS,
	LEVELS,
	MSG_AVERAGE_IMPROVED,
	MSG_BEST_SCORE,
	MSG_BROKE,
	MSG_REVEALED,
	MSG_WON,
	PAGE_SLIDE_MS,
	PROMPT_PLAY_NEW,
	TAP_TURN_MS,
	TURN_MS
} from './const';
import { costOf, dailyPuzzle, dayOf, generate } from './logic';
import { _sound, sfx } from './sound.svelte';

// the side facing the player at a board angle, 0..3 (South, East, North, West)
export const sideAt = (deg) => ((Math.round(deg / 90) % 4) + 4) % 4;

export const newStats = () => ({ plays: 0, solved: 0, total: 0, best: 0 });

// pzl: the puzzle under way, per level: { N, diff, sol, marks, step, turns, changes, seen, over, day }
//   marks: -1 never marked, 0 cleared (both blank, which counts as empty), 1..3 a planet
//   turns, changes: what the game has cost so far, in turns and changes of mind
//   step: quarter turns clockwise so far, net (the board's angle at rest is step × 90°)
//   over: 'won' or 'revealed'
//   day: the daily's only: the date it's the puzzle of
// daily: Home's choice, Daily or Binge; picked: the level last picked on Binge's launcher, kept between sessions
// level: the level last played, in either; slot: the save now loaded, which is the level's, or its daily's
// now: the clock, to the second, for what goes by the time of day
// angle: the board's angle on screen, in degrees clockwise; between steps while it turns
// rise: 1 while the tray's planets are still to grow in (a new puzzle), easing to 0
// sel: the cell being marked, [i, j], while the palette is up
// drag: the cell whose planet is being dragged, [i, j], while it is
// cursor: the keyboard's cell, [i, j]; cursorOn: while it shows, which only keyboard use brings about
// flip: how far the map is tilted away for a new puzzle, 0 flat to 1 edge-on
// stand: while a game coming back flips flat, its planets standing up off the map, on its edge at first
// falling: while a game comes in, till its map is flat, the tray's planets coming down from above the map's edge
// launcher: while the launcher is up in place of a game; it is from the start, waiting on Home's right, so Home's Daily or
// Binge slides the page in with it already there
export const ss = $state({
	home: true,
	launcher: true,
	scale: 1,
	stats: newStats(),
	now: Date.now(),
	angle: 0,
	rise: 0,
	flip: 0
});

const keyOf = (slot) => `${APP_STATE} • ${slot}`;
const appKey = () => keyOf(ss.slot);
const dailySlot = (id) => `daily ${id}`;

// whether a puzzle has been begun: a turn made or a cell marked
export const begun = (pzl) => pzl.turns > 0 || pzl.marks.some((row) => row.some((v) => v !== -1));

// whether a level has a game under way, begun and not finished
export const inProgress = (id) => {
	try {
		const pzl = JSON.parse(localStorage.getItem(keyOf(id)))?.pzl;
		return !!pzl && !pzl.over && begun(pzl);
	} catch {
		return false;
	}
};

// today, by the clock, so what reads it moves on at midnight
export const today = () => dayOf(ss.now);

// a level's daily game for a day: begun or not, finished or not, or null if it hasn't been dealt
export const dailyGame = (id, day) => {
	try {
		const pzl = JSON.parse(localStorage.getItem(keyOf(dailySlot(id))))?.pzl;
		return pzl?.day === day ? pzl : null;
	} catch {
		return null;
	}
};

export const _log = (value) => console.log($state.snapshot(value));

export const level = () => LEVELS.find((l) => l.id === ss.level);

export const isOver = () => !!ss.pzl?.over;

// what the game has cost so far, and what's left of the bank
export const cost = () => (ss.pzl ? costOf(ss.pzl) : 0);
export const balance = () => BANK - cost();

export const persistCommon = () => {
	const json = JSON.stringify({ sfx: _sound.sfx, music: _sound.music, picked: ss.picked });
	localStorage.setItem(APP_STATE, json);
};

export const loadCommon = () => {
	const job = JSON.parse(localStorage.getItem(APP_STATE));

	if (job) {
		_sound.sfx = job.sfx;
		_sound.music = job.music;
		ss.picked = job.picked;
	}
};

export const persist = () => {
	const json = JSON.stringify({ stats: ss.stats, pzl: ss.pzl });
	localStorage.setItem(appKey(), json);
};

// reduced motion: turns and risings jump straight to their end
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// out: for what's already moving (a swipe settling); a tap on an arrow turns at an even pace
const easeOut = (k) => 1 - (1 - k) ** 3;
const linear = (k) => k;

// one animation at a time per value: a new one cancels the old
const tweens = {};

const tween = (key, to, ms, done, ease = easeOut) => {
	cancelAnimationFrame(tweens[key]);

	const from = ss[key];

	if (still() || from === to) {
		ss[key] = to;
		done?.();
		return;
	}

	// The clock starts on the first frame, not now. A frame's time is when it began, which can be before now (a tap is
	// handled inside the frame), so timing from now would start a little behind 0, more so on a slow phone: the value
	// would jump back, then rush to catch up. It also leaves whatever the first frame had to do out of the time.
	let t0;

	const tick = (t) => {
		t0 ??= t;

		const k = Math.min(1, (t - t0) / ms);
		ss[key] = from + (to - from) * ease(k);

		if (k < 1) {
			tweens[key] = requestAnimationFrame(tick);
		} else {
			delete tweens[key];
			done?.();
		}
	};

	tweens[key] = requestAnimationFrame(tick);
};

// A turn to another side plays out, and is charged as it lands. Nothing can call it off once it's begun: the next side
// starts sliding in on the tray, so calling it off would be a free look.
const turnUnderWay = () => ss.target !== undefined && ss.target !== ss.pzl?.step;

export const stopTurning = () => {
	cancelAnimationFrame(tweens.angle);
	delete tweens.angle;
	delete ss.target;
	delete ss.turnFrom;
};

// what's waiting its moment: the map flipping back from edge-on
let pending;

// whatever a flip was about to do, it won't
const stopFlip = () => {
	clearTimeout(pending);
	cancelAnimationFrame(tweens.flip);
	cancelAnimationFrame(tweens.rise);
	delete tweens.flip;
	delete tweens.rise;
};

// the board comes to rest on a quarter turn: count the turns it took and the side now in view
const onSettled = () => {
	const pzl = ss.pzl;
	const step = Math.round(ss.angle / 90);

	ss.angle = step * 90;
	delete ss.target;
	delete ss.turnFrom;

	if (!pzl || step === pzl.step) {
		return;
	}

	// after the game, the board still turns, to look the sky over, but the turns no longer count
	if (pzl.over) {
		pzl.step = step;
		persist();
		return;
	}

	// one move, however far it went (a long drag shows nothing on the way), and free if it's come full circle
	if (sideAt(step * 90) !== sideAt(pzl.step * 90)) {
		pzl.turns += 1;
		sfx.coin();
	}

	pzl.step = step;
	pzl.seen[sideAt(ss.angle)] = true;

	// the player knows how to turn the board now, whichever way they did it: the hint moves on, till the next session
	ss.swiped = true;

	persist();
};

// the board eases to rest on a quarter turn: quickly after a swipe, slowly and evenly after a tap;
// turnFrom: the angle it set off from, for the tray to slide the next lineup in over the whole of the turn
export const spinTo = (step, tapped = false, ms = tapped ? TAP_TURN_MS : TURN_MS) => {
	if (ss.target !== step && step !== ss.pzl?.step) {
		sfx.turn(ms, Math.sign(step * 90 - ss.angle) || 1, ms === HALF_TURN_MS);
	} else if (Math.abs(ss.angle - step * 90) > 1) {
		// a swipe let go short of a turn, easing back
		sfx.settle();
	}

	// released bang on the side it's turning to: a hair off it, so the next lineup, which slides in as the angle
	// closes, has some way to go
	if (ss.angle === step * 90 && step !== ss.pzl?.step) {
		ss.angle += 0.01;
	}

	ss.target = step;
	ss.turnFrom = ss.angle;
	tween('angle', step * 90, ms, onSettled, tapped ? linear : easeOut);
};

// an arrow or a key that can't turn the board now (it's turning, or flipping): a bump, to say so
const blocked = () => {
	if (ss.pzl) {
		sfx.bump();
	}
};

// a tap on an arrow, or ← →; dir 1: clockwise from above, so the east side comes round to the front (as a swipe to the left)
// (not while the map is flipping: a turn costs, and there would be nothing to see for it; nor over a turn under way)
export const turnBy = (dir) => {
	if (!ss.pzl || ss.flip || turnUnderWay()) {
		blocked();
		return;
	}

	spinTo((ss.target ?? Math.round(ss.angle / 90)) + dir, true);
};

// an arrow held, or ↑ ↓: straight to the opposite side, for the price of one turn; dir as turnBy's, the way it spins
export const turnHalf = (dir) => {
	if (!ss.pzl || ss.flip || turnUnderWay()) {
		blocked();
		return;
	}

	spinTo(ss.pzl.step + 2 * dir, true, HALF_TURN_MS);
};

// The map, edge-on with only its gold edge showing, flips back to flat, a pause after t0 (so a slow puzzle doesn't add
// to it). The tray's planets, above that edge, come down with it.
const flipBack = (t0, pause) => {
	clearTimeout(pending);
	pending = setTimeout(
		() => {
			sfx.flipBack(FLIP_MS);
			tween(
				'flip',
				0,
				FLIP_MS,
				() => {
					delete ss.stand;
					delete ss.falling;
				},
				linear
			);
		},
		Math.max(0, pause - (performance.now() - t0))
	);
};

// A new puzzle's planets grow in above the gold edge, wait after t0, and then the map flips back, pause after t0 or as
// soon as they're grown.
const growIn = (t0, wait, pause) => {
	clearTimeout(pending);
	pending = setTimeout(
		() => {
			sfx.rise();
			tween('rise', 0, FLIP_PAUSE_MS, () => flipBack(t0, pause));
		},
		Math.max(0, wait - (performance.now() - t0))
	);
};

// the latest new puzzle or game come to: one still waiting for its puzzle, when another begins, leaves off
let arrival;

// Play new: the solved map flips a quarter turn till it's edge-on, the next puzzle is made while it can't be seen, its
// planets grow in above the gold edge, and the new, empty map flips back as they fall into the tray, as at Start.
export const playNew = () => {
	const me = (arrival = {});

	stopFlip();
	sfx.flipAway(FLIP_MS);
	tween(
		'flip',
		1,
		FLIP_MS,
		async () => {
			const t0 = performance.now();
			await newPuzzle();

			// the player may have left and come to a game meanwhile
			if (arrival !== me) {
				return;
			}

			ss.falling = true;
			growIn(t0, 0, FLIP_PAUSE_MS);
		},
		linear
	);
};

// Coming to the game page: the map starts edge-on and flips back, as in the second half of Play new. Its pause starts as
// the page starts sliding in, so it's seen for all of it. For a new puzzle, unless one was dealt earlier and never touched,
// which is still new to the player: the launcher offers it under Start. For a game resumed (or a finished daily reopened),
// its planets stand on the gold edge, and go to their cells as the map comes flat. The tray's planets start on the gold
// edge too, and fall into the tray meanwhile: a resumed game's come in with the page, a new puzzle's grow in there once
// the page is in.
const arriveEdgeOn = async (resumed) => {
	const t0 = performance.now();
	const pause = PAGE_SLIDE_MS + FLIP_PAUSE_MS;
	const me = (arrival = {});

	stopFlip();
	ss.flip = 1;
	ss.falling = true;

	if (resumed) {
		ss.rise = 0;
		ss.stand = true;
		flipBack(t0, pause);
		return;
	}

	ss.rise = 1;
	delete ss.stand;

	if (!ss.pzl || ss.pzl.over) {
		await newPuzzle();

		// the player may have left and come to a game again meanwhile, which has its own arrival
		if (arrival !== me) {
			return;
		}
	}

	growIn(t0, PAGE_SLIDE_MS, pause);
};

// the new planets stay unseen till they grow in (growIn)
export const newPuzzle = async () => {
	const { N, diff } = level();
	const day = ss.daily ? dayOf() : undefined;
	const { slot } = ss;

	ss.generating = true;
	delete ss.prompt;
	delete ss.message;

	const sol = await (day ? dailyPuzzle(day, N, diff) : generate(N, diff));

	// the player may have gone to another level meanwhile
	if (slot !== ss.slot) {
		return;
	}

	delete ss.generating;
	delete ss.sel;
	delete ss.cursor;
	delete ss.cursorOn;
	stopTurning();

	ss.angle = 0;
	ss.pzl = {
		N,
		diff,
		sol,
		marks: Array.from({ length: N }, () => Array(N).fill(-1)),
		step: 0,
		turns: 0,
		changes: 0,
		seen: [true, false, false, false],
		...(day && { day })
	};

	ss.rise = 1;
	persist();
};

// a game given up scores no more than breaking even: $0, or the balance if it's below that
const countGiveUp = () => {
	ss.stats.plays += 1;
	ss.stats.total += Math.min(0, balance());
};

// The daily's game is for its day. Once that's past it goes, and one begun and left unfinished counts as given up, so
// waiting for midnight is no way out of a bad game. (A game still open at midnight can be finished, if the player stays
// with it.)
const closeOldDaily = () => {
	if (!ss.pzl || ss.pzl.day === dayOf()) {
		return;
	}

	if (!ss.pzl.over && begun(ss.pzl)) {
		countGiveUp();
	}

	delete ss.pzl;
	delete ss.prompt;
	delete ss.message;
	delete ss.sel;
	delete ss.cursor;
	stopTurning();
	persist();
};

// A level's saved game goes on unless it was finished; each level keeps its own stats. The daily's stays once finished,
// to look at, till the day is out.
export const onPlay = (id) => {
	const slot = ss.daily ? dailySlot(id) : id;
	const changed = slot !== ss.slot;

	if (changed) {
		ss.slot = slot;
		ss.level = id;
		delete ss.pzl;
		delete ss.prompt;
		delete ss.message;
		delete ss.sel;
		delete ss.drag;
		delete ss.cursor;

		const job = JSON.parse(localStorage.getItem(appKey()));
		ss.stats = job?.stats ?? newStats();

		if (job?.pzl && (ss.daily || !job.pzl.over)) {
			ss.pzl = job.pzl;
			ss.angle = job.pzl.step * 90;
		}
	}

	if (ss.daily) {
		closeOldDaily();
	}

	const resumed = !!ss.pzl && (ss.pzl.over ? !!ss.daily : begun(ss.pzl));

	if (resumed && ss.pzl.over) {
		ss.prompt = PROMPT_PLAY_NEW;
	}

	arriveEdgeOn(resumed);

	if (!_sound.musicPlayed) {
		_sound.playMusic();
	}

	delete ss.home;
};

// a tap on a cell picks it for marking and brings up the palette; a tap on it again puts the palette away
export const select = (i, j) => {
	if (!ss.pzl || ss.pzl.over || ss.flip) {
		return;
	}

	ss.cursor = [i, j];

	if (ss.sel?.[0] === i && ss.sel?.[1] === j) {
		sfx.deselect();
		delete ss.sel;
	} else {
		sfx.select();
		ss.sel = [i, j];
	}
};

// the selected cell let go; quiet when what let it go has a sound of its own (a button pressed)
export const deselect = (quiet = false) => {
	if (ss.sel && !quiet) {
		sfx.deselect();
	}

	delete ss.sel;
};

// The board as the keyboard plays it: the map is one Tab stop, with a cursor on one of its cells. It remembers its cell
// (a tap moves it too), and it starts in the corner at the screen's top left. It's for the keyboard only: it shows when
// the keyboard brings focus to the map or moves it, and goes when the focus goes or a pointer comes down on the map.
// The cursor's cell turns with the board, but it moves by the screen: up is up, however the board has turned.
const canPlay = () => ss.pzl && !ss.pzl.over && !ss.flip && !ss.prompt;

export const showCursor = () => {
	if (!canPlay()) {
		return;
	}

	if (!ss.cursorOn) {
		sfx.tick();
	}

	if (ss.sel) {
		ss.cursor = ss.sel;
	} else if (!ss.cursor) {
		const far = ss.pzl.N - 1;
		ss.cursor = [
			[0, 0],
			[far, 0],
			[far, far],
			[0, far]
		][sideAt(ss.angle)];
	}

	ss.cursorOn = true;
};

export const hideCursor = () => delete ss.cursorOn;

// dx, dy: a cell's move on screen. The first key only shows the cursor, where it is. An open palette goes along.
export const moveCursor = (dx, dy) => {
	if (!canPlay()) {
		return;
	}

	if (!ss.cursorOn) {
		showCursor();
		return;
	}

	// the screen's move, turned back by the board's quarter turns (the one it's heading for, if it's turning)
	const [c, s] = [
		[1, 0],
		[0, 1],
		[-1, 0],
		[0, -1]
	][sideAt((ss.target ?? ss.angle / 90) * 90)];
	const limit = (v) => Math.max(0, Math.min(ss.pzl.N - 1, v));
	const i = limit(ss.cursor[0] - dx * s + dy * c);
	const j = limit(ss.cursor[1] + dx * c + dy * s);

	// against the map's edge, it can't go on
	if (i === ss.cursor[0] && j === ss.cursor[1]) {
		sfx.bump();
		return;
	}

	sfx.tick();
	ss.cursor = [i, j];

	if (ss.sel) {
		ss.sel = [i, j];
	}
};

// Enter or Space on the map: the cursor's cell, its palette up, or down
export const selectCursor = () => {
	if (canPlay() && ss.cursorOn) {
		select(...ss.cursor);
	}
};

// a key's mark, 0 to clear: on the selected cell, or else on the cursor's, straight off, at the same price
export const markCursor = (v) => {
	if (ss.sel) {
		mark(v);
	} else if (canPlay() && ss.cursorOn) {
		ss.sel = ss.cursor;
		mark(v);
		delete ss.sel;
	}
};

// the selected cell's mark: 1..3 a planet, -1 or 0 blank
export const selMark = () => (ss.sel && ss.pzl ? ss.pzl.marks[ss.sel[0]][ss.sel[1]] : -1);

// marks the selected cell with a planet (1..3) or clears it (0). The first mark in a cell is free; any change after
// that costs, a clearing too: a blank is an answer as well ("nothing here").
export const mark = (v) => {
	const pzl = ss.pzl;

	if (!pzl || pzl.over || !ss.sel) {
		return;
	}

	const [i, j] = ss.sel;
	const was = pzl.marks[i][j];

	// the same mark again, or clearing a blank cell, changes nothing
	if (v === was || (!v && was < 1)) {
		return;
	}

	pzl.marks[i][j] = v;
	delete ss.sel;

	if (was === -1) {
		sfx.place(v);
	} else {
		pzl.changes += 1;
		sfx.change(v);
	}

	if (matches(pzl)) {
		win();
		return;
	}

	persist();
};

// Moving a planet by drag and drop (Board.svelte), by pointer only: one change of mind, so always COST_CHANGE, wherever
// it goes. Only with the board at rest (a turn under way, or one coming, calls a drag off) and only onto a blank cell.
export const canDrag = () => !!canPlay() && ss.angle === ss.pzl.step * 90;

// a planet picked up: its cell let go, the cursor put away
export const startDrag = (i, j) => {
	const v = ss.pzl.marks[i][j];

	delete ss.sel;
	delete ss.cursorOn;
	ss.drag = [i, j];
	sfx.lift(v);
};

// The planet dropped on cell `to` ([i, j], or null off the map). Onto another blank cell it moves there, its own cell
// left cleared, for COST_CHANGE; anywhere else it goes back, for nothing. Returns whether it moved.
export const endDrag = (to) => {
	const pzl = ss.pzl;
	const from = ss.drag;

	delete ss.drag;

	if (!pzl || !from || pzl.over) {
		return false;
	}

	const [i, j] = from;
	const v = pzl.marks[i][j];
	const here = to && to[0] === i && to[1] === j;

	if (!to || here || pzl.marks[to[0]][to[1]] > 0 || !canDrag()) {
		if (to && !here && pzl.marks[to[0]][to[1]] > 0) {
			sfx.bump();
		} else {
			sfx.putBack(v);
		}

		return false;
	}

	pzl.marks[to[0]][to[1]] = v;
	pzl.marks[i][j] = 0;
	pzl.changes += 1;
	ss.cursor = to;
	sfx.change(v);

	if (matches(pzl)) {
		win();
	} else {
		persist();
	}

	return true;
};

// the planets on the map
export const planetCount = () => (ss.pzl ? ss.pzl.marks.flat().filter((v) => v > 0).length : 0);

// Clear All: every planet on the map cleared, each a change of mind, as if cleared one by one
export const clearAll = () => {
	const pzl = ss.pzl;

	if (!pzl || pzl.over || !planetCount()) {
		return;
	}

	const { changes } = pzl;

	pzl.marks = pzl.marks.map((row) =>
		row.map((v) => {
			if (v > 0) {
				pzl.changes += 1;
				return 0;
			}

			return v;
		})
	);

	delete ss.sel;
	sfx.clearAll(pzl.changes - changes);

	if (matches(pzl)) {
		win();
		return;
	}

	persist();
};

// the map is the sky: every planet in place, the rest blank
const matches = (pzl) => pzl.sol.every((row, i) => row.every((v, j) => Math.max(0, pzl.marks[i][j]) === v));

export const avgScore = () => (ss.stats.plays ? ss.stats.total / ss.stats.plays : 0);

// The game ends the moment the map matches the sky: there's no Done to tap, and no telling which cells are off.
// It scores the balance left; the best is only from games solved.
const win = () => {
	const pzl = ss.pzl;
	const prevAvg = avgScore();
	const { stats } = ss;
	const score = balance();
	const hadBest = stats.solved > 0;

	stats.plays += 1;
	stats.solved += 1;
	stats.total += score;

	const best = !hadBest || score > stats.best;

	if (best) {
		stats.best = score;
	}

	pzl.over = 'won';

	ss.message =
		hadBest && best ? MSG_BEST_SCORE : stats.plays > 1 && avgScore() > prevAvg ? MSG_AVERAGE_IMPROVED : score < 0 ? MSG_BROKE : MSG_WON;

	// the fanfare, with a sparkle for a record, or a minor third for a win in the red
	sfx.win({ [MSG_BEST_SCORE]: 'best', [MSG_AVERAGE_IMPROVED]: 'average', [MSG_BROKE]: 'broke' }[ss.message]);
	gameOver();
};

// the game-over message holds the button's place for a while, then gives way to Play new
const gameOver = () => {
	delete ss.sel;
	delete ss.drag;
	delete ss.cursorOn;
	ss.prompt = PROMPT_PLAY_NEW;
	ss.overAt = Date.now();
	persist();
};

// gives up and shows the sky as it is (the map's planets change over, cell by cell). It counts as a play.
export const reveal = () => {
	const pzl = ss.pzl;

	if (!pzl || pzl.over) {
		return;
	}

	countGiveUp();

	// the map changes over to the sky cell by cell, as Board.svelte has it: each wrong planet shrinks away at its cell's
	// time, from the north-west corner, and each true one grows in GROW_GAP after
	const outs = [];
	const ins = [];

	pzl.sol.forEach((row, i) =>
		row.forEach((v, j) => {
			const m = Math.max(0, pzl.marks[i][j]);
			const at = ((i + j) * CELL_DELAY_MS) / 1000;

			if (m !== v) {
				if (m) {
					outs.push(at);
				}

				if (v) {
					ins.push([at + GROW_GAP_MS / 1000, v]);
				}
			}
		})
	);

	pzl.over = 'revealed';
	sfx.lost(outs, ins);
	ss.message = MSG_REVEALED;
	gameOver();
};

export const resetStats = () => {
	sfx.reset();
	ss.stats = newStats();
	persist();
};

// the card with the keyboard shortcuts (Keys on the toolbar, or ?)
export const toggleKeys = () => {
	sfx.card(!ss.keys);

	if (ss.keys) {
		delete ss.keys;
	} else {
		ss.keys = true;
	}
};

// the card put away by a tap elsewhere or a key
export const closeKeys = () => {
	if (ss.keys) {
		sfx.card(false);
		delete ss.keys;
	}
};

// a question below the tray (Give Up, Clear All, Reset Stats)
export const ask = (prompt) => {
	delete ss.sel;
	sfx.question();
	ss.prompt = prompt;
};

// Back: from a game to the launcher, from the launcher to Home
export const goBack = () => {
	sfx.slide(PAGE_SLIDE_MS, -1);

	if (ss.launcher) {
		ss.home = true;
		return;
	}

	delete ss.prompt;
	delete ss.sel;
	delete ss.drag;
	delete ss.cursorOn;

	// a turn under way lands at once, and is charged; any other motion is dropped
	const landing = turnUnderWay() ? ss.target : undefined;

	stopTurning();

	if (landing !== undefined) {
		ss.angle = landing * 90;
		onSettled();
	} else if (ss.pzl) {
		ss.angle = ss.pzl.step * 90;
	}

	ss.launcher = true;
};
