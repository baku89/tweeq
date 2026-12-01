import {
	at,
	between,
	controls,
	type Curve,
	handlePoint,
	join,
	mate,
	numbers,
	type Point,
	resolve,
	sides,
	speedBetween,
} from '@qnu/curve'

/** What of `t` and of the value is in view. */
export interface View {
	t: readonly [number, number]
	v: readonly [number, number]
}

/** The size of what the curve is drawn in, and how far it keeps from its edges. */
export interface Frame {
	width: number
	height: number
	pad: number
}

export type Hit =
	| {kind: 'key'; index: number}
	| {kind: 'handle'; index: number; which: 'in' | 'out'}

const widened = ([a, b]: readonly [number, number]): [number, number] =>
	b - a > 1e-9 ? [a, b] : [a - 0.5, b + 0.5]

/** The handles in use of the keys at `shown`. */
export function handlesOf(curve: Curve<number>, shown: Iterable<number>) {
	const out: {index: number; which: 'in' | 'out'; at: Point; key: Point}[] = []
	for (const index of shown) {
		const k = curve.keys[index]
		if (!k) continue
		for (const which of ['in', 'out'] as const) {
			const p = handlePoint(curve, index, which)
			if (p) out.push({index, which, at: p, key: [k.t, k.v]})
		}
	}
	return out
}

/** A view that has all of the curve in it: its keys, its handles and how far it goes past them. */
export function fit(curve: Curve<number>): View {
	const {keys} = curve
	if (keys.length === 0) return {t: [0, 1], v: [0, 1]}
	const ts = keys.map(k => k.t)
	const vs = keys.map(k => k.v)
	keys.forEach((_, i) => {
		const p = controls(keys, i)
		if (p) vs.push(p[1][1], p[2][1])
		if (i < keys.length - 1) {
			for (let j = 1; j < 8; j++) vs.push(between(keys, i, j / 8, numbers))
		}
	})
	return {
		t: widened([Math.min(...ts), Math.max(...ts)]),
		v: widened([Math.min(...vs), Math.max(...vs)]),
	}
}

export function toScreen(view: View, frame: Frame, [t, v]: Point): Point {
	const {width, height, pad} = frame
	return [
		pad + ((t - view.t[0]) / (view.t[1] - view.t[0])) * (width - 2 * pad),
		height -
			pad -
			((v - view.v[0]) / (view.v[1] - view.v[0])) * (height - 2 * pad),
	]
}

export function fromScreen(view: View, frame: Frame, [x, y]: Point): Point {
	const {width, height, pad} = frame
	return [
		view.t[0] + ((x - pad) / (width - 2 * pad)) * (view.t[1] - view.t[0]),
		view.v[0] +
			((height - pad - y) / (height - 2 * pad)) * (view.v[1] - view.v[0]),
	]
}

/** How much of `t` and of the value a pixel is. */
export function perPixel(view: View, frame: Frame): Point {
	return [
		(view.t[1] - view.t[0]) / Math.max(1, frame.width - 2 * frame.pad),
		(view.v[1] - view.v[0]) / Math.max(1, frame.height - 2 * frame.pad),
	]
}

/** The view with what is at a point of the frame staying there, and the rest `byT` and `byV` times as far from it. */
export function zoomed(
	view: View,
	frame: Frame,
	at: Point,
	byT: number,
	byV: number
): View {
	const [t, v] = fromScreen(view, frame, at)
	const about = (
		[a, b]: readonly [number, number],
		c: number,
		k: number
	): [number, number] => [c + (a - c) * k, c + (b - c) * k]
	return {t: about(view.t, t, byT), v: about(view.v, v, byV)}
}

/** The view with what it shows moved by pixels. */
export function panned(view: View, frame: Frame, [dx, dy]: Point): View {
	const [perX, perY] = perPixel(view, frame)
	return {
		t: [view.t[0] - dx * perX, view.t[1] - dx * perX],
		v: [view.v[0] + dy * perY, view.v[1] + dy * perY],
	}
}

const SAMPLES = 24

/**
 * The curve as an SVG path, across all of the frame. A jump breaks it, and what it does
 * outside its keys is drawn as far as the edges.
 */
export function pathOf(curve: Curve<number>, view: View, frame: Frame): string {
	const {keys} = curve
	const first = keys[0]
	const last = keys[keys.length - 1]
	if (!first || !last) return ''
	const d: string[] = []
	const put = (p: Point, move = false) => {
		const [x, y] = toScreen(view, frame, p)
		d.push(`${move ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`)
	}
	const [left] = fromScreen(view, frame, [0, 0])
	const [right] = fromScreen(view, frame, [frame.width, 0])
	const outside = (from: number, to: number) => {
		for (let j = 0; j <= SAMPLES; j++) {
			const t = from + ((to - from) * j) / SAMPLES
			put([t, at(curve, t) ?? 0], d.length === 0)
		}
	}
	if (left < first.t) outside(left, first.t - (first.t - left) * 1e-9)
	put([first.t, first.v], d.length === 0)
	keys.forEach((a, i) => {
		const b = keys[i + 1]
		if (!b) return
		if (b.t === a.t) return put([b.t, b.v], true)
		const straight = !a.ease && !a.out && !b.in
		for (let j = straight ? SAMPLES : 1; j < SAMPLES; j++) {
			const u = j / SAMPLES
			put([a.t + (b.t - a.t) * u, between(keys, i, u, numbers)])
		}
		put([b.t, between(keys, i, 1, numbers)])
		// Where an ease does not arrive at the next key, as a hold does not, it drops to it.
		put([b.t, b.v])
	})
	if (right > last.t) outside(last.t + (right - last.t) * 1e-9, right)
	return d.join(' ')
}

/** The jumps, each as the two points it is between. */
export function jumpsOf(curve: Curve<number>): [Point, Point][] {
	const {keys} = curve
	return keys.flatMap((a, i) => {
		const b = keys[i + 1]
		return b && b.t === a.t
			? [
					[
						[a.t, a.v],
						[b.t, b.v],
					] as [Point, Point],
				]
			: []
	})
}

/** What is at a point of the frame: a handle of the keys at `shown` first, then a key. */
export function hit(
	curve: Curve<number>,
	view: View,
	frame: Frame,
	xy: Point,
	shown: Iterable<number>,
	radius = 7
): Hit | null {
	const within = (p: Point) => {
		const [x, y] = toScreen(view, frame, p)
		return Math.hypot(x - xy[0], y - xy[1])
	}
	let best: {hit: Hit; d: number} | null = null
	for (const h of handlesOf(curve, shown)) {
		const d = within(h.at)
		if (d <= radius && (!best || d < best.d)) {
			best = {hit: {kind: 'handle', index: h.index, which: h.which}, d}
		}
	}
	if (best) return best.hit
	curve.keys.forEach((k, index) => {
		const d = within([k.t, k.v])
		if (d <= radius && (!best || d < best.d))
			best = {hit: {kind: 'key', index}, d}
	})
	return (best as {hit: Hit; d: number} | null)?.hit ?? null
}

/** The keys within the rectangle between two points of the frame. */
export function keysWithin(
	curve: Curve<number>,
	view: View,
	frame: Frame,
	a: Point,
	b: Point
): number[] {
	const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])]
	const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])]
	return curve.keys.flatMap((k, i) => {
		const [x, y] = toScreen(view, frame, [k.t, k.v])
		return x >= x0 && x <= x1 && y >= y0 && y <= y1 ? [i] : []
	})
}

/**
 * With the jumps among the keys at `selected` made one key again where their two values are
 * within `within` of each other, and what is selected after that.
 */
export function joinClose(
	curve: Curve<number>,
	selected: readonly number[],
	within: number
): [Curve<number>, number[]] {
	let next = curve
	let chosen = [...selected]
	for (const i of [...selected].sort((a, b) => b - a)) {
		if (!chosen.includes(i)) continue
		const j = mate(next.keys, i)
		const a = next.keys[i]
		const b = j === null ? undefined : next.keys[j]
		if (j === null || !a || !b || Math.abs(a.v - b.v) > within) continue
		const kept = Math.min(i, j)
		next = join(next, i)
		chosen = [
			...new Set(
				chosen.map(k => (k === i || k === j ? kept : k > kept ? k - 1 : k))
			),
		]
	}
	return [next, chosen]
}

//------------------------------------------------------------------------------
// The speed graph: how fast the curve changes, over the same `t`

/** A key on the speed graph: the speed it is come to at, left at, or both where they are the same. */
export interface SpeedDot {
	index: number
	which: 'in' | 'out' | 'both'
	/** (t, speed) */
	at: Point
}

const alike = (a: number, b: number) =>
	Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b))

/** The speed on each side of key `i` that has a part of the curve: null where it has none. */
export function speedsAt(
	curve: Curve<number>,
	i: number
): {in: number | null; out: number | null} {
	const {keys} = curve
	const k = keys[i]
	const before = keys[i - 1]
	const after = keys[i + 1]
	return {
		in: k && before && before.t < k.t ? speedBetween(keys, i - 1, 1) : null,
		out: k && after && after.t > k.t ? speedBetween(keys, i, 0) : null,
	}
}

export function speedDotsOf(curve: Curve<number>): SpeedDot[] {
	return curve.keys.flatMap((k, index): SpeedDot[] => {
		const speed = speedsAt(curve, index)
		if (speed.in === null && speed.out === null) {
			return [{index, which: 'both', at: [k.t, 0]}]
		}
		if (speed.in === null || speed.out === null || alike(speed.in, speed.out)) {
			return [{index, which: 'both', at: [k.t, speed.out ?? speed.in ?? 0]}]
		}
		return [
			{index, which: 'in', at: [k.t, speed.in]},
			{index, which: 'out', at: [k.t, speed.out]},
		]
	})
}

/**
 * The handles of the keys at `shown` on the speed graph: level with the speed of their
 * side, and as long as that side reaches.
 */
export function speedHandlesOf(curve: Curve<number>, shown: Iterable<number>) {
	const {keys} = curve
	const out: {index: number; which: 'in' | 'out'; at: Point; key: Point}[] = []
	for (const index of shown) {
		const k = keys[index]
		if (!k) continue
		const used = sides(keys, index)
		const speed = speedsAt(curve, index)
		for (const which of ['in', 'out'] as const) {
			const handle = resolve(keys, index, which, numbers)
			const to = keys[which === 'out' ? index + 1 : index - 1]
			const at = speed[which]
			if (!used[which] || !handle || !to || at === null) continue
			const reach = typeof handle.influence === 'number' ? handle.influence : 0
			out.push({
				index,
				which,
				at: [k.t + (to.t - k.t) * reach, at],
				key: [k.t, at],
			})
		}
	}
	return out
}

/** A view that has all of the speed graph in it, and where nothing changes. */
export function fitSpeed(curve: Curve<number>): View {
	const {keys} = curve
	if (keys.length === 0) return {t: [0, 1], v: [0, 1]}
	const ts = keys.map(k => k.t)
	const vs = [0]
	keys.forEach((a, i) => {
		const b = keys[i + 1]
		if (!b || b.t <= a.t) return
		for (let j = 0; j <= SAMPLES; j++)
			vs.push(speedBetween(keys, i, j / SAMPLES))
	})
	return {
		t: widened([Math.min(...ts), Math.max(...ts)]),
		v: widened([Math.min(...vs), Math.max(...vs)]),
	}
}

/** The speed graph as an SVG path: each part by itself, as speed can jump at a key. */
export function speedPathOf(
	curve: Curve<number>,
	view: View,
	frame: Frame
): string {
	const {keys} = curve
	const d: string[] = []
	keys.forEach((a, i) => {
		const b = keys[i + 1]
		if (!b || b.t <= a.t) return
		for (let j = 0; j <= SAMPLES; j++) {
			const u = j / SAMPLES
			const [x, y] = toScreen(view, frame, [
				a.t + (b.t - a.t) * u,
				speedBetween(keys, i, u),
			])
			d.push(`${j === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`)
		}
	})
	return d.join(' ')
}

export type SpeedHit =
	| {kind: 'key'; index: number; which: 'in' | 'out' | 'both'}
	| {kind: 'handle'; index: number; which: 'in' | 'out'}

/** What is at a point of the frame on the speed graph: a handle of the keys at `shown` first. */
export function hitSpeed(
	curve: Curve<number>,
	view: View,
	frame: Frame,
	xy: Point,
	shown: Iterable<number>,
	radius = 7
): SpeedHit | null {
	const far = (p: Point) => {
		const [x, y] = toScreen(view, frame, p)
		return Math.hypot(x - xy[0], y - xy[1])
	}
	let best: {hit: SpeedHit; d: number} | null = null
	const take = (hit: SpeedHit, d: number) => {
		if (d <= radius && (!best || d < best.d)) best = {hit, d}
	}
	for (const h of speedHandlesOf(curve, shown)) {
		take({kind: 'handle', index: h.index, which: h.which}, far(h.at))
	}
	if (best) return (best as {hit: SpeedHit}).hit
	for (const dot of speedDotsOf(curve)) {
		take({kind: 'key', index: dot.index, which: dot.which}, far(dot.at))
	}
	return (best as {hit: SpeedHit} | null)?.hit ?? null
}

/** The keys whose speed is within the rectangle between two points of the frame. */
export function speedKeysWithin(
	curve: Curve<number>,
	view: View,
	frame: Frame,
	a: Point,
	b: Point
): number[] {
	const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])]
	const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])]
	return [
		...new Set(
			speedDotsOf(curve).flatMap(dot => {
				const [x, y] = toScreen(view, frame, dot.at)
				return x >= x0 && x <= x1 && y >= y0 && y <= y1 ? [dot.index] : []
			})
		),
	]
}
