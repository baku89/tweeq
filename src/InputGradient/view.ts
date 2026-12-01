import {
	at as valueAt,
	between,
	type Curve,
	type Ease,
	ease,
	isBezier,
	isBias,
	type Key,
	mate,
	type Space,
} from '@qnu/curve'

export type Domain = readonly [number, number]

/** A stop as it is shown: a key, and which half of a jump it is, if it is of one. */
export interface Stop {
	index: number
	t: number
	color: string
	half: 'first' | 'second' | null
}

export function stopsOf(curve: Curve<string>): Stop[] {
	return curve.keys.map((k, index) => {
		const other = mate(curve.keys, index)
		return {
			index,
			t: k.t,
			color: k.v,
			half: other === null ? null : other > index ? 'first' : 'second',
		}
	})
}

/** A midpoint as it is shown: between key `index` and the next, at `t`. */
export interface Midpoint {
	index: number
	t: number
}

/**
 * The midpoints of the parts that have one: those gone through in a straight line, where it
 * is halfway, and those with a bias. A part with another ease has none to show.
 */
export function midpointsOf(curve: Curve<string>): Midpoint[] {
	const {keys} = curve
	return keys.flatMap((a, index) => {
		const b = keys[index + 1]
		if (!b || b.t <= a.t) return []
		if (a.ease && !isBias(a.ease)) return []
		const h = isBias(a.ease) ? a.ease.bias : 0.5
		return [{index, t: a.t + (b.t - a.t) * h}]
	})
}

const SAMPLES = 12

/**
 * The curve as a CSS gradient to the right, across `domain`. It is sampled, as CSS would
 * mix its stops in a way of its own. A jump is two stops at the same place.
 */
export function cssOf(
	curve: Curve<string>,
	space: Space<string>,
	domain: Domain = [0, 1]
): string {
	const {keys} = curve
	const first = keys[0]
	if (!first) return 'none'
	const at = (t: number) =>
		`${(((t - domain[0]) / (domain[1] - domain[0])) * 100).toFixed(3)}%`
	const stops = [`${first.v} ${at(first.t)}`]
	keys.forEach((a, i) => {
		const b = keys[i + 1] as Key<string> | undefined
		if (!b) return
		if (b.t > a.t) {
			for (let j = 1; j <= SAMPLES; j++) {
				const u = j / SAMPLES
				stops.push(`${between(keys, i, u, space)} ${at(a.t + (b.t - a.t) * u)}`)
			}
		}
		stops.push(`${b.v} ${at(b.t)}`)
	})
	return `linear-gradient(to right, ${stops.join(', ')})`
}

/**
 * With a copy of key `index` at `t`, apart from the key itself: where it goes among the
 * keys, and the curve. A key that was half of a jump leaves it instead of being copied.
 */
export function pulledOut<T>(
	curve: Curve<T>,
	index: number,
	t: number
): [Curve<T>, number] {
	const key = curve.keys[index]
	if (!key) return [curve, index]
	const paired = mate(curve.keys, index) !== null
	const rest = paired ? curve.keys.filter((_, i) => i !== index) : curve.keys
	const copy: Key<T> = {t, v: key.v}
	// After the keys at or before it when it went right, and before those at it when left.
	const right = t >= key.t
	let at = rest.findIndex(k => (right ? k.t > t : k.t >= t))
	if (at === -1) at = rest.length
	return [{...curve, keys: [...rest.slice(0, at), copy, ...rest.slice(at)]}, at]
}

/** The keys in the order of where they are, those at the same place as they were, and where each went. */
function ordered<T>(
	curve: Curve<T>,
	keys: readonly Key<T>[]
): [Curve<T>, number[]] {
	const order = keys.map((_, i) => i)
	order.sort((a, b) => (keys[a] as Key<T>).t - (keys[b] as Key<T>).t || a - b)
	const went: number[] = []
	order.forEach((from, to) => (went[from] = to))
	return [{...curve, keys: order.map(i => keys[i] as Key<T>)}, went]
}

/**
 * With the keys at `indices` moved by `dt`, within `domain`, and past any that stay: a stop
 * goes by another and is then on its other side. The other half of a jump goes along. One
 * stop brought within `near` of another is at it, and makes a jump with it, on the side it
 * came from. Returns the curve, and where each of `indices` is in it.
 */
export function shifted<T>(
	curve: Curve<T>,
	indices: readonly number[],
	dt: number,
	domain: Domain = [0, 1],
	near = 0
): [Curve<T>, number[]] {
	const {keys} = curve
	const moved = new Set(indices.filter(i => keys[i] !== undefined))
	for (const i of [...moved]) {
		const j = mate(keys, i)
		if (j !== null) moved.add(j)
	}
	if (moved.size === 0) return [curve, [...indices]]
	const ts = [...moved].map(i => (keys[i] as Key<T>).t)
	const least = domain[0] - Math.min(...ts)
	const most = domain[1] - Math.max(...ts)
	let by = least > most ? 0 : Math.min(most, Math.max(least, dt))
	if (moved.size === 1 && near > 0) {
		const from = ts[0] as number
		// Only one that is by itself: a jump has two halves and no more.
		const beside = keys
			.filter((_, i) => !moved.has(i) && mate(keys, i) === null)
			.map(k => k.t)
			.filter(t => Math.abs(t - (from + by)) <= near)
			.sort((a, b) => Math.abs(a - (from + by)) - Math.abs(b - (from + by)))[0]
		if (beside !== undefined) by = beside - from
	}
	const [next, went] = ordered(
		curve,
		keys.map((k, i) => (moved.has(i) ? {...k, t: k.t + by} : k))
	)
	return [next, indices.map(i => went[i] ?? i)]
}

/**
 * With a stop at `t`, of the color the ramp has there: it looks the same until the stop is
 * changed. Returns the curve and where the stop is, or null if there is one at `t` already.
 */
export function added(
	curve: Curve<string>,
	t: number,
	space: Space<string>
): [Curve<string>, number] | null {
	const {keys} = curve
	if (keys.some(k => k.t === t)) return null
	const v = valueAt(curve, t, space) ?? '#000000'
	let index = keys.findIndex(k => k.t > t)
	if (index === -1) index = keys.length
	return [
		{...curve, keys: [...keys.slice(0, index), {t, v}, ...keys.slice(index)]},
		index,
	]
}

/**
 * With a copy of each of the stops at `indices`, halfway to the stop after it, or to the end
 * of `domain` after the last. Returns the curve and where the copies are.
 */
export function duplicated<T>(
	curve: Curve<T>,
	indices: readonly number[],
	domain: Domain = [0, 1]
): [Curve<T>, number[]] {
	const {keys} = curve
	const copies = [...new Set(indices)].flatMap(i => {
		const k = keys[i]
		if (!k) return []
		const after = keys.find(other => other.t > k.t)?.t ?? domain[1]
		const before =
			[...keys].reverse().find(other => other.t < k.t)?.t ?? domain[0]
		// Toward the start where there is nowhere after it to go.
		const t = after > k.t ? (k.t + after) / 2 : (k.t + before) / 2
		return t === k.t ? [] : [{t, v: k.v} as Key<T>]
	})
	const [next, went] = ordered(curve, [...keys, ...copies])
	return [next, copies.map((_, j) => went[keys.length + j] as number)]
}

/** An ease gone through from its other end. One with a midpoint or a bezier is still that. */
function backward(e: Ease): Ease {
	if (isBias(e)) return ease.bias(1 - e.bias)
	if (isBezier(e)) {
		const [x1, y1, x2, y2] = e.bezier
		return ease.bezier(1 - x2, 1 - y2, 1 - x1, 1 - y1)
	}
	return u => 1 - e(1 - u)
}

/** The ramp from its other end, across `domain`: each part is gone through as it was, backward. */
export function reversed<T>(curve: Curve<T>, domain: Domain = [0, 1]): Curve<T> {
	const {keys} = curve
	const flipped = keys.map((k, i): Key<T> => {
		// What shaped the part after a key shapes the part before it, which the key before has.
		const {ease: _, in: __, out: ___, ...rest} = k
		const from = keys[i - 1]?.ease
		return {
			...rest,
			t: domain[0] + domain[1] - k.t,
			...(from ? {ease: backward(from)} : {}),
		}
	})
	return {...curve, keys: flipped.reverse()}
}

/**
 * With the stops at `indices` evenly apart, from the first of them to the last. The halves
 * of a jump stay together. Null where there are not three places to tell apart.
 */
export function distributed<T>(
	curve: Curve<T>,
	indices: readonly number[]
): [Curve<T>, number[]] | null {
	const {keys} = curve
	const chosen = new Set(indices.filter(i => keys[i] !== undefined))
	for (const i of [...chosen]) {
		const j = mate(keys, i)
		if (j !== null) chosen.add(j)
	}
	const places = [...new Set([...chosen].map(i => (keys[i] as Key<T>).t))].sort(
		(a, b) => a - b
	)
	if (places.length < 3) return null
	const first = places[0] as number
	const last = places[places.length - 1] as number
	const to = new Map(
		places.map((t, i) => [t, first + ((last - first) * i) / (places.length - 1)])
	)
	const [next, went] = ordered(
		curve,
		keys.map((k, i) => (chosen.has(i) ? {...k, t: to.get(k.t) ?? k.t} : k))
	)
	return [next, indices.map(i => went[i] ?? i)]
}
