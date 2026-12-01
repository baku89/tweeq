import type {Curve} from '@qnu/curve'

import type {InputProps} from '../types'
import type {ColorMix} from './space'
import type {Domain} from './view'

export interface InputGradientProps extends InputProps {
	/** The ramp: a curve of colors, as CSS says them. */
	modelValue: Curve<string>
	/** The stops that are selected, by where they are among the keys. */
	selection?: readonly number[]
	/** What of `t` the bar is across. 0 to 1 unless it says. */
	domain?: Domain
	/** What the colors are mixed in. Oklab unless it says, as in CSS. */
	mix?: ColorMix
	/** Without the midpoints between stops, where an ease is not something that can be kept. */
	plainStops?: boolean
	/** Without the fields for what is selected. */
	plain?: boolean
}
