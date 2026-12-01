/**
 * Finding icons by what they are called, across every set Iconify has. Only what is
 * typed goes out, and what comes back is remembered for as long as the page is open.
 */

const ENDPOINT = 'https://api.iconify.design/search'

export interface IconSearchOptions {
	/** How many to ask for at most. Iconify gives no fewer than 32 and no more than 999. */
	limit?: number
	signal?: AbortSignal
	/** What to fetch with, for a test to stand in for the network. */
	fetch?: typeof fetch
}

const found = new Map<string, readonly string[]>()

/** What is searched for, from what is written: a name as it is, or its own part of `set:name`. */
export function queryOf(written: string): string {
	const text = written.trim().toLowerCase()
	const colon = text.indexOf(':')
	return colon < 0 ? text : text.slice(colon + 1)
}

/** The set whose icons alone are wanted, when what is written says one, as `mdi:` does. */
export function prefixOf(written: string): string | null {
	const text = written.trim().toLowerCase()
	const colon = text.indexOf(':')
	return colon > 0 ? text.slice(0, colon) : null
}

/** The address that is asked for the icons that `written` means. */
export function searchUrl(written: string, limit = 96): string {
	const params = new URLSearchParams({query: queryOf(written), limit: String(limit)})
	const prefix = prefixOf(written)
	if (prefix !== null) params.set('prefix', prefix)
	return `${ENDPOINT}?${params}`
}

/** The names in what the search answered, as `set:name`, or none if it is not such an answer. */
export function iconsIn(answer: unknown): string[] {
	const icons = (answer as {icons?: unknown} | null)?.icons
	return Array.isArray(icons)
		? icons.filter((name): name is string => typeof name === 'string')
		: []
}

/**
 * The icons that `written` means, the nearest first, as `set:name`. None for
 * nothing written. It throws if the search cannot be reached, or is given up on.
 */
export async function searchIcons(
	written: string,
	options: IconSearchOptions = {}
): Promise<readonly string[]> {
	if (queryOf(written) === '') return []
	const url = searchUrl(written, options.limit)
	const known = found.get(url)
	if (known !== undefined) return known
	const response = await (options.fetch ?? fetch)(url, {
		...(options.signal !== undefined ? {signal: options.signal} : {}),
	})
	if (!response.ok) throw new Error(`Icon search failed: ${response.status}`)
	const icons = iconsIn(await response.json())
	found.set(url, icons)
	return icons
}
