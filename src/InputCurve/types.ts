import type {Curve} from '@qnu/curve'

import type {InputProps} from '../types'

export interface InputCurveProps extends InputProps {
	modelValue: Curve<number>
	/** The keys that are selected, by where they are among the keys. */
	selection?: readonly number[]
	/** What the graph is of: the value, or how fast it changes. The value unless it says. */
	graph?: 'value' | 'speed'
	/** Without the fields for what is selected, below the graph. */
	plain?: boolean
}
