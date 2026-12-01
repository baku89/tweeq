import {at, type Curve, ease, slide} from '@qnu/curve'
import {describe, expect, it} from 'vitest'

import {colors} from './space'
import {
	added,
	cssOf,
	distributed,
	duplicated,
	midpointsOf,
	pulledOut,
	reversed,
	shifted,
	stopsOf,
} from './view'

const ramp: Curve<string> = {
	keys: [
		{t: 0, v: '#ff0000'},
		{t: 0.5, v: '#00ff00', ease: ease.bias(0.25)},
		{t: 1, v: '#0000ff'},
	],
}

describe('colors', () => {
	const space = colors()
	it('mixes in oklab, and gives the ends as they are', () => {
		expect(space.mix('#ff0000', '#0000ff', 0)).toBe('#ff0000')
		expect(space.mix('#ff0000', '#0000ff', 1)).toBe('#0000ff')
		// Halfway between red and blue is not the dark purple of sRGB.
		expect(space.mix('#ff0000', '#0000ff', 0.5)).not.toBe('#800080')
	})
	it('does not tint what fades to clear', () => {
		expect(space.mix('#ff0000', '#0000ff00', 0.5)).toBe('#ff000080')
	})
	it('says how far apart two colors are', () => {
		expect(space.distance('#ff0000', '#ff0000')).toBe(0)
		expect(space.distance('#000000', '#ffffff')).toBeCloseTo(1, 2)
	})
})

describe('view', () => {
	it('shows a midpoint halfway, or where a bias has it', () => {
		expect(midpointsOf(ramp)).toEqual([
			{index: 0, t: 0.25},
			{index: 1, t: 0.625},
		])
		const held: Curve<string> = {
			keys: [
				{t: 0, v: 'red', ease: ease.hold},
				{t: 1, v: 'blue'},
			],
		}
		expect(midpointsOf(held)).toEqual([])
	})

	it('says which half of a jump a stop is', () => {
		const met = slide(ramp, [1], 1)
		expect(stopsOf(met).map(s => s.half)).toEqual([null, 'first', 'second'])
	})

	it('is a CSS gradient with two stops at a jump', () => {
		const met = slide(ramp, [1], 1)
		const css = cssOf(met, colors())
		expect(css.startsWith('linear-gradient(to right, #ff0000 0.000%')).toBe(
			true
		)
		expect(css.endsWith('#00ff00 100.000%, #0000ff 100.000%)')).toBe(true)
		expect(cssOf({keys: []}, colors())).toBe('none')
	})

	it('pulls a copy of a stop out, or a half out of its jump', () => {
		const [copied, at] = pulledOut(ramp, 1, 0.8)
		expect(copied.keys.map(k => k.t)).toEqual([0, 0.5, 0.8, 1])
		expect(at).toBe(2)
		expect(copied.keys[2]).toEqual({t: 0.8, v: '#00ff00'})
		const [left, before] = pulledOut(ramp, 1, 0.2)
		expect(left.keys.map(k => k.t)).toEqual([0, 0.2, 0.5, 1])
		expect(before).toBe(1)

		const met = slide(ramp, [1], 1)
		const [apart, where] = pulledOut(met, 2, 0.7)
		expect(apart.keys.map(k => [k.t, k.v])).toEqual([
			[0, '#ff0000'],
			[0.7, '#0000ff'],
			[1, '#00ff00'],
		])
		expect(where).toBe(1)
	})
})

describe('shifted', () => {
	it('takes a stop past another, to its other side', () => {
		const [next, at] = shifted(ramp, [0], 0.75)
		expect(next.keys.map(k => k.v)).toEqual(['#00ff00', '#ff0000', '#0000ff'])
		expect(next.keys[1]?.t).toBe(0.75)
		expect(at).toEqual([1])
	})
	it('goes no further than the ends', () => {
		const [next, at] = shifted(ramp, [1], 2)
		expect(next.keys[at[0] as number]?.t).toBe(1)
		expect(shifted(ramp, [1], -2)[0].keys.map(k => k.t)).toEqual([0, 0, 1])
	})
	it('is at a stop it is brought near, on the side it came from', () => {
		const [fromLeft, at] = shifted(ramp, [0], 0.49, [0, 1], 0.02)
		expect(fromLeft.keys.map(k => k.t)).toEqual([0.5, 0.5, 1])
		expect(at).toEqual([0])
		const [fromRight, there] = shifted(ramp, [2], -0.51, [0, 1], 0.02)
		expect(fromRight.keys.map(k => k.t)).toEqual([0, 0.5, 0.5])
		expect(there).toEqual([2])
	})
	it('takes the other half of a jump along', () => {
		const jump: Curve<string> = {
			keys: [
				{t: 0, v: '#ff0000'},
				{t: 0.25, v: '#00ff00'},
				{t: 0.25, v: '#0000ff'},
				{t: 0.5, v: '#ffffff'},
			],
		}
		const [next] = shifted(jump, [1], 0.5)
		expect(next.keys.map(k => k.t)).toEqual([0, 0.5, 0.75, 0.75])
		expect(next.keys.map(k => k.v).slice(2)).toEqual(['#00ff00', '#0000ff'])
	})
})

describe('added', () => {
	it('puts a stop of the color that was there', () => {
		const [next, index] = added(ramp, 0.75, colors())!
		expect(index).toBe(2)
		expect(next.keys).toHaveLength(4)
		expect(next.keys[2]?.v).toBe(at(ramp, 0.75, colors()))
	})
	it('does not where there is one', () => {
		expect(added(ramp, 0.5, colors())).toBeNull()
	})
})

describe('duplicated', () => {
	it('has a copy halfway to the next stop, and before the last', () => {
		const [next, at] = duplicated(ramp, [0])
		expect(next.keys.map(k => k.t)).toEqual([0, 0.25, 0.5, 1])
		expect(at).toEqual([1])
		expect(next.keys[1]?.v).toBe('#ff0000')
		const [last, there] = duplicated(ramp, [2])
		expect(last.keys.map(k => k.t)).toEqual([0, 0.5, 0.75, 1])
		expect(there).toEqual([2])
	})
})

describe('reversed', () => {
	it('is the ramp from its other end, with its midpoints where they were', () => {
		const next = reversed(ramp)
		expect(next.keys.map(k => [k.t, k.v])).toEqual([
			[0, '#0000ff'],
			[0.5, '#00ff00'],
			[1, '#ff0000'],
		])
		// What was a quarter of the way into the second half is that far from the end of the first.
		expect(midpointsOf(next).map(m => m.t)).toEqual([0.375, 0.75])
		const space = colors()
		expect(cssOf(reversed(next), space)).toBe(cssOf(ramp, space))
	})
})

describe('distributed', () => {
	it('has the stops evenly apart, between the first and the last', () => {
		const uneven: Curve<string> = {
			keys: [
				{t: 0, v: '#ff0000'},
				{t: 0.1, v: '#00ff00'},
				{t: 0.2, v: '#0000ff'},
				{t: 1, v: '#ffffff'},
			],
		}
		const [next] = distributed(uneven, [0, 1, 2, 3])!
		expect(next.keys.map(k => Number(k.t.toFixed(4)))).toEqual([0, 0.3333, 0.6667, 1])
	})
	it('is nothing for fewer than three places', () => {
		expect(distributed(ramp, [0, 1])).toBeNull()
	})
})
