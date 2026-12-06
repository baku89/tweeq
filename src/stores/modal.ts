import {defineStore} from 'pinia'
import {ref} from 'vue'

import {type Scheme} from '../InputComplex'
import {type ShowOptions} from '../PaneModalComplex/types'
import {
	type ModalTab,
	type PromptTabsFn,
	type TabsShowOptions,
} from '../PaneModalTabs/types'

export interface ConfirmOptions {
	/** Heading of the modal. */
	title?: string
	/** What is being asked, as paragraphs separated by blank lines. */
	message: string
	/** Label of the button that goes ahead. Default `OK`. */
	confirmLabel?: string
	/** Label of the button that does not. Default `Cancel`. */
	cancelLabel?: string
	/** The going ahead destroys something: its button is in the error color. */
	destructive?: boolean
}

export type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>

export type PromptFn = <T extends Record<string, unknown>>(
	defaultValue: T,
	scheme: Scheme<T>,
	options?: ShowOptions
) => Promise<T | null>

const NO_UI =
	'No modal UI. Wrap your app with TweeqProvider once, or use the App / Viewport layout which includes it.'

export const useModalStore = defineStore('modal', () => {
	const delegate = ref<PromptFn | null>(null)
	const tabsDelegate = ref<PromptTabsFn | null>(null)
	const confirmDelegate = ref<ConfirmFn | null>(null)

	function registerConfirm(fn: ConfirmFn | null) {
		confirmDelegate.value = fn
	}

	/**
	 * Ask whether to go ahead, in a modal rather than the browser's confirm(), which
	 * blocks the page and swallows the keyups that come during it. Resolves true to go ahead.
	 */
	const confirm: ConfirmFn = async options => {
		if (typeof window === 'undefined') {
			throw new Error('modal.confirm is only available in the browser')
		}
		const fn = confirmDelegate.value
		if (!fn) throw new Error(NO_UI)
		return fn(options)
	}

	function registerPrompt(fn: PromptFn | null) {
		delegate.value = fn
	}

	function registerPromptTabs(fn: PromptTabsFn | null) {
		tabsDelegate.value = fn
	}

	const prompt: PromptFn = async (defaultValue, scheme, options) => {
		if (typeof window === 'undefined') {
			throw new Error('modal.prompt is only available in the browser')
		}
		const fn = delegate.value
		if (!fn) throw new Error(NO_UI)
		return fn(defaultValue, scheme, options)
	}

	// A tabbed modal: each tab is either an InputComplex scheme (applied live) or
	// an arbitrary component. Resolves when the modal is closed.
	async function promptTabs(tabs: ModalTab[], options?: TabsShowOptions) {
		if (typeof window === 'undefined') {
			throw new Error('modal.promptTabs is only available in the browser')
		}
		const fn = tabsDelegate.value
		if (!fn) throw new Error(NO_UI)
		return fn(tabs, options)
	}

	return {
		prompt,
		promptTabs,
		confirm,
		registerPrompt,
		registerPromptTabs,
		registerConfirm,
	}
})
