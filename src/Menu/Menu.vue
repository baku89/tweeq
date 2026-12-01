<script setup lang="ts">
import type {IconSequence} from 'bndr-js'
import {
	computed,
	inject,
	onBeforeUnmount,
	onMounted,
	provide,
	ref,
	useTemplateRef,
	watch,
} from 'vue'

import {BindIcon} from '../BindIcon'
import {Icon} from '../Icon'
import Popover from '../Popover/Popover.vue'
import {useThemeStore} from '../stores/theme'
import {menuItemsMatching, nextMenuIndex} from './items'

interface BaseMenu {
	icon?: string
	label: string
	shortLabel?: string
	/** Said after the label, quieter, as what it comes to. */
	detail?: string
	/** The color of what it says, as one kind of item is told from the rest. */
	color?: string
	perform?: () => void
	children?: MenuItem[]
}

export interface MenuCommand extends BaseMenu {
	perform: () => void
	bindIcon?: IconSequence
	/**
	 * It is something that is so or not, and choosing it has it the other way: a box at its end,
	 * ticked where it is so, and with the tick only faintly there where it is not.
	 */
	checked?: boolean
	/**
	 * Something at the end of it to take hold of and pull away, as a link is pulled onto what it
	 * is to: pressing it starts that, from where it was pressed, and the menu closes behind it.
	 */
	drag?: {icon: string; start: (event: PointerEvent) => void}
}

export interface MenuGroup extends BaseMenu {
	children: MenuItem[]
}

// A non-interactive divider between groups of items.
export interface MenuSeparator {
	separator: true
}

export type MenuItem = MenuCommand | MenuGroup | MenuSeparator

interface Props {
	items: MenuItem[]
}

const props = defineProps<Props>()

// Bubbles up when a command is chosen, so the whole menu chain can close (this
// replaces floating-vue's v-close-popper.all now that menus use Tweeq Popover).
const emit = defineEmits<{close: []}>()

function onClick(menu: MenuItem) {
	if ('perform' in menu && menu.perform) {
		menu.perform()
		emit('close')
	}
}

/** What is pulled away from an item goes on from under the pointer, with the menu gone. */
function onDragPress(start: (event: PointerEvent) => void, event: PointerEvent) {
	if (event.button !== 0) return
	start(event)
	emit('close')
}

const theme = useThemeStore()

const hoverIndex = ref(-1)

// --- Typing narrows it ---------------------------------------------------------
// A menu takes what is typed while it is open, as a dropdown does, so that a long
// one is got through without reading it all: what answers to it is listed, the
// nearest first, with what is in its submenus among the rest. Only the menu that
// was opened listens, and not the submenus that open out of it.
const NESTED = 'TqMenuNested'
const nested = inject(NESTED, false)
provide(NESTED, true)

const query = ref('')
const shown = computed(() => menuItemsMatching(props.items, query.value))

/** Light the item at `index`, as the pointer coming onto it does. */
function light(index: number) {
	hoverIndex.value = index
	candidateIndex.value = index
	$lists.value?.[index]?.scrollIntoView({block: 'nearest'})
}

// What is nearest is what Enter takes, as soon as anything is typed.
watch(query, typed => light(typed === '' ? -1 : nextMenuIndex(shown.value, -1, 1)), {
	flush: 'post',
})

function onKey(e: KeyboardEvent) {
	// Only while it is there to be seen, and not for a shortcut or a letter still being composed.
	if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return
	if (($menuRoot.value?.getClientRects().length ?? 0) === 0) return
	const taken = () => {
		e.preventDefault()
		e.stopPropagation()
	}
	if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
		taken()
		light(nextMenuIndex(shown.value, hoverIndex.value, e.key === 'ArrowDown' ? 1 : -1))
	} else if (e.key === 'Enter') {
		const item = shown.value[hoverIndex.value]
		if (!item || 'separator' in item || !item.perform) return
		taken()
		onClick(item)
	} else if (e.key === 'Backspace') {
		if (query.value === '') return
		taken()
		query.value = query.value.slice(0, -1)
	} else if (e.key === 'Escape') {
		// The first press takes back what was typed, and the next closes the menu as it would.
		if (query.value === '') return
		taken()
		query.value = ''
	} else if (e.key.length === 1) {
		if (e.key === ' ' && query.value === '') return
		taken()
		query.value += e.key
	}
}

onMounted(() => {
	if (!nested) window.addEventListener('keydown', onKey, true)
})
onBeforeUnmount(() => {
	if (!nested) window.removeEventListener('keydown', onKey, true)
})

const $menuRoot = useTemplateRef<HTMLElement>('$menuRoot')
const $lists = useTemplateRef<HTMLLIElement[]>('$lists')
const $childMenu = useTemplateRef<{getRoot: () => HTMLElement | null}>(
	'$childMenu'
)

// Expose the root <ul> so a parent menu can measure this submenu for its safe
// triangle (the component is multi-root, so $el isn't reliably the <ul>).
defineExpose({getRoot: () => $menuRoot.value})

const $childReference = computed(() => {
	if (hoverIndex.value === -1) return null

	return $lists.value?.[hoverIndex.value] ?? null
})

const childItems = computed(() => {
	const item = shown.value[hoverIndex.value]
	return item && 'children' in item ? (item.children ?? null) : null
})

// --- "Safe triangle" submenu navigation ---------------------------------------
// While a submenu is open, let the cursor cut diagonally across sibling items to
// reach it without the submenu closing. Each move we test whether the cursor is
// travelling *into* the submenu: it's inside the triangle (beam) fanned from the
// previous cursor position to the submenu's near edge. While so, sibling hovers
// are ignored; the moment the cursor leaves that beam, the hovered sibling wins.
type Pt = {x: number; y: number}
let pointer: Pt = {x: 0, y: 0}
let prevPointer: Pt = {x: 0, y: 0}
// Item currently under the cursor (may differ from hoverIndex while in the beam).
const candidateIndex = ref(-1)

function submenuIsOpen() {
	const cur = shown.value[hoverIndex.value]
	return hoverIndex.value !== -1 && !!cur && 'children' in cur && !!cur.children
}

// The submenu's vertical edge facing the cursor (handles a left-flipped submenu).
function submenuEdge(): {c1: Pt; c2: Pt} | null {
	const el = $childMenu.value?.getRoot()
	if (!el) return null
	const r = el.getBoundingClientRect()
	const edgeX = r.left >= pointer.x ? r.left : r.right
	return {c1: {x: edgeX, y: r.top}, c2: {x: edgeX, y: r.bottom}}
}

// Is the cursor travelling toward the submenu — i.e. inside the beam fanned from
// the previous cursor position to the submenu's near edge?
function headingToSubmenu(at: Pt): boolean {
	const e = submenuEdge()
	return !!e && inTriangle(at, prevPointer, e.c1, e.c2)
}

function commitHover(index: number) {
	hoverIndex.value = index
}

function onItemEnter(index: number, e: PointerEvent) {
	candidateIndex.value = index
	pointer = {x: e.clientX, y: e.clientY}
	if (!submenuIsOpen() || !headingToSubmenu(pointer)) commitHover(index)
}

function onPointerMove(e: PointerEvent) {
	pointer = {x: e.clientX, y: e.clientY}

	// Left the beam toward the submenu → let the item the cursor is actually over
	// take over.
	if (
		submenuIsOpen() &&
		!headingToSubmenu(pointer) &&
		candidateIndex.value !== -1 &&
		candidateIndex.value !== hoverIndex.value
	) {
		commitHover(candidateIndex.value)
	}

	prevPointer = pointer
}

function onPointerLeave() {
	candidateIndex.value = -1
}

function inTriangle(p: Pt, a: Pt, b: Pt, c: Pt): boolean {
	const cross = (p1: Pt, p2: Pt, p3: Pt) =>
		(p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y)
	const d1 = cross(p, a, b)
	const d2 = cross(p, b, c)
	const d3 = cross(p, c, a)
	const neg = d1 < 0 || d2 < 0 || d3 < 0
	const pos = d1 > 0 || d2 > 0 || d3 > 0
	return !(neg && pos)
}
</script>

<template>
	<ul
		ref="$menuRoot"
		class="TqMenu"
		@pointermove="onPointerMove"
		@pointerleave="onPointerLeave"
	>
		<li v-if="query !== ''" class="filter">
			<Icon class="icon" icon="mdi:magnify" />
			<span class="typed">{{ query }}</span>
		</li>
		<li v-if="query !== '' && shown.length === 0" class="none">No match</li>
		<template v-for="(menu, index) in shown" :key="index + '_item'">
			<li v-if="'separator' in menu" ref="$lists" class="separator" />
			<li
				v-else
				ref="$lists"
				class="menu"
				:class="{
					active: index === hoverIndex && candidateIndex === index,
					'submenu-open':
						index === hoverIndex &&
						candidateIndex !== index &&
						'children' in menu,
				}"
				:style="menu.color ? {'--tq-menu-item-color': menu.color} : undefined"
				@click="onClick(menu)"
				@pointerenter="onItemEnter(index, $event)"
			>
				<Icon v-if="menu.icon" class="icon" :icon="menu.icon" />
				<span v-else />
				<div class="label-container">
					<span class="label">{{ menu.shortLabel ?? menu.label }}</span>
					<span v-if="menu.detail" class="detail">{{ menu.detail }}</span>
					<BindIcon
						v-if="'bindIcon' in menu && menu.bindIcon"
						class="bind-icon"
						:icon="menu.bindIcon"
					/>
					<span
						v-if="'checked' in menu && menu.checked !== undefined"
						class="check"
						:class="{checked: menu.checked}"
					>
						<Icon icon="mdi:check-bold" />
					</span>
					<span
						v-if="'drag' in menu && menu.drag"
						class="drag-grip"
						@pointerdown.stop.prevent="onDragPress(menu.drag.start, $event)"
						@click.stop
					>
						<Icon :icon="menu.drag.icon" />
					</span>
					<Icon
						v-if="'children' in menu"
						class="group-chevron"
						icon="mdi:chevron-right"
					/>
				</div>
			</li>
		</template>
	</ul>
	<Popover
		v-if="$childReference && childItems"
		:reference="$childReference"
		placement="right-start"
		:open="true"
		:offset="{crossAxis: -theme.popupPadding}"
		:lightDismiss="false"
	>
		<Menu ref="$childMenu" :items="childItems" @close="emit('close')" />
	</Popover>
</template>

<style lang="stylus" scoped>
@import '../common.styl'

.TqMenu
	display flex
	flex-direction column
	popup-style()
	display grid
	grid-template-columns min-content 1fr

.filter
	grid-column 1 / 3
	display grid
	grid-template-columns subgrid
	align-items center
	height calc(var(--tq-input-height) + 4px)
	margin-bottom 3px
	padding 2px 6px
	border-bottom 1px solid var(--tq-color-border)
	color var(--tq-color-text-mute)

	.typed
		color var(--tq-color-text)
		white-space pre

		// Where the next letter goes.
		&::after
			content ''
			display inline-block
			width 1px
			height 1em
			margin-left 1px
			background var(--tq-color-accent)
			vertical-align text-bottom

.none
	grid-column 1 / 3
	padding 2px 6px
	height calc(var(--tq-input-height) + 4px)
	line-height var(--tq-input-height)
	color var(--tq-color-text-mute)

.separator
	grid-column 1 / 3
	height 1px
	margin 3px 6px
	background var(--tq-color-border)

.menu
	grid-column 1 / 3
	display grid
	grid-template-columns subgrid
	padding 2px 6px
	height calc(var(--tq-input-height) + 4px)
	line-height var(--tq-input-height)
	align-items center
	border-radius var(--tq-radius-input)
	color var(--tq-menu-item-color, inherit)

	// Highlight is driven by hoverIndex (not :hover) so the safe-triangle can keep
	// the open item lit while the cursor cuts across siblings toward the submenu.
	// Open-submenu parent: neutral; a plain focused command: accent.
	&.submenu-open
		background var(--tq-color-neutral)

	&.active
		background var(--tq-color-accent)
		color var(--tq-color-on-accent)

.icon
	margin-right 8px

.label-container
	display flex
	justify-content center
	align-items center

.label
	flex-grow 1
	margin-right 1em
	// Items have a fixed height: a wrapped label would overprint the next one.
	white-space nowrap

.bind-icon
	opacity .5

.detail
	margin-right 1em
	opacity .6
	font-family var(--tq-font-numeric)
	font-variant-numeric tabular-nums
	white-space nowrap

.group-chevron
	margin-right -6px

// A box to tick, as InputCheckbox is, small enough for a row of a menu.
.check
	display flex
	align-items center
	justify-content center
	width 16px
	height 16px
	margin-right -2px
	border-radius 4px
	background var(--tq-color-input)
	box-shadow inset 0 0 0 1px var(--tq-color-border)
	font-size 12px

	// Not so: the tick is still there to be seen, so that this reads as a box to tick.
	:deep(svg), :deep(.TqIcon)
		opacity .3
		color var(--tq-color-text)

	&.checked
		background var(--tq-color-accent)
		box-shadow none

		:deep(svg), :deep(.TqIcon)
			opacity 1
			color var(--tq-color-on-accent)

	// On the row the pointer is over, which is the accent itself.
	.menu.active &.checked
		background var(--tq-color-on-accent)

		:deep(svg), :deep(.TqIcon)
			color var(--tq-color-accent)

// As large as the box of what is ticked, and in line with it down the menu.
.drag-grip
	display flex
	align-items center
	justify-content center
	width 16px
	height 16px
	margin-right -2px
	border-radius 4px
	cursor grab

	&:hover
		background var(--tq-color-on-accent)
		color var(--tq-color-accent)
</style>
