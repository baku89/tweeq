import {describe, expect, it} from 'vitest'

import {carriedAlong} from './utils'

const A = {h: 0.1, s: 0.8, v: 0.9, a: 1}
const B = {h: 0.6, s: 0.3, v: 0.5, a: 0.5}

describe('a color carried along with another', () => {
	it('is as it was while the other is where it started', () => {
		expect(carriedAlong(A, A)(B)).toEqual(B)
	})

	it('turns as far round, and goes as much of the way to grey or to full', () => {
		const half = carriedAlong(A, {...A, h: 0.3, s: 0.4})(B)
		expect(half.h).toBeCloseTo(0.8)
		expect(half.s).toBeCloseTo(0.15)
		const up = carriedAlong(A, {...A, s: 0.9})(B)
		expect(up.s).toBeCloseTo(0.65)
	})

	it('goes to nothing with the other, and is itself again when the other comes back', () => {
		expect(carriedAlong(A, {...A, s: 0, v: 0})(B)).toMatchObject({s: 0, v: 0})
		// By where the other started and where it is now, whatever it went through on the way.
		expect(carriedAlong(A, {...A, s: 0.8, v: 0.9})(B)).toEqual(B)
	})

	it('goes round past the end of the hues', () => {
		expect(carriedAlong(A, {...A, h: 0.7})(B).h).toBeCloseTo(0.2)
	})
})
