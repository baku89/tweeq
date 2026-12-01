import {describe, expect, it} from 'vitest'

import {iconsIn, prefixOf, queryOf, searchIcons, searchUrl} from './iconSearch'

const answering = (icons: unknown, ok = true) => {
	const asked: string[] = []
	const stand = (async (url: string) => {
		asked.push(url)
		return {ok, status: ok ? 200 : 500, json: async () => ({icons})}
	}) as unknown as typeof fetch
	return {asked, fetch: stand}
}

describe('what is searched for', () => {
	it('is what is written, without the set it names', () => {
		expect(queryOf(' Star ')).toBe('star')
		expect(queryOf('mdi:star')).toBe('star')
		expect(prefixOf('mdi:star')).toBe('mdi')
		expect(prefixOf('star')).toBeNull()
		expect(prefixOf(':star')).toBeNull()
	})

	it('asks one set only where one is named', () => {
		expect(searchUrl('star')).toBe('https://api.iconify.design/search?query=star&limit=96')
		expect(searchUrl('ph:arrow up', 32)).toBe(
			'https://api.iconify.design/search?query=arrow+up&limit=32&prefix=ph'
		)
	})

	it('reads the names out of an answer, and nothing out of anything else', () => {
		expect(iconsIn({icons: ['mdi:star', 3, 'ph:star']})).toEqual(['mdi:star', 'ph:star'])
		expect(iconsIn(null)).toEqual([])
		expect(iconsIn({icons: 'mdi:star'})).toEqual([])
	})
})

describe('searching', () => {
	it('asks nothing for nothing written', async () => {
		const {asked, fetch} = answering(['mdi:star'])
		expect(await searchIcons('  ', {fetch})).toEqual([])
		expect(await searchIcons('mdi:', {fetch})).toEqual([])
		expect(asked).toEqual([])
	})

	it('gives what is found, and asks once for the same thing', async () => {
		const {asked, fetch} = answering(['mdi:heart', 'ph:heart'])
		expect(await searchIcons('heart', {fetch})).toEqual(['mdi:heart', 'ph:heart'])
		expect(await searchIcons('Heart ', {fetch})).toEqual(['mdi:heart', 'ph:heart'])
		expect(asked.length).toBe(1)
	})

	it('throws where the search does not answer, and asks again next time', async () => {
		const failing = answering([], false)
		await expect(searchIcons('cloud', {fetch: failing.fetch})).rejects.toThrow('500')
		const {fetch} = answering(['mdi:cloud'])
		expect(await searchIcons('cloud', {fetch})).toEqual(['mdi:cloud'])
	})
})
