import type {MenuItems} from '../Menu'
import type {InputBoxProps} from '../types'

export type ColorChannel = 'r' | 'g' | 'b' | 'a' | 'h' | 's' | 'v'
export type ColorPicker =
	| ColorChannel // For slider
	| `${ColorChannel}${ColorChannel}` // For 2D pad
export type ColorSpace = 'rgb' | 'hsv' | 'hex'

export function colorChannelToIndex(channel: ColorChannel): number {
	switch (channel) {
		case 'r':
			return 0
		case 'g':
			return 1
		case 'b':
			return 2
		case 'a':
			return 3
		case 'h':
			return 4
		case 's':
			return 5
		case 'v':
			return 6
	}
}

export type RGB = {r: number; g: number; b: number}
export type RGBA = [r: number, g: number, b: number, a: number]
export type HSV = {h: number; s: number; v: number}
export type HSVA = {h: number; s: number; v: number; a: number}

export type Channels = {
	r: number
	g: number
	b: number
	a: number
	h: number
	s: number
	v: number
}

export type ColorPickerComponent =
	| [type: 'slider', axis: ColorChannel]
	| [type: 'pad', axes: [ColorChannel, ColorChannel]]
	| [type: 'values']
	| [type: 'presets']

/**
 * A color offered to be picked as it is: the color alone, or one that is called something and
 * does more than give its color when picked, as a name for a color is referred to rather than
 * copied.
 */
export type ColorPreset =
	| string
	| {
			readonly color: string
			/** What it is called, said to whoever rests on it. */
			readonly label?: string
			/** What picking it does, in place of giving its color. */
			readonly pick?: () => void
	  }

export const DefaultColorPickers: ColorPickerComponent[] = [
	['pad', ['s', 'v']],
	['slider', 'h'],
	['slider', 'a'],
	['values'],
]

export interface InputColorProps extends InputBoxProps {
	alpha?: boolean
	pickers?: ColorPickerComponent[]
	presets?: ColorPreset[]
	/**
	 * The colors it stands for, where it is the color of several things that differ: it shows
	 * them side by side in place of the one, and says that they are mixed in place of its code.
	 * What is chosen is still one color, for all of them.
	 */
	mixed?: readonly string[]
	/**
	 * A drag changes each of `mixed` by as much, as it does each of several inputs selected
	 * together, and says what they come to by `update:mixed`, in their order: it is then not said
	 * by `update:modelValue`, which would have them all be one color.
	 */
	mixedRelative?: boolean
	/** What its right-click menu has, on its code and on how opaque it is. */
	menuItems?: MenuItems
}
