import {describe, expect, it} from 'vitest'

import {menuItemsMatching, nextMenuIndex} from './items'
import type {MenuItem} from './Menu.vue'

const perform = () => {}
const items: MenuItem[] = [
	{label: 'Copy', perform},
	{label: 'Paste', perform},
	{separator: true},
	{
		label: 'Arrange',
		children: [
			{label: 'Bring to Front', perform},
			{label: 'Send to Back', perform},
		],
	},
	{label: 'Make into a Function', perform},
]
const labels = (typed: string) => menuItemsMatching(items, typed).map(item => ('label' in item ? item.label : '-'))

describe('what of a menu answers to what is typed', () => {
	it('is the menu as it is, with nothing typed', () => {
		expect(menuItemsMatching(items, '')).toBe(items)
		expect(menuItemsMatching(items, '  ')).toBe(items)
	})

	it('is each command that has it, without what only divides them', () => {
		expect(labels('pa')).toEqual(['Paste'])
		expect(labels('COPY')).toEqual(['Copy'])
		expect(labels('zzz')).toEqual([])
	})

	it('has what is in a submenu too, said with what it is under, and opening nothing', () => {
		expect(labels('front')).toEqual(['Arrange › Bring to Front'])
		const [found] = menuItemsMatching(items, 'front')
		expect(found && 'children' in found).toBe(false)
		// What a submenu is called finds what is in it, after anything found by itself.
		expect(labels('arr')).toEqual(['Arrange › Bring to Front', 'Arrange › Send to Back'])
	})

	it('has the nearest first: at the start, then at the start of a word, then anywhere, then its letters in order', () => {
		expect(labels('f')).toEqual(['Arrange › Bring to Front', 'Make into a Function'])
		expect(labels('to')).toEqual(['Arrange › Bring to Front', 'Arrange › Send to Back', 'Make into a Function'])
		expect(labels('mkfn')).toEqual(['Make into a Function'])
	})
})

describe('which item is lit next', () => {
	it('goes past what divides them, and around at either end', () => {
		expect(nextMenuIndex(items, -1, 1)).toBe(0)
		expect(nextMenuIndex(items, -1, -1)).toBe(4)
		expect(nextMenuIndex(items, 1, 1)).toBe(3)
		expect(nextMenuIndex(items, 3, -1)).toBe(1)
		expect(nextMenuIndex(items, 4, 1)).toBe(0)
		expect(nextMenuIndex([{separator: true}], -1, 1)).toBe(-1)
		expect(nextMenuIndex([], -1, 1)).toBe(-1)
	})
})
