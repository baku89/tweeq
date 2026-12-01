import type {ComputedRef, InjectionKey} from 'vue'

import type {MenuItems} from '../Menu'
import type {TooltipValue} from '../Tooltip/vTooltip'
import type {TreeDropPosition} from './treeDrop'

export interface ParameterGroupProps {
	name: string
	label: string
	icon?: string
	/**
	 * Whether the heading folds the group away. When omitted, the container
	 * decides (ParameterGroupCollapsibleKey), and without one it is collapsible.
	 */
	collapsible?: boolean
}

/**
 * Provided by a container whose groups should (not) be collapsible — a
 * PaneTab shows one panel at a time, so there is nothing to fold out of the
 * way. A group's own `collapsible` prop wins.
 */
export const ParameterGroupCollapsibleKey: InjectionKey<boolean> = Symbol(
	'parameterGroupCollapsible'
)

export interface ParameterProps {
	label?: string
	icon?: string
	/**
	 * Explanatory tooltip shown when hovering the label — handy for cryptic
	 * abbreviations ("Apr.", "C.Temp."). A bare string shows as plain text (the
	 * spelled-out term, e.g. "Aperture"); pass `{title, description}` for the
	 * structured two-line layout, or `{content, html}` for rich markup.
	 */
	hint?: TooltipValue
}

/**
 * How deep a ParameterTreeItem is. Items nest through the `children` slot but
 * render flat, so that every value stays in the one column of the grid.
 */
export const ParameterTreeDepthKey: InjectionKey<number> = Symbol(
	'parameterTreeDepth'
)

/** What an item tells its tree, for a drag to work out where it could land. */
export interface ParameterTreeItemHandle {
	readonly depth: number
	id(): string | undefined
	open(): boolean
	expandable(): boolean
	element(): HTMLElement | undefined
}

export const ParameterTreeContextKey: InjectionKey<{
	register(item: ParameterTreeItemHandle): () => void
	insideId: ComputedRef<string | null>
	/** The width of the value column, or 0 until it has been measured. */
	valueWidth: ComputedRef<number>
}> = Symbol('parameterTreeContext')

export interface ParameterTreeProps {
	/** What to keep its label column's width under. */
	name: string
	/** The width of the label column, until it is resized. */
	labelWidth?: number
	/**
	 * Whether `source` can go `position` of `target`. Without it, items cannot be
	 * dragged around the tree. Items with a `dragId` are what can be dragged.
	 */
	canDrop?: (
		source: string,
		target: string,
		position: TreeDropPosition
	) => boolean
	/**
	 * Its items are only pulled out of it, to somewhere else, and never land among its rows:
	 * the rows stay as they are, and what is pulled goes with the pointer by name, to be let
	 * go of as `moveOut`. It needs no `canDrop`.
	 */
	pullOnly?: boolean
}

export interface ParameterTreeItemProps {
	label: string
	icon?: string
	hint?: TooltipValue
	/** Whether it has a chevron and shows its `children` slot while open. */
	expandable?: boolean
	/**
	 * What a row that does not open has where its chevron would be: an icon, or a dot with `''`.
	 * It is pressed as the chevron is (`markPress`), and a click on it is `markClick`.
	 */
	mark?: string
	/** An icon in place of the chevron or the mark for now, as while something is pulled from it. */
	markAs?: string
	/** The color of the chevron or the mark, where it says something by it. Its own gray, without. */
	markColor?: string
	/**
	 * What kind of thing the mark stands for, by its shape: one value is a dot, many a square, a
	 * function a diamond in the colors of what it takes and gives, and what holds a value of another
	 * kind that kind's dot in a ring. A dot, without.
	 */
	markShape?: 'value' | 'many' | 'function' | 'holds'
	/** The colors of what a function mark takes, and what it gives, either side of it. */
	markTakes?: string
	markGives?: string
	/** The chevron or the mark is lit, as what something is being chosen for. */
	markActive?: boolean
	/** What to say of the mark where the pointer rests on it. */
	markHint?: TooltipValue
	selected?: boolean
	/** The label is what drags the item, in a `handleless` InputArray. */
	sortHandle?: boolean
	/** The label drags the item around its ParameterTree, which knows it by this. */
	dragId?: string
	/** Its label is a name that is there to be changed, by setting `renaming`. */
	renamable?: boolean
	/** A + at the end of the label, which emits `add`. Says what it adds. */
	addLabel?: string
	/** What to edit, while `renaming`, if it is not the label as shown. */
	labelSource?: string
	/** Whether a name is fine, while `renaming`. */
	canRename?: (name: string) => boolean
	/** What a space goes in as, while `renaming`, for a name that cannot have one. */
	renameSpaceAs?: string
	/** The label stands out from those of the others. */
	emphasized?: boolean
	/**
	 * How the guide along its children ends, which says what holds them. It goes down from under
	 * the tip of the chevron, from the top of the first child to the middle of the last, and turns
	 * in to it there: with a corner that is `square` (the default), as a `[` is, or `round`, as a
	 * `(` is. A `brace` goes along all of them, as a `{` does. With `none` there is no guide, as
	 * where the children say how they go together themselves, by `arrow`.
	 */
	guide?: 'square' | 'round' | 'brace' | 'none'
	/**
	 * What is under it is one thing, in parts, as the numbers of a point are: the inputs of its
	 * rows go together into one column, with only its outer corners round, as an `InputGroup` is.
	 */
	joined?: boolean
	/**
	 * An arrow into it from the row before it, as what that one gives goes on into this one:
	 * `dashed` for a row that is not there yet, as one that adds a step is.
	 */
	arrow?: 'solid' | 'dashed'
	/** The menu on the label. Right-clicking also selects. */
	menuItems?: MenuItems
	/**
	 * What a double click on it does in place of opening or closing it, as going into it does.
	 * It opens and closes it as ever if this says that it did nothing.
	 */
	activate?: () => boolean
}
