import {type Curve, split} from '@qnu/curve'
import {describe, expect, it} from 'vitest'

import {
	fit,
	fitSpeed,
	fromScreen,
	hit,
	hitSpeed,
	joinClose,
	jumpsOf,
	keysWithin,
	panned,
	pathOf,
	speedDotsOf,
	speedHandlesOf,
	speedKeysWithin,
	speedPathOf,
	toScreen,
	zoomed,
} from './view'

const frame = {width: 220, height: 120, pad: 10}

const curve: Curve<number> = {
	keys: [
		{t: 0, v: 0, out: {speed: 0, influence: 0.5}},
		{t: 1, v: 1, in: {speed: 0}},
		{t: 2, v: 0},
	],
}

describe('view', () => {
	it('fits the keys, and a single one with room around it', () => {
		expect(fit(curve)).toEqual({t: [0, 2], v: [0, 1]})
		expect(fit({keys: [{t: 3, v: 5}]})).toEqual({t: [2.5, 3.5], v: [4.5, 5.5]})
	})

	it('has in view a curve that goes past its keys', () => {
		const over: Curve<number> = {
			keys: [
				{t: 0, v: 0, out: {speed: 6}},
				{t: 1, v: 0, in: {speed: 6}},
			],
		}
		const {v} = fit(over)
		expect(v[1]).toBeGreaterThan(0.5)
		expect(v[0]).toBeLessThan(-0.5)
	})

	it('goes to the screen and back', () => {
		const view = fit(curve)
		expect(toScreen(view, frame, [0, 0])).toEqual([10, 110])
		expect(toScreen(view, frame, [2, 1])).toEqual([210, 10])
		const [t, v] = fromScreen(view, frame, toScreen(view, frame, [0.7, 0.3]))
		expect(t).toBeCloseTo(0.7)
		expect(v).toBeCloseTo(0.3)
	})

	it('zooms about a point, which stays where it is, and pans by pixels', () => {
		const view = fit(curve)
		const at = toScreen(view, frame, [0.5, 0.25])
		const closer = zoomed(view, frame, at, 0.5, 1)
		expect(closer.t[1] - closer.t[0]).toBeCloseTo(1)
		expect(closer.v).toEqual(view.v)
		const again = toScreen(closer, frame, [0.5, 0.25])
		expect(again[0]).toBeCloseTo(at[0])
		expect(again[1]).toBeCloseTo(at[1])
		const moved = panned(view, frame, [20, 0])
		expect(toScreen(moved, frame, [0, 0])[0]).toBeCloseTo(30)
	})

	it('finds a key, and a handle only of the keys that show theirs', () => {
		const view = fit(curve)
		expect(hit(curve, view, frame, [111, 12], [])).toEqual({
			kind: 'key',
			index: 1,
		})
		// The handle leaving the first key is at (0.5, 0).
		expect(hit(curve, view, frame, [60, 110], [])).toBeNull()
		expect(hit(curve, view, frame, [60, 110], [0])).toEqual({
			kind: 'handle',
			index: 0,
			which: 'out',
		})
		expect(hit(curve, view, frame, [160, 60], [0, 1, 2])).toBeNull()
	})

	it('finds the keys in a rectangle', () => {
		const view = fit(curve)
		expect(keysWithin(curve, view, frame, [100, 0], [215, 120])).toEqual([1, 2])
	})

	it('breaks the path at a jump', () => {
		const jump = split(curve, 1, 0.5)
		expect(jumpsOf(jump)).toEqual([
			[
				[1, 1],
				[1, 0.5],
			],
		])
		const d = pathOf(jump, fit(jump), frame)
		expect(d.match(/M/g)).toHaveLength(2)
		expect(pathOf({keys: []}, fit(curve), frame)).toBe('')
	})

	it('joins a jump whose values have come together', () => {
		const jump = split(curve, 1, 1.01)
		expect(joinClose(jump, [2, 3], 0.001)).toEqual([jump, [2, 3]])
		const [joined, selected] = joinClose(jump, [2, 3], 0.05)
		expect(joined.keys).toHaveLength(3)
		expect(selected).toEqual([1, 2])
	})
})

describe('the speed graph', () => {
	// Flat at both ends of the first part, then a straight line down.
	const view = fitSpeed(curve)

	it('has a key once where its speed is the same on both sides, and twice where it is not', () => {
		expect(speedDotsOf(curve)).toEqual([
			{index: 0, which: 'both', at: [0, 0]},
			{index: 1, which: 'in', at: [1, 0]},
			{index: 1, which: 'out', at: [1, -1]},
			{index: 2, which: 'both', at: [2, -1]},
		])
	})

	it('fits the speeds there are, and none', () => {
		expect(view.t).toEqual([0, 2])
		expect(view.v[0]).toBe(-1)
		expect(view.v[1]).toBeGreaterThan(1)
	})

	it('has handles level with the speed, as long as the side reaches', () => {
		expect(speedHandlesOf(curve, [0, 1])).toEqual([
			{index: 0, which: 'out', at: [0.5, 0], key: [0, 0]},
			{index: 1, which: 'in', at: [1 - 1 / 3, 0], key: [1, 0]},
		])
	})

	it('draws each part by itself', () => {
		expect(speedPathOf(curve, view, frame).match(/M/g)).toHaveLength(2)
	})

	it('finds a key by the speed of a side, and a handle of the keys that show theirs', () => {
		const at = (p: readonly [number, number]) => toScreen(view, frame, p)
		expect(hitSpeed(curve, view, frame, at([1, -1]), [])).toEqual({
			kind: 'key',
			index: 1,
			which: 'out',
		})
		expect(hitSpeed(curve, view, frame, at([0.5, 0]), [0])).toEqual({
			kind: 'handle',
			index: 0,
			which: 'out',
		})
		expect(hitSpeed(curve, view, frame, at([0.5, 0]), [])).toBeNull()
		expect(
			speedKeysWithin(curve, view, frame, at([0.9, 0.2]), at([2.1, -1.2]))
		).toEqual([1, 2])
	})
})
