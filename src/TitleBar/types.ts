import type {TooltipValue} from '../Tooltip'

export interface TitleBarProps {
	name: string
	/**
	 * URL to the icon image.
	 */
	icon: string
}

export interface TitleBarStatusProps {
	/** Icon of the trigger, e.g. `mdi:led-strip-variant`. */
	icon: string
	/** Lit while on / connected; `undefined` for neither lit nor dimmed. */
	active?: boolean
	/**
	 * Colors the state: `error` and `warning` tint the icon too, `busy` (running)
	 * only the state text.
	 */
	tone?: 'error' | 'warning' | 'busy'
	tooltip?: TooltipValue
	/** Heading of the popover. */
	title: string
	/** Muted text beside the heading, e.g. "Connected (CP210x)". */
	state?: string
	/** A red row under the heading. */
	error?: string
	/** Width of the popover's content. */
	width?: string
}
