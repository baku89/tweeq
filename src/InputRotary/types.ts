import type {MenuItems} from '../Menu'
import type {InputBoxProps} from '../types'

export interface InputRotaryProps extends InputBoxProps {
	snap?: number
	angleOffset?: number
	/** Extra right-click menu items, below "Normalize". */
	menuItems?: MenuItems
}
