/**
 * A bind as it is written: keys held together, as `command+s` is, or a button of a
 * gamepad, as `gamepad:a` is. This is what an action's `bind` is given, and what
 * InputBind captures.
 */

import {Gamepad, type GlyphedObservable, type Glyphs} from '@qnu/io'
import {rising} from '@qnu/io/operators'
import type {Observable} from 'rxjs'
import {ref} from 'vue'

/**
 * Whether a bind is being captured: while it is, what is pressed is for whoever is
 * capturing, and no shortcut is to act on it.
 */
export const capturingBind = ref(false)

/** Keys that are only held with others, and are no bind by themselves. */
const MODIFIERS: ReadonlySet<string> = new Set(['shift', 'command', 'ctrl', 'control', 'option', 'alt'])

/** Whether `key` is only held with others. */
export const isModifier = (key: string): boolean => MODIFIERS.has(key)

/**
 * The bind that the keys held make once `key` goes down, or null while only
 * modifiers are held: a bind is done when something other than those is pressed.
 */
export function bindOfKeys(key: string, pressed: Iterable<string>): string | null {
	if (isModifier(key)) return null
	const held = [...new Set(pressed)].filter(isModifier)
	return [...held, key].join('+')
}

/** The bind of a gamepad's button. */
export const bindOfButton = (name: string | number): string => `gamepad:${name}`

/** What a bind is of: the keys, or the button of a gamepad. Null for none. */
export function partsOfBind(bind: string): {kind: 'keys' | 'gamepad'; value: string} | null {
	const written = bind.trim()
	if (written === '') return null
	return written.startsWith('gamepad:')
		? {kind: 'gamepad', value: written.slice('gamepad:'.length)}
		: {kind: 'keys', value: written}
}

/** Each modifier by the one name it goes by here, however it is written. */
const MODIFIER_NAMES: Readonly<Record<string, string>> = {
	cmd: 'command',
	meta: 'command',
	command: 'command',
	ctrl: 'control',
	control: 'control',
	opt: 'option',
	alt: 'option',
	option: 'option',
	shift: 'shift',
}

/**
 * A bind as one thing however it is spelled, to tell whether two are the same: the modifiers by
 * one name each and in one order, then the key. `Cmd+S` and `command+s` are the same.
 */
export function sameBind(bind: string): string {
	const written = bind.trim().toLowerCase().replace(/\?.+$/, '')
	if (written.startsWith('gamepad:')) return written
	const parts = written.split('+').filter(part => part !== '')
	const modifiers = [...new Set(parts.flatMap(part => MODIFIER_NAMES[part] ?? []))].sort()
	const keys = parts.filter(part => MODIFIER_NAMES[part] === undefined)
	return [...modifiers, ...keys].join('+')
}

/** The bind that a key going down is, as `sameBind` writes it: a letter by where it is, whatever Option makes of it. */
export function bindOfEvent(event: KeyboardEvent): string {
	const key = /^Key[A-Z]$/.test(event.code)
		? event.code.slice(3)
		: /^Digit\d$/.test(event.code)
			? event.code.slice(5)
			: event.key
	return sameBind(
		[event.metaKey && 'command', event.ctrlKey && 'control', event.altKey && 'option', event.shiftKey && 'shift', key]
			.filter(Boolean)
			.join('+')
	)
}

/** Each press of the button of a gamepad that a bind names: by its name, or by its number. */
export function pressOfButton(name: string): Observable<void> {
	const button = /^\d+$/.test(name) ? Number(name) : name
	return Gamepad.button(button as Gamepad.ButtonName).pipe(rising())
}

/** How a bind is shown, if what it is made of says so. */
export const glyphOfBind = (bind?: Observable<unknown>): Glyphs | undefined =>
	(bind as Partial<GlyphedObservable<unknown>> | undefined)?.glyph
