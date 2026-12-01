import {describe, expect, it} from 'vitest'

import {claimDrag, isDragClaimedByOther, releaseDrag} from './dragClaim'

describe('a drag that several could take', () => {
	it('is the first one’s, until it lets go', () => {
		const [list, tree] = [{}, {}]
		expect(claimDrag(list)).toBe(true)
		expect(claimDrag(tree)).toBe(false)
		expect(isDragClaimedByOther(tree)).toBe(true)
		expect(isDragClaimedByOther(list)).toBe(false)
		releaseDrag(tree)
		expect(isDragClaimedByOther(tree)).toBe(true)
		releaseDrag(list)
		expect(claimDrag(tree)).toBe(true)
		releaseDrag(tree)
	})
})
