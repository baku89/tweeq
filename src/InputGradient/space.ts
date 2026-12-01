import type {Space} from '@qnu/curve'
import chroma from 'chroma-js'

/** What colors are mixed in. */
export type ColorMix = 'oklab' | 'lab' | 'rgb'

type Parts = [number, number, number, number]

function parts(color: string, mode: ColorMix): Parts {
	const c = chroma.valid(color) ? chroma(color) : chroma('black')
	const [x = 0, y = 0, z = 0] = c[mode]() as number[]
	return [x, y, z, c.alpha()]
}

/**
 * Colors, as CSS says them, mixed as CSS mixes the stops of a gradient: with their alpha
 * multiplied in, so that what is clear does not tint what it fades to.
 */
export function colors(mode: ColorMix = 'oklab'): Space<string> {
	return {
		mix(a, b, u) {
			const p = parts(a, mode)
			const q = parts(b, mode)
			const alpha = p[3] + (q[3] - p[3]) * u
			const [x, y, z] = [0, 1, 2].map(i => {
				const from = p[i] as number
				const to = q[i] as number
				return alpha > 0
					? (from * p[3] + (to * q[3] - from * p[3]) * u) / alpha
					: from + (to - from) * u
			}) as [number, number, number]
			return chroma[mode](x, y, z)
				.alpha(Math.min(1, Math.max(0, alpha)))
				.hex()
		},
		distance(a, b) {
			const p = parts(a, 'oklab')
			const q = parts(b, 'oklab')
			return Math.hypot(...p.map((x, i) => (q[i] as number) - x))
		},
	}
}
