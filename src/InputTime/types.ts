import {type InputBoxProps} from '../types'

export type TimeFormat = 'frames' | 'timecode'

export type InputTimeProps = InputBoxProps & {
	/** Frames in a second, which need not be a whole number: 29.97 is counted by thirties. */
	frameRate?: number
	/** As a timecode, it leaves out names to stay near the clock, at a rate that can: 29.97, 59.94. */
	dropFrame?: boolean
	min?: number
	max?: number
	/** Value restored by the right-click "Reset to Default" menu item. */
	default?: number
}
