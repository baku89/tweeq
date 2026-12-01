import {type InputBoxProps, type InputTheme} from '../types'

export interface InputIconProps extends InputBoxProps {
	theme?: InputTheme
	/** Shown while nothing is written. */
	placeholder?: string
	/** How many icons a search lists at most. */
	limit?: number
}
