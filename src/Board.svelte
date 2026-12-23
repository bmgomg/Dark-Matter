<script>
	import { cubicOut } from 'svelte/easing';
	import { Tween } from 'svelte/motion';
	import { CELL_DELAY_MS, FLIP_PERSPECTIVE, GROW_GAP_MS, MAP, NAMES, PALETTE_AT_CELL, R, SIDES } from './const';
	import Picker from './Picker.svelte';
	import Planet from './Planet.svelte';
	import { canDrag, deselect, endDrag, hideCursor, isOver, select, showCursor, sideAt, ss, startDrag } from './shared.svelte';

	// The player's map, seen from above, the side they're viewing from at the bottom. It turns with the board,
	// following the swipe on the tray below; the planets on it stay upright, lit from the upper left.

	const HALF = MAP / 2;

	const pzl = $derived(ss.pzl);
	const N = $derived(pzl.N);
	const cell = $derived(MAP / N);
	const front = $derived(sideAt(ss.angle));
	const shown = $derived(pzl.over === 'revealed' ? pzl.sol : pzl.marks);
	// (a won game reopened celebrates once it's flat)
	const won = $derived(pzl.over === 'won' && !ss.stand);
	// the cell being marked, pulsing while the palette is up
	const sel = $derived(ss.sel ? ss.sel[0] * N + ss.sel[1] : -1);
	// the keyboard's cell, while it shows (shared.svelte.js); a selected cell has a look of its own
	const cursor = $derived(ss.cursorOn && ss.cursor ? ss.cursor[0] * N + ss.cursor[1] : -1);

	// a point of the map turned with the board, clockwise on screen (or, by -angle, a point on screen back onto the map)
	const turned = (x, y, deg = ss.angle) => {
		const t = (deg * Math.PI) / 180;
		const c = Math.cos(t);
		const s = Math.sin(t);
		return [x * c - y * s, x * s + y * c];
	};

	// a cell's center, row 0 the north row, column 0 the west column, before turning
	const center = (i, j) => [-HALF + (j + 0.5) * cell, -HALF + (i + 0.5) * cell];

	const cells = $derived(
		Array.from({ length: N * N }, (_, id) => {
			const i = Math.floor(id / N);
			const j = id % N;
			return { id, i, j };
		})
	);

	const marks = $derived.by(() => {
		const out = [];

		for (let i = 0; i < N; i++) {
			for (let j = 0; j < N; j++) {
				const v = shown[i][j];

				if (v > 0) {
					const [x, y] = turned(...center(i, j));
					out.push({ id: `${i}-${j}-${v}`, x, y, v, r: (R[v] / 100) * cell, delay: (i + j) * CELL_DELAY_MS });
				}
			}
		}

		return out;
	});

	// A game coming back (ss.stand): the planets, drawn apart from the tilted map, stay upright and follow their cells
	// through the flip, the same projection as the map's CSS transform, hovering over the plate as on the itch cover.
	// Edge-on, their centres are all on one line above the gold edge, and a lane's are concentric, as in the tray (so the
	// perspective's spread sideways fades out as the map nears edge-on), nearer ones larger and in front; flat, they're
	// where they are on the map, each over its shadow.
	const HOVER = 0.62;
	// how much of the perspective their sizes take (their places take it all): in full, a medium in the front row came out
	// nearly as large as a giant in the back one, leaving it a thin ring, unlike the tray's (the designer's call)
	const SIZE_DEPTH = 0.5;

	const standing = $derived.by(() => {
		const t = (ss.flip * Math.PI) / 2;
		const c = Math.cos(t);
		const s = Math.sin(t);

		return [...marks]
			.sort((a, b) => a.y - b.y)
			.map((m) => {
				const k = FLIP_PERSPECTIVE / (FLIP_PERSPECTIVE - m.y * s);
				return { ...m, x: m.x * (1 + (k - 1) * c), y: m.y * c * k - HOVER * cell * s, r: m.r * (1 + (k - 1) * SIZE_DEPTH) };
			});
	});

	// Moving a planet by dragging it (shared.svelte.js has the rules and the price). A press on a planet becomes a drag
	// once the pointer has gone DRAG_PX from where it came down; short of that it's a tap, which selects the cell as
	// ever. The planet follows the pointer from where it was grabbed; under a finger, which would hide it, it rises to
	// float above it. The cell it goes to is the one under the planet, not the pointer. Let go, it glides into the cell
	// it moved to, or back to its own, so no planet jumps. Positions while carried are on screen, in the board's units.
	const DRAG_PX = 8;
	// carried, a planet is this much larger
	const CARRY_SCALE = 1.12;
	const GLIDE_MS = 140;

	let svg;
	// a press on a planet that may become a drag: { i, j, v, x, y (on screen, in px), pointerId, touch }
	let press = null;
	// the drag: as the press, plus px, py, the pointer, and gx, gy, the planet's centre from it when it was grabbed
	let drag = $state(null);
	// a finger's lift, 0 to 1, taking the planet from where it was grabbed to above the finger
	const rise = new Tween(0, { duration: 160, easing: cubicOut });
	// the planet let go, gliding: { v, from, to (on the map, before turning), hide: the cell it's gliding to }
	// (raw, so the glide that set it can tell it still is: a deep state is a proxy, never equal to what was put in)
	let fly = $state.raw(null);
	const glide = new Tween(0, { duration: GLIDE_MS, easing: cubicOut });
	// the click that follows a drag's release is no tap
	let swallow = false;

	// a pointer's place in the board's units, on screen
	const toBoard = (e) => {
		const r = svg.getBoundingClientRect();
		return [((e.clientX - r.left) * 450) / r.width - 225, ((e.clientY - r.top) * 350) / r.height - 175];
	};

	const radius = (v) => (R[v] / 100) * cell;

	// the carried planet's centre, on screen
	const carried = $derived.by(() => {
		if (!drag) {
			return null;
		}

		const k = rise.current;
		const lift = drag.touch ? radius(drag.v) + 0.3 * cell : 0;
		return [drag.px + drag.gx * (1 - k), drag.py + drag.gy * (1 - k) - lift * k];
	});

	// the cell under the carried planet, [i, j], or null off the map
	const over = $derived.by(() => {
		if (!carried) {
			return null;
		}

		const [x, y] = turned(...carried, -ss.angle);
		const i = Math.floor((y + HALF) / cell);
		const j = Math.floor((x + HALF) / cell);
		return i >= 0 && i < N && j >= 0 && j < N ? [i, j] : null;
	});

	// the cell it would move to, lit: a blank one, not its own
	const dropId = $derived(over && pzl.marks[over[0]][over[1]] < 1 ? over[0] * N + over[1] : -1);

	// the cell whose planet isn't drawn in it: the one being carried from, or the one a planet is gliding to
	const hidden = $derived(drag ? drag.i * N + drag.j : fly ? fly.hide : -1);
	const visible = $derived(hidden < 0 ? marks : marks.filter((m) => m.id !== `${Math.floor(hidden / N)}-${hidden % N}-${m.v}`));

	// the planet let go: on a blank cell it moves there (and pays), anywhere else it goes back
	const drop = (to) => {
		const d = drag;
		const from = turned(...carried, -ss.angle);
		const moved = endDrag(to);
		const [i, j] = moved ? to : [d.i, d.j];
		const f = { v: d.v, from, to: center(i, j), hide: i * N + j };

		press = null;
		drag = null;
		fly = f;
		glide.set(0, { duration: 0 });
		glide.set(1).then(() => {
			if (fly === f) {
				fly = null;
			}
		});
	};

	const onPointerDown = (e) => {
		hideCursor();
		swallow = false;

		const id = e.target.dataset?.cell;

		if (id === undefined || !e.isPrimary || drag || fly) {
			return;
		}

		const i = Math.floor(id / N);
		const j = id % N;
		const v = pzl.marks[i][j];

		if (v > 0 && canDrag()) {
			press = { i, j, v, x: e.clientX, y: e.clientY, pointerId: e.pointerId, touch: e.pointerType !== 'mouse' };
		}
	};

	$effect(() => {
		const onMove = (e) => {
			if (!press || e.pointerId !== press.pointerId) {
				return;
			}

			if (drag) {
				[drag.px, drag.py] = toBoard(e);
				return;
			}

			if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_PX) {
				return;
			}

			if (!canDrag()) {
				press = null;
				return;
			}

			const [px, py] = toBoard(e);
			const [cx, cy] = turned(...center(press.i, press.j));

			drag = { ...press, px, py, gx: cx - px, gy: cy - py };
			rise.set(0, { duration: 0 });

			if (press.touch) {
				rise.set(1);
			}

			startDrag(press.i, press.j);
		};

		const onUp = (e, cancelled = false) => {
			if (!press || e.pointerId !== press.pointerId) {
				return;
			}

			if (drag) {
				swallow = true;
				drop(cancelled ? null : over);
			}

			press = null;
		};

		const onCancel = (e) => onUp(e, true);

		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', onUp);
		window.addEventListener('pointercancel', onCancel);

		return () => {
			window.removeEventListener('pointermove', onMove);
			window.removeEventListener('pointerup', onUp);
			window.removeEventListener('pointercancel', onCancel);
		};
	});

	// a turn setting off, a prompt, Back or the game's end calls a drag off: the planet goes back
	$effect(() => {
		if (drag && (!ss.drag || !canDrag())) {
			drop(null);
		}
	});

	// the plate's edge on the side facing the player, before turning: South, East, North, West
	const E = HALF + 8;
	const EDGES = [
		[-HALF, E, HALF, E],
		[E, -HALF, E, HALF],
		[-HALF, -E, HALF, -E],
		[-E, -HALF, -E, HALF]
	];
	const edge = $derived(EDGES[front]);

	// Showing the solution: the planets marked wrong shrink away and the true ones grow in their place, cell by cell
	// from the north-west corner; a cell marked right stays as it is. Marking and a new puzzle change over at once.
	const revealing = () => pzl.over === 'revealed';

	const grow = (node, { x, y, delay, duration }) =>
		revealing()
			? {
					delay,
					duration,
					easing: cubicOut,
					css: (t) => `transform: translate(${x}px, ${y}px) scale(${t}) translate(${-x}px, ${-y}px); opacity: ${Math.min(1, t * 2)};`
				}
			: { duration: 0 };

	// the selected cell's centre on screen, for the picker beside it
	// (kept once the cell is let go, for the picker to fade out where it was)
	let lastAt = [0, 0];
	const selAt = $derived(ss.sel ? turned(...center(ss.sel[0], ss.sel[1])) : null);
	const at = $derived.by(() => {
		if (selAt) {
			lastAt = selAt;
		}

		return lastAt;
	});

	// a tap anywhere off the map lets the selected cell go, as with any popover (quietly on a button, which has its own sound)
	$effect(() => {
		const onDown = (e) => {
			if (ss.sel && !e.target.closest?.('.board')) {
				deselect(!!e.target.closest?.('.button, button'));
			}
		};

		document.addEventListener('pointerdown', onDown);
		return () => document.removeEventListener('pointerdown', onDown);
	});

	// a tap on a cell selects it (or lets it go); a tap elsewhere on the map lets the selected one go
	const onClick = (e) => {
		if (swallow) {
			swallow = false;
			return;
		}

		const id = e.target.dataset?.cell;

		if (id !== undefined) {
			select(Math.floor(id / N), id % N);
		} else if (ss.sel) {
			deselect();
		}
	};

	// the cursor shows for the keyboard's focus, not a pointer's
	const onFocus = (e) => {
		if (e.target.matches(':focus-visible')) {
			showCursor();
		}
	};
</script>

<div class="flipper">
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<svg
		bind:this={svg}
		class="board"
		class:locked={isOver()}
		class:dragging={!!drag}
		viewBox="-225 -175 450 350"
		style:transform={ss.flip ? `perspective(${FLIP_PERSPECTIVE}px) rotateX(${ss.flip * 90}deg)` : null}
		role="grid"
		tabindex={isOver() ? -1 : 0}
		aria-label="Your map, viewed from the {SIDES[front]}. Tap a cell to mark it."
		aria-activedescendant={cursor < 0 ? null : `cell-${cursor}`}
		onclick={onClick}
		onfocus={onFocus}
		onblur={hideCursor}
		onpointerdown={onPointerDown}
	>
		<defs>
			<radialGradient id="cell-fill" cx="0.5" cy="0.45" r="0.75">
				<stop offset="0" stop-color="#4a43b8" stop-opacity="0.5" />
				<stop offset="1" stop-color="#211d5c" stop-opacity="0.8" />
			</radialGradient>
			<linearGradient id="sheen" gradientUnits="userSpaceOnUse" x1="-170" y1="-170" x2="170" y2="170">
				<stop offset="0" stop-color="#fff" stop-opacity="0" />
				<stop offset="0.44" stop-color="#fff" stop-opacity="0.06" />
				<stop offset="0.5" stop-color="#fff" stop-opacity="0.11" />
				<stop offset="0.56" stop-color="#fff" stop-opacity="0.04" />
				<stop offset="1" stop-color="#fff" stop-opacity="0" />
			</linearGradient>
			<radialGradient id="hover-shadow">
				<stop offset="0" stop-color="#05050f" stop-opacity="0.8" />
				<stop offset="1" stop-color="#05050f" stop-opacity="0" />
			</radialGradient>
		</defs>

		<g transform="rotate({ss.angle})">
			<rect x={-HALF - 8} y={-HALF - 8} width={MAP + 16} height={MAP + 16} rx="14" class="plate" />

			{#each cells as c (c.id)}
				{@const [x, y] = center(c.i, c.j)}
				<rect
					x={x - cell / 2 + 3}
					y={y - cell / 2 + 3}
					width={cell - 6}
					height={cell - 6}
					rx="7"
					class="cell"
					class:corner={c.id === 0}
					class:sel={c.id === sel}
					class:full={shown[c.i][c.j] > 0}
					class:drop={c.id === dropId}
					id="cell-{c.id}"
					data-cell={c.id}
					role="gridcell"
					aria-label="Row {c.i + 1}, column {c.j + 1}: {shown[c.i][c.j] > 0 ? NAMES[shown[c.i][c.j]] + ' planet' : 'blank'}"
				/>
			{/each}

			<line x1={edge[0]} y1={edge[1]} x2={edge[2]} y2={edge[3]} class="front" />
		</g>

		<rect
			x={-HALF - 8}
			y={-HALF - 8}
			width={MAP + 16}
			height={MAP + 16}
			rx="14"
			fill="url(#sheen)"
			class="nope"
			transform="rotate({ss.angle})"
		/>

		<!-- the hovering planets' shadows, on the plate, so they tilt with it; once it's flat, each is hidden by its planet -->
		{#if ss.stand}
			{#each marks as m (m.id)}
				<circle cx={m.x} cy={m.y} r={m.r} fill="url(#hover-shadow)" class="nope" />
			{/each}
		{/if}

		<!-- hidden, not gone, while the standing ones show: they take over with no frame to paint new ones in -->
		<g style:visibility={ss.stand ? 'hidden' : null}>
			{#each visible as m (m.id)}
				<g in:grow={{ x: m.x, y: m.y, delay: m.delay + GROW_GAP_MS, duration: 450 }} out:grow={{ x: m.x, y: m.y, delay: m.delay, duration: 250 }}>
					<g class:beat={won} style="--delay: {m.delay}ms;">
						<Planet x={m.x} y={m.y} r={m.r} size={m.v} klass={won ? 'pulse' : ''} style="--delay: {m.delay}ms;" />
					</g>
				</g>
			{/each}
		</g>

		<!-- a planet being moved: faint in its cell, and carried over the rest; then gliding into its new cell, or back -->
		{#if drag}
			{@const [x, y] = turned(...center(drag.i, drag.j))}
			<Planet {x} {y} r={radius(drag.v)} size={drag.v} style="opacity: 0.3;" />
			<g class="carried">
				<Planet x={carried[0]} y={carried[1]} r={radius(drag.v) * CARRY_SCALE} size={drag.v} />
			</g>
		{:else if fly}
			{@const k = glide.current}
			{@const [x, y] = turned(fly.from[0] + (fly.to[0] - fly.from[0]) * k, fly.from[1] + (fly.to[1] - fly.from[1]) * k)}
			<Planet {x} {y} r={radius(fly.v) * (CARRY_SCALE - (CARRY_SCALE - 1) * k)} size={fly.v} />
		{/if}

		<!-- over the planets, so a large one can't hide it -->
		{#if cursor >= 0 && cursor !== sel}
			{@const [x, y] = center(ss.cursor[0], ss.cursor[1])}
			<rect
				x={x - cell / 2 + 3}
				y={y - cell / 2 + 3}
				width={cell - 6}
				height={cell - 6}
				rx="7"
				class="cursor nope"
				transform="rotate({ss.angle})"
			/>
		{/if}

		{#if PALETTE_AT_CELL && selAt && !isOver()}
			<Picker x={at[0]} y={at[1]} {cell} id={ss.sel ? ss.sel[0] * N + ss.sel[1] : -1} />
		{/if}
	</svg>

	{#if ss.stand}
		<svg class="standing" viewBox="-225 -175 450 350" aria-hidden="true">
			{#each standing as m (m.id)}
				<Planet x={m.x} y={m.y} r={m.r} size={m.v} />
			{/each}
		</svg>
	{/if}

	<!-- A flip tips the near edge towards the player. This is the plate's thickness on that edge: square to the map, so
	     unseen while it's flat, and full on when it's edge-on, when the map itself has no height left to show. -->
	{#if ss.flip}
		<div
			class="rim"
			style:width="{MAP + 3}px"
			style:transform="perspective({FLIP_PERSPECTIVE}px) rotateX({ss.flip * 90}deg) translateY({E}px) rotateX(-90deg)"
		></div>
	{/if}
</div>

<style>
	/* the map and the rim, one over the other, with one centre to flip about */
	.flipper {
		display: grid;
		place-items: center;
	}

	.board,
	.standing,
	.rim {
		grid-area: 1 / 1;
	}

	.board,
	.standing {
		width: 450px;
		height: 350px;
		overflow: visible;
		outline: none;
	}

	/* positioned, to come over the map, which its transform lifts above anything that isn't */
	.standing {
		position: relative;
		pointer-events: none;
	}

	.rim {
		height: 5px;
		border-radius: 3px;
		background: #ffd77a;
		box-shadow: 0 0 10px #ffd77a;
		pointer-events: none;
	}

	.plate {
		fill: #15183f;
		stroke: #a99cff;
		stroke-width: 1.5;
		stroke-opacity: 0.7;
		filter: drop-shadow(0 0 8px #8f7bff88);
	}

	.cell {
		fill: url(#cell-fill);
		stroke: #8f86ff;
		stroke-width: 1;
		stroke-opacity: 0.5;
		cursor: pointer;
		transition: fill 0.15s;
	}

	/* the north-west corner, marked to show how the board has turned; only its border differs,
	   lavender and thinner than the cursor's white one */
	.cell.corner {
		stroke: #c4baff;
		stroke-width: 1.5;
		stroke-opacity: 0.65;
	}

	@media (hover: hover) {
		.board:not(.locked):not(.dragging) .cell:hover {
			fill: #5a4fe0;
		}
	}

	/* a planet can be picked up and moved */
	.board:not(.locked) .cell.full {
		cursor: grab;
	}

	.locked .cell {
		cursor: default;
	}

	.board.dragging,
	.board.dragging .cell {
		cursor: grabbing;
	}

	/* the blank cell a carried planet would move to */
	.board .cell.drop {
		fill: #5a4fe0;
		stroke: #ffd77a;
		stroke-opacity: 1;
		stroke-width: 2;
	}

	.carried {
		filter: drop-shadow(0 6px 6px #000c);
	}

	/* the cell being marked */
	.board .cell.sel {
		fill: #5a4fe0;
		stroke: #ffd77a;
		stroke-opacity: 1;
		stroke-width: 2.5;
		animation: sel 0.9s ease-in-out infinite alternate;
	}

	@keyframes sel {
		from {
			filter: drop-shadow(0 0 2px #ffd77a88);
		}
		to {
			filter: drop-shadow(0 0 9px #ffd77a);
			stroke-width: 3.5;
		}
	}

	/* the keyboard's cell: white, as the selected one is gold */
	.cursor {
		fill: #ffffff14;
		stroke: #fff;
		stroke-width: 2.5;
	}

	.front {
		stroke: #ffd77a;
		stroke-width: 3;
		stroke-linecap: round;
		filter: drop-shadow(0 0 5px #ffd77a);
		pointer-events: none;
	}

	.nope {
		pointer-events: none;
	}

	.board :global(.pulse) {
		animation: pulse 1.6s ease-in-out var(--delay) infinite;
	}

	/* a win: each planet swells three times, in a wave from the north-west corner, at an even pace */
	.beat {
		transform-box: fill-box;
		transform-origin: center;
		animation: beat 0.5s linear var(--delay) 3;
	}

	@keyframes beat {
		50% {
			transform: scale(1.22);
		}
	}

	@keyframes pulse {
		50% {
			filter: brightness(1.35) drop-shadow(0 0 6px #fff7);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.board :global(.pulse),
		.board .cell.sel,
		.beat {
			animation: none;
		}
	}
</style>
