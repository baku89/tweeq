import {type MenuItem, type MenuItems, menuItemsOf} from '../Menu'
import {unsignedMod} from '../util'

/** The angle within [0, 360). */
export function normalizedUnsigned(angle: number): number {
	return unsignedMod(angle, 360)
}

/** The angle within (-180, 180]. */
export function normalizedSigned(angle: number): number {
	const a = 180 - unsignedMod(180 - angle, 360)
	return Object.is(a, -0) ? 0 : a
}

/** An angle as a label says it, with no more than two decimal places. */
function degrees(angle: number): string {
	return `${Number(angle.toFixed(2))}°`
}

/**
 * What an angle's right-click menu offers to bring it within one turn, whichever way round it
 * is counted. Each says what the angle would come to, and one that would leave it as it is is
 * not offered.
 */
export function angleMenuItems(
	value: number,
	set: (value: number) => void
): MenuItem[] {
	const children = (
		[
			['0° to 360°', normalizedUnsigned(value)],
			['-180° to 180°', normalizedSigned(value)],
		] as const
	)
		.filter(([, normalized]) => normalized !== value)
		.map(([range, normalized]) => ({
			label: `${range} (${degrees(normalized)})`,
			perform: () => set(normalized),
		}))
	return children.length === 0
		? []
		: [{label: 'Normalize', icon: 'mdi:rotate-360', children}]
}

/**
 * An angle's whole right-click menu: bringing it within one turn, ahead of what else is
 * `offered` for it, with a line between the two where there are both.
 */
export function angleMenu(
	value: number,
	set: (value: number) => void,
	offered: MenuItems | undefined
): MenuItem[] {
	const normalize = angleMenuItems(value, set)
	const rest = menuItemsOf(offered)
	return normalize.length > 0 && rest.length > 0
		? [...normalize, {separator: true as const}, ...rest]
		: [...normalize, ...rest]
}
