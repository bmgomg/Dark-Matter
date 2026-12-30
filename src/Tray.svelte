<script>
	import { HOLD_MS, MAP, R, SIDES, SIZE_DEPTH, SWIPE_PX } from './const';
	import { elevation } from './logic';
	import Icon from './Icon.svelte';
	import Planet from './Planet.svelte';
	import { sideAt, spinTo, ss, stopTurning, turnBy, turnHalf } from './shared.svelte';
	import { sfx } from './sound.svelte';
	import { hovering } from './utils';

	// The view from the player's seat, edge-on: each lane seen along its line of sight, the planets centred on it, a
	// bigger one behind showing around the ones in front of it, like an annular eclipse. Swiping it turns the board:
	// the planets slide along with the finger and off the tray's end, all at one speed, so no depth shows. The next
	// side's lineup slides in from the other end only once a turn is made (released, and counted), so a drag can't
	// peek at it and come back.

	const H = 96;
	// where a large planet's bottom comes: the old floor line, which the separator below is spaced from
	const BOTTOM = 86;
	const HALF = MAP / 2;

	const pzl = $derived(ss.pzl);
	const N = $derived(pzl.N);
	const lane = $derived(MAP / N);
	// the line of sight, through every planet's centre: as low as a large planet allows
	const AXIS = $derived(BOTTOM - (R[3] / 100) * lane);
	const side = $derived(sideAt(pzl.step * 90));
	// a turn under way to another side, after a release or a tap: it counts, so the next lineup may come in
	const turning = $derived(ss.target !== undefined && ss.target !== pzl.step);

	const mod4 = (k) => ((k % 4) + 4) % 4;

	// the lineup a side shows, shifted along the tray by dx; the keys go by side, so a lineup that slid in keeps its
	// elements as it lands (new ones can paint a frame late: on Comet, a blink); tag tells an incoming lineup from the
	// outgoing one on a drag that's come full circle, the one case where both show the same side
	const lineup = (s, dx, tag = '') => {
		const out = [];

		elevation(pzl.sol, s).forEach((visible, c) => {
			const x = -HALF + (c + 0.5) * lane + dx;

			// back to front, so the nearer ones are drawn over the ones behind them; a new puzzle's grow from their centres
			for (let k = visible.length - 1; k >= 0; k--) {
				const v = visible[k];
				const r = (R[v] / 100) * lane * (1 - ss.rise);
				out.push({ id: `${tag}${s}-${c}-${k}`, x, r, v, y: AXIS });
			}
		});

		return out;
	};

	// This side's lineup moves along with the board, off the tray's end as it turns away. Turning clockwise (a swipe to
	// the left) takes it off to the left. Once a turn to another side is made, that side's lineup slides in from the
	// other end, from off the tray all the way in, arriving as the turn ends. It sets off only once the old lineup is
	// LAG of the way out, as after a swipe let go of partway: a tap's turn starts from rest, and without the wait the
	// new lineup would chase the old one in.
	const LAG = 0.4;

	const planets = $derived.by(() => {
		const q = ss.angle / 90;
		const out = lineup(mod4(pzl.step), -(q - pzl.step) * SWIPE_PX);

		if (turning) {
			const span = ss.target - pzl.step;
			// how far through the whole turn the board is, and was when the turn was made
			const done = (q - pzl.step) / span;
			// (past 1 if it was dragged beyond the side it's settling on: it comes back to it, and the lineup still slides in)
			const start = Math.max(LAG, (ss.turnFrom / 90 - pzl.step) / span);
			const k = start === 1 ? 1 : Math.min(1, Math.max(0, (done - start) / (1 - start)));
			const next = mod4(ss.target);
			out.push(...lineup(next, Math.sign(span) * (1 - k) * SWIPE_PX, next === mod4(pzl.step) ? 'in' : ''));
		}

		return out;
	});

	// Coming to a game, or a new one after Play new (ss.falling), the lineup starts above the map's gold edge, on one line with the planets hovering
	// there and in front of them, and falls into the tray as the map flips flat: it moves as if it stood on the map's
	// plane, a row nearer than the map's front one. Its sizes go by the map's front edge, not that far out: large enough
	// to cover a planet of the same size on the map, with no rim of it showing, while two giants side by side stay apart.

	// the map's centre from the tray's top: half the height of Board.svelte's board, which is right above
	const MAP_Y = -175;

	const lined = $derived.by(() => {
		if (!ss.falling) {
			return planets;
		}

		const grown = 1 + (hovering(0, HALF, lane, ss.flip).k - 1) * SIZE_DEPTH;

		return planets.map((p) => {
			const { x, y } = hovering(p.x, p.y - MAP_Y, lane, ss.flip);
			return { ...p, x, y: y + MAP_Y, r: p.r * grown };
		});
	});

	// a drag along the tray turns the board with it; a flick goes on to the next quarter, a slow drag settles on the nearest
	let drag = null;

	// a counted turn plays out first: a drag can't catch the board mid-turn; nor can one start while the map is flipping
	const onPointerDown = (e) => {
		if (drag || !pzl || turning || ss.flip || e.target.closest('button')) {
			return;
		}

		stopTurning();
		e.currentTarget.setPointerCapture(e.pointerId);
		drag = { x0: e.clientX, a0: ss.angle, near: Math.round(ss.angle / 90), moved: false, last: [[e.clientX, performance.now()]] };
	};

	const onPointerMove = (e) => {
		if (!drag) {
			return;
		}

		const dx = (e.clientX - drag.x0) / ss.scale;

		if (!drag.moved && Math.abs(dx) > 6) {
			drag.moved = true;
		}

		if (drag.moved) {
			ss.angle = drag.a0 - (dx * 90) / SWIPE_PX;
			drag.last = [...drag.last.slice(-4), [e.clientX, performance.now()]];

			// a tick as it passes halfway to a side, where a slow release would settle on that side instead
			const near = Math.round(ss.angle / 90);

			if (near !== drag.near) {
				drag.near = near;
				sfx.tick();
			}
		}
	};

	const onPointerUp = () => {
		if (!drag) {
			return;
		}

		const { moved, last } = drag;
		drag = null;

		if (!moved) {
			spinTo(Math.round(ss.angle / 90));
			return;
		}

		const [[x0, t0], [x1, t1]] = [last[0], last.at(-1)];
		const v = (x1 - x0) / ss.scale / Math.max(1, t1 - t0);
		const q = ss.angle / 90;

		spinTo(Math.abs(v) > 0.3 ? (v > 0 ? Math.floor(q) : Math.ceil(q)) : Math.round(q));
	};

	// An arrow tapped turns the board a quarter, on the click, at release. Held, it turns it a half as soon as the hold
	// is long enough, and the click that follows the release is let go. A click from the keyboard (no detail) is always a
	// tap: a hold released off the arrow leaves no click behind to clear `held`.
	let holding;
	let held = false;

	const onArrowDown = (e, dir) => {
		held = false;
		clearTimeout(holding);

		if (e.button === 0) {
			holding = setTimeout(() => {
				held = true;
				turnHalf(dir);
			}, HOLD_MS);
		}
	};

	const onArrowEnd = () => clearTimeout(holding);

	const onArrowClick = (e, dir) => {
		if (held && e.detail) {
			held = false;
		} else {
			turnBy(dir);
		}
	};
</script>

<div
	class="tray"
	role="slider"
	tabindex="-1"
	aria-label="The board edge-on, from the {SIDES[side]}. Swipe to turn the board."
	aria-valuenow={side}
	onpointerdown={onPointerDown}
	onpointermove={onPointerMove}
	onpointerup={onPointerUp}
	onpointercancel={onPointerUp}
>
	<svg viewBox="-225 0 450 {H}" class:falling={ss.falling} aria-hidden="true">
		<defs>
			<!-- a faint glow along the line of sight -->
			<radialGradient id="sight">
				<stop offset="0" stop-color="#ffcf7a" stop-opacity="0.16" />
				<stop offset="0.6" stop-color="#b06bff" stop-opacity="0.06" />
				<stop offset="1" stop-color="#b06bff" stop-opacity="0" />
			</radialGradient>
			<!-- the planets show only within the tray's ends -->
			<clipPath id="on-tray">
				<rect x={-HALF - 14} y="-40" width={MAP + 28} height={H + 80} />
			</clipPath>
		</defs>

		<ellipse cx="0" cy={AXIS} rx={HALF + 40} ry="44" fill="url(#sight)" />

		<g clip-path={ss.falling ? null : 'url(#on-tray)'}>
			{#each lined as p (p.id)}
				<Planet x={p.x} y={p.y} r={p.r} size={p.v} />
			{/each}
		</g>
	</svg>

	<!-- as a swipe that way: the left one turns the board clockwise, the right one counterclockwise -->
	<button
		class="turn left"
		style:margin-top="{AXIS - 22}px"
		aria-label="Turn the board clockwise. Hold to turn it halfway round."
		aria-keyshortcuts="ArrowLeft"
		onpointerdown={(e) => onArrowDown(e, 1)}
		onpointerup={onArrowEnd}
		onpointerleave={onArrowEnd}
		onpointercancel={onArrowEnd}
		onclick={(e) => onArrowClick(e, 1)}
	>
		<Icon name="left" />
	</button>
	<button
		class="turn right"
		style:margin-top="{AXIS - 22}px"
		aria-label="Turn the board counterclockwise. Hold to turn it halfway round."
		aria-keyshortcuts="ArrowRight"
		onpointerdown={(e) => onArrowDown(e, -1)}
		onpointerup={onArrowEnd}
		onpointerleave={onArrowEnd}
		onpointercancel={onArrowEnd}
		onclick={(e) => onArrowClick(e, -1)}
	>
		<Icon name="right" />
	</button>
</div>

<style>
	.tray {
		display: grid;
		width: 450px;
		height: 96px;
		touch-action: none;
		cursor: grab;
		outline: none;
	}

	.tray:active {
		cursor: grabbing;
	}

	.tray > svg {
		grid-area: 1/1;
		width: 450px;
		height: 96px;
		overflow: visible;
	}

	/* positioned, to come over the map and the planets hovering there, which are */
	.tray > svg.falling {
		position: relative;
	}

	/* No easing scale on press: on a phone (measured on a Pixel 6a) it made a good third of the turn's frames miss their
	   time, nearly all of them at its start, which is the moment it plays. A layer of its own for the button didn't help.
	   Nor any hover on a touch screen: it stays on the arrow last tapped, so tapping the other one faded both, as the turn
	   began, with the same result. */
	.turn {
		grid-area: 1/1;
		align-self: start;
		width: 44px;
		height: 44px;
		padding: 0;
		border: none;
		background: none;
		color: #d8d2ff;
		opacity: 0.8;
		cursor: pointer;
		display: grid;
		place-items: center;
		transition: opacity 0.15s;
		-webkit-tap-highlight-color: transparent;
	}

	@media (hover: hover) {
		.turn:hover {
			opacity: 1;
		}
	}

	.turn.left {
		justify-self: start;
		margin-left: 2px;
	}

	.turn.right {
		justify-self: end;
		margin-right: 2px;
	}
</style>
