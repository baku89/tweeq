/**
 * Which of what can be dragged has the pointer, where several would each take the same press: a
 * row of a sortable list inside a tree that rows can be pulled out of is both. The first to start
 * a drag claims it, and the others leave the press alone until it is let go of.
 */

let owner: object | null = null

/** `who` has the drag, unless another has it already. Whether it is `who`'s. */
export function claimDrag(who: object): boolean {
	if (owner !== null && owner !== who) return false
	owner = who
	return true
}

/** Whether something other than `who` has the drag. */
export const isDragClaimedByOther = (who: object): boolean => owner !== null && owner !== who

/** `who` has let go of the drag, if it had it. */
export function releaseDrag(who: object): void {
	if (owner === who) owner = null
}
