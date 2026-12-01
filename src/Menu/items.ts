import type {MenuItem} from './Menu.vue'

/**
 * What a menu has in it, or how to make that once it is opened: a host can say what a row or a
 * field offers without working it out each time that is drawn.
 */
export type MenuItems = MenuItem[] | (() => MenuItem[])

/** What is in `items`, made now if it is made when asked for. */
export function menuItemsOf(items: MenuItems | undefined): MenuItem[] {
	if (items === undefined) return []
	return typeof items === 'function' ? items() : items
}

/** How well `label` answers to `query`, lower being nearer, or null if it does not. Both in lower case. */
function nearness(label: string, query: string): number | null {
	const at = label.indexOf(query)
	if (at === 0) return 0
	if (at > 0) return /[\s›./:_-]/.test(label[at - 1]!) ? 1 : 2
	// Its letters in order, with others between, as `mk` is of `make`.
	let from = 0
	for (const letter of query) {
		const found = label.indexOf(letter, from)
		if (found < 0) return null
		from = found + 1
	}
	return 3
}

/**
 * What of a menu answers to what is typed, the nearest first, and as they were among those as
 * near: every command in it, those of its submenus too, each of which says what it is under,
 * as `Arrange › Bring to Front`. Nothing typed is the menu as it is.
 */
export function menuItemsMatching(items: MenuItem[], typed: string): MenuItem[] {
	const query = typed.trim().toLowerCase()
	if (query === '') return items
	const found: {item: MenuItem; near: number}[] = []
	const visit = (list: MenuItem[], under: string): void => {
		for (const item of list) {
			if ('separator' in item) continue
			if (item.perform) {
				const own = nearness(item.label.toLowerCase(), query)
				const near = own ?? (under === '' ? null : nearness(`${under}${item.label}`.toLowerCase(), query))
				if (near !== null) {
					const {children: _, ...command} = item
					found.push({
						// What it is under is said with it, and it no longer opens anything.
						item: {...command, label: `${under}${item.label}`, shortLabel: `${under}${item.shortLabel ?? item.label}`} as MenuItem,
						// One found only by what it is under is further than one found by itself.
						near: own ?? near + 4,
					})
				}
			}
			if (item.children) visit(item.children, `${under}${item.label} › `)
		}
	}
	visit(items, '')
	return found
		.map((entry, index) => ({...entry, index}))
		.sort((a, b) => a.near - b.near || a.index - b.index)
		.map(({item}) => item)
}

/** Which of `items` is next to be lit from `from`, going `by` one way, past what cannot be chosen. -1 if none can. */
export function nextMenuIndex(items: MenuItem[], from: number, by: 1 | -1): number {
	const count = items.length
	for (let step = 1; step <= count; step++) {
		// From nothing lit, down is the first and up is the last.
		const start = from < 0 ? (by === 1 ? -1 : count) : from
		const index = (((start + by * step) % count) + count) % count
		if (!('separator' in items[index]!)) return index
	}
	return -1
}

