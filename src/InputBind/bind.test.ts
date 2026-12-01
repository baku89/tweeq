import {describe, expect, it} from 'vitest'

import {bindOfEvent, sameBind} from './bind'

describe('sameBind', () => {
	it('is one thing however a bind is spelled', () => {
		expect(sameBind('Cmd+Shift+E')).toBe(sameBind('shift+command+e'))
		expect(sameBind('alt+x')).toBe(sameBind('option+x'))
		expect(sameBind('command+d?repeat')).toBe(sameBind('command+d'))
		expect(sameBind('gamepad:a')).toBe('gamepad:a')
	})

	it('tells apart what is held', () => {
		expect(sameBind('command+e')).not.toBe(sameBind('command+shift+e'))
	})
})

describe('bindOfEvent', () => {
	const press = (init: KeyboardEventInit) => ({metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...init}) as KeyboardEvent

	it('is the keys that went down, a letter by where it is', () => {
		expect(bindOfEvent(press({key: 'e', code: 'KeyE', metaKey: true}))).toBe(sameBind('command+e'))
		// Option makes another character of it, which is still the same key.
		expect(bindOfEvent(press({key: '´', code: 'KeyE', altKey: true}))).toBe(sameBind('option+e'))
		expect(bindOfEvent(press({key: 'Enter', code: 'Enter'}))).toBe(sameBind('enter'))
	})
})
