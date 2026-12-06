export type ColorMode = 'light' | 'dark'

export type CSSNumber = number

export interface ThemeOptions {
	appearance: ColorMode
	accent: string
	gray: string
	background: string
}

export interface Theme {
	// Colors

	/** The accent color */
	colorAccent: string

	/** The color of the text on the accent color */
	colorOnAccent: string

	/** The hover color of the accent color */
	colorAccentHover: string

	/** Soft colors of the accent color, can be used as background of the input box, such as bar of the input number */
	colorAccentSoft: string

	/** Hover colors of the soft accent color */
	colorAccentSoftHover: string

	/** Background color of the app */
	colorBackground: string

	/** Colors of the text on the background color */
	colorText: string

	/** Colors for muted texts, such as "inactive menu" or "info texts" */
	colorTextMute: string

	/** Color for subtle text, such as as "placeholders" or "caret icon". */
	colorTextSubtle: string

	// Surface
	colorSurface: string

	/** The color of the border, such as the border of disabled input */
	colorBorder: string

	/** The subtle color of the border, such as scales of the input number */
	colorBorderSubtle: string

	/** The color of the shadow, such as the shadow of the dropdown */
	colorShadow: string

	/** The shadow of what floats over the rest, in a box-shadow or a drop-shadow() */
	shadowPopup: string

	// Input

	/** Background of the input box */
	colorInput: string
	/** Background of the input box when hovered */
	colorInputHover: string

	// Neutral

	/** Background of an achromatic filled button */
	colorNeutral: string
	/** Background of an achromatic filled button when hovered */
	colorNeutralHover: string

	// Selection
	colorSelection: string
	colorOnSelection: string

	// Semantic Colors — derived from the curated palette (see theme/palette.ts),
	// nudged slightly toward the accent. `*Soft` are tinted backgrounds; the
	// plain token is text-on-background; `colorRec` is a vivid solid fill.
	colorError: string
	colorOnError: string
	colorErrorSoft: string
	colorWarning: string
	colorOnWarning: string
	colorWarningSoft: string
	colorSuccess: string
	colorSuccessSoft: string
	colorInfo: string
	colorInfoSoft: string
	colorRec: string
	colorAffirmative: string

	// Hues, as text on the background: told apart, and neither right nor wrong.
	colorHueRed: string
	colorHueOrange: string
	colorHueYellow: string
	colorHueGreen: string
	colorHueTeal: string
	colorHueCyan: string
	colorHueBlue: string
	colorHuePurple: string
	colorHueMagenta: string

	// Font
	fontCode: string
	fontHeading: string
	fontUi: string
	fontNumeric: string

	// UI Metrics
	rem: number

	// Border Radius
	radiusInput: number
	radiusPane: number
	radiusPopup: number

	iconSize: number

	// Input
	inputHeight: number
	/** Min width for an input's full (non-compact) form. See the theme store. */
	inputComfortableWidth: number

	// Gap scale, named by how related the separated things are (tightest →
	// loosest). See the theme store for values.
	gapGroup: number
	gapRelated: number
	gapControl: number
	gapSection: number

	// Popup
	popupWidth: number
	popupPadding: number
	/** Shared backdrop blur radius for popup surfaces */
	popupBlur: number

	// Pane
	panePadding: number
	/** Gutter between a top-layer pane/modal and the viewport edge */
	paneMargin: number
	scrollbarWidth: number

	// Transition
	hoverTransitionDuration: string
	activeTransitionDuration: string
}
