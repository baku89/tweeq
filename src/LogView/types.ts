export interface LogLine {
	text: string
	/** Shown before the text and copied with it, e.g. `› ` for what was sent. */
	prefix?: string
	/** `strong` for what was sent, `accent` for notes of the app's own, `error`. */
	tone?: 'strong' | 'accent' | 'error'
}

export interface LogViewProps {
	lines: LogLine[]
	/** Draw only the last so many lines; all of them are still copied. */
	tail?: number
	/** Show a button that copies every line to the clipboard. */
	copyable?: boolean
	/** CSS max-height of the scrolling area. */
	maxHeight?: string
}
