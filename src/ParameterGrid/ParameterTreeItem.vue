<script setup lang="ts">
import {
	computed,
	inject,
	nextTick,
	onBeforeUnmount,
	provide,
	ref,
	useTemplateRef,
	watch,
} from 'vue'

import {Icon} from '../Icon'
import {InputTextBase} from '../InputTextBase'
import {Menu, type MenuItem, menuItemsOf} from '../Menu'
import {Popover} from '../Popover'
import {vTooltip} from '../Tooltip'
import Parameter from './Parameter.vue'
import {
	ParameterTreeContextKey,
	ParameterTreeDepthKey,
	type ParameterTreeItemProps,
} from './types'

const props = defineProps<ParameterTreeItemProps>()

const open = defineModel<boolean>('open', {default: false})

const renaming = defineModel<boolean>('renaming', {default: false})

const emit = defineEmits<{
	/** By a press, or by opening its menu, which is `contextmenu`. */
	select: [event: MouseEvent]
	/** The label itself was pressed, rather than the rest of the row. */
	nameClick: []
	/** A new name was confirmed. Nothing changes as it is typed. */
	rename: [name: string]
	add: []
	/** The chevron, or the mark in its place, was pressed: before any click, for it to be pulled from. */
	markPress: [event: PointerEvent]
	/** The mark of a row that does not open was clicked. A chevron opens the row instead. */
	markClick: [event: MouseEvent]
}>()

defineSlots<{
	/** The value column. */
	default?: () => any
	/** At the end of the label column. */
	labelEnd?: () => any
	/** Items one level down, rendered while open. */
	children?: () => any
	/** Takes the place of the label and the value, across both columns. */
	wide?: () => any
}>()

const depth = inject(ParameterTreeDepthKey, 0)
provide(ParameterTreeDepthKey, depth + 1)

const $label = useTemplateRef<HTMLElement>('$label')

const $rename = useTemplateRef<{select: () => void}>('$rename')
const draftName = ref('')
const nameIsFine = computed(
	() => props.canRename === undefined || props.canRename(draftName.value)
)

// The label's underline goes on to be the input's, spreading out from its width.
const underlineFrom = ref('0')

watch(
	renaming,
	async on => {
		if (!on) return
		const name = $label.value?.querySelector('.name')
		if (name) underlineFrom.value = `${name.getBoundingClientRect().width}px`
		draftName.value = props.labelSource ?? props.label
		await nextTick()
		$rename.value?.select()
	},
	{immediate: true}
)


function confirmRename() {
	if (!renaming.value) return
	renaming.value = false
	const source = props.labelSource ?? props.label
	if (nameIsFine.value && draftName.value !== source) emit('rename', draftName.value)
}

function onRenameKey(event: KeyboardEvent) {
	if (event.key === 'Escape') {
		event.stopPropagation()
		renaming.value = false
	}
}

defineExpose({
	/** Bring the row into view. */
	scrollIntoView: () => $label.value?.scrollIntoView({block: 'nearest'}),
})

function onDoubleClick() {
	if (renaming.value || props.activate?.()) return
	if (props.expandable) open.value = !open.value
}

/**
 * Where the guide along the children ends: level with the middle of the last of them, measured
 * from the top of the first, as the last may be many lines tall and have children of its own under it.
 */
const $children = useTemplateRef<HTMLElement>('$children')
function measureGuide() {
	const children = $children.value
	if (!children) return
	const rows = children.querySelectorAll<HTMLElement>(
		`.TqParameterTreeItem[data-tq-depth="${depth + 1}"]`
	)
	joinInputs(rows)
	if (props.guide === 'brace' || props.guide === 'none') return
	// Where each has its chevron, or the mark or the gap in its place, is the middle of its first line.
	const at = rows[rows.length - 1]?.querySelector<HTMLElement>('.toggle')
	if (!at) {
		children.style.removeProperty('--guide-end')
		return
	}
	const {top, height} = at.getBoundingClientRect()
	const end = top + height / 2 - children.getBoundingClientRect().top
	children.style.setProperty('--guide-end', `${Math.round(end * 2) / 2}px`)
}
/**
 * Where each of `rows` is among them, said on where its input is, for that to round only the
 * corners that are outside of them all: while it is `joined`, and nothing of the kind otherwise.
 */
function joinInputs(rows: NodeListOf<HTMLElement>) {
	rows.forEach((row, i) => {
		const input = row.querySelector<HTMLElement>(':scope > .input')
		if (!input) return
		const position =
			!props.joined || rows.length < 2
				? null
				: i === 0
					? 'start'
					: i === rows.length - 1
						? 'end'
						: 'middle'
		if (position === null) input.removeAttribute('data-tq-block-position')
		else input.setAttribute('data-tq-block-position', position)
	})
}

/**
 * Measured once in the next frame, however many rows changed in this one: a row that changes by
 * being measured is then not measured again in the same frame, as the browser would warn of.
 */
let measuring = 0
function measureSoon() {
	if (measuring !== 0) return
	measuring = requestAnimationFrame(() => {
		measuring = 0
		measureGuide()
	})
}

let stopMeasuring: (() => void) | null = null
watch(
	$children,
	children => {
		stopMeasuring?.()
		stopMeasuring = null
		if (!children || ((props.guide === 'brace' || props.guide === 'none') && !props.joined)) return
		// Whenever a row comes or goes or changes its size, at any depth, as that moves the last one.
		const resized = new ResizeObserver(measureSoon)
		resized.observe(children)
		const changed = new MutationObserver(measureSoon)
		changed.observe(children, {childList: true, subtree: true})
		stopMeasuring = () => {
			resized.disconnect()
			changed.disconnect()
			cancelAnimationFrame(measuring)
			measuring = 0
		}
		measureGuide()
	},
	{flush: 'post'}
)
onBeforeUnmount(() => stopMeasuring?.())

const tree = inject(ParameterTreeContextKey, null)
const unregister = tree?.register({
	depth,
	id: () => props.dragId,
	open: () => open.value,
	expandable: () => props.expandable ?? false,
	element: () => $label.value?.closest<HTMLElement>('.TqParameterTreeItem') ?? undefined,
})
onBeforeUnmount(() => unregister?.())

const isDropTarget = computed(
	() => props.dragId !== undefined && tree?.insideId.value === props.dragId
)
const menuPosition = ref<[number, number] | null>(null)
// What the menu has in it, made once it is opened rather than each time the row is drawn.
const shownItems = ref<MenuItem[]>([])

function onContextMenu(event: MouseEvent) {
	event.preventDefault()
	emit('select', event)
	const items = menuItemsOf(props.menuItems)
	if (items.length) {
		shownItems.value = items
		menuPosition.value = [event.clientX, event.clientY]
	}
}
</script>

<template>
	<li
		v-if="$slots.wide"
		class="TqParameterTreeItem wide"
		:style="{'--depth': depth}"
		:data-tq-depth="depth"
	>
		<span class="toggle placeholder" />
		<Icon v-if="icon !== undefined" class="icon" :class="{emphasized}" :icon="icon" />
		<span v-else class="icon placeholder" />
		<div class="wide-content">
			<slot name="wide" />
		</div>
	</li>
	<Parameter
		v-else
		class="TqParameterTreeItem"
		:style="{'--depth': depth}"
		:data-tq-depth="depth"
		:class="{
			selected,
			top: depth === 0,
			'drop-target': isDropTarget,
		}"
		:hint="hint"
	>
		<template #label>
			<span
				ref="$label"
				class="row"
				:class="{open: expandable && open}"
				:style="{'--depth': depth}"
				:data-tq-array-handle="sortHandle ? '' : undefined"
:data-tq-tree-handle="dragId"
				@click="emit('select', $event)"
				@dblclick="onDoubleClick"
				@contextmenu="onContextMenu"
			>
				<!-- From the row before it into this one. -->
				<span v-if="arrow !== undefined" class="arrow" :class="arrow" aria-hidden="true">
					<span class="arrow-head" />
				</span>
				<button
					v-if="expandable"
					class="toggle"
					:class="{active: markActive, colored: markColor !== undefined}"
					:style="{'--mark-color': markColor}"
					type="button"
					data-tq-mark
					@pointerdown="emit('markPress', $event)"
					@click.stop="open = !open"
					@dblclick.stop
				>
					<!-- What is there while something is pulled from it turns into place, as the chevron goes. -->
					<Transition name="mark-swap" mode="out-in">
						<Icon v-if="markAs !== undefined" key="as" class="mark-icon as" :icon="markAs" />
						<Icon v-else key="chevron" class="chevron" icon="mdi:chevron-down" />
					</Transition>
				</button>
				<!-- A row that does not open has a mark there, if it has one to be pressed or pulled from. -->
				<button
					v-else-if="mark !== undefined"
					v-tooltip="markHint"
					class="toggle mark"
					:class="{active: markActive, colored: markColor !== undefined}"
					:style="{'--mark-color': markColor}"
					type="button"
					data-tq-mark
					@pointerdown="emit('markPress', $event)"
					@click.stop="emit('markClick', $event)"
					@dblclick.stop
				>
					<Transition name="mark-swap" mode="out-in">
					<Icon v-if="markAs !== undefined" key="as" class="mark-icon as" :icon="markAs" />
					<Icon v-else-if="mark !== ''" key="mark" class="mark-icon" :icon="mark" />
					<span
						v-else
						key="dot"
						class="mark-dot"
						:class="markShape"
						:style="{'--mark-takes': markTakes, '--mark-gives': markGives}"
					/>
					</Transition>
				</button>
				<!-- Or else it leaves the place of its chevron empty. -->
				<span v-else class="toggle placeholder" />
				<Icon v-if="icon !== undefined" class="icon" :class="{emphasized}" :icon="icon" />
				<span v-else class="icon placeholder" />
				<InputTextBase
					v-if="renaming"
					ref="$rename"
					v-model="draftName"
					class="rename"
					:style="{'--underline-from': underlineFrom}"
					theme="underline"
					:spaceAs="renameSpaceAs"
					:invalid="!nameIsFine"
					@confirm="confirmRename"
					@blur="confirmRename"
					@keydown="onRenameKey"
					@click.stop
				/>
				<span
					v-else
					class="name"
					:class="{emphasized, renamable}"
					:title="hint === undefined ? label : undefined"
					@click="emit('nameClick')"
					>{{
					label
				}}</span>
				<button
					v-if="addLabel !== undefined && !renaming"
					v-tooltip="addLabel"
					class="add"
					type="button"
					:aria-label="addLabel"
					@click.stop="emit('add')"
					@dblclick.stop
				>
					<Icon icon="mdi:plus" />
				</button>
				<slot name="labelEnd" />
			</span>
			<!-- Teleported, or the grid's subgrid would clip the fixed popover. -->
			<Popover
				v-if="menuPosition"
				:reference="$label"
				:placement="menuPosition"
				:open="true"
				teleport=".TqViewport"
				@update:open="$event || (menuPosition = null)"
			>
				<Menu :items="shownItems" @close="menuPosition = null" />
			</Popover>
		</template>
		<slot />
	</Parameter>
	<div
		v-if="expandable && open"
		ref="$children"
		class="children"
		:class="[guide ?? 'square', {joined}]"
		:style="{'--depth': depth}"
	>
		<slot name="children" />
	</div>
</template>

<style scoped>
/* A level is as wide as a chevron looks, which is less than its icon's box. */
.TqParameterTreeItem,
.children {
	--indent: calc(var(--tq-icon-size) * 0.7);
}
.TqParameterTreeItem {
	position: relative;
	isolation: isolate;
	--inset: calc((var(--tq-input-height) - var(--tq-icon-size)) / 2);
}
.TqParameterTreeItem.top:not(:first-child) {
	margin-top: calc(var(--tq-gap-control) - var(--tq-gap-related));
}
/* A row is as tall as its value, which may have many lines. */
.TqParameterTreeItem :deep(.label) {
	align-self: stretch;
	height: auto;
	min-width: 0;
}
.TqParameterTreeItem .row {
	flex-shrink: 1;
}
.rename {
	flex: 1 1 0;
	min-width: 0;
}
.name.renamable {
	color: var(--tq-color-text);
}
/* The same line, spreading out from where the label's ended. */
.rename {
	box-shadow: none !important;
}
.rename::after {
	content: '';
	position: absolute;
	left: 0;
	bottom: 0;
	width: 100%;
	height: 1px;
	background: var(--tq-color-accent);
	pointer-events: none;
	animation: underline-spread var(--tq-hover-transition-duration) ease-out;
}
@keyframes underline-spread {
	from {
		width: var(--underline-from);
		background: var(--tq-color-border);
	}
}
.name.emphasized {
	color: var(--tq-color-info);
	font-weight: 600;
}
.name {
	display: block;
	min-width: 0;
	height: var(--tq-input-height);
	/* As far in as an input's text, so that it stays put on editing. */
	padding-inline: 0.5em;
	overflow: hidden;
	text-overflow: ellipsis;
}
/* Behind the row, so that inputs keep their own colors. */
.TqParameterTreeItem.drop-target::after,
.TqParameterTreeItem.selected::after {
	content: '';
	position: absolute;
	/* Around the chevron as well, rather than cutting into it. */
	inset: calc(var(--tq-gap-related) / -2) calc(var(--tq-gap-related) / -2)
		calc(var(--tq-gap-related) / -2)
		calc(var(--depth) * var(--indent) - var(--tq-gap-related) / 2);
	z-index: -1;
	/* Concentric with the inputs inside it. */
	border-radius: calc(var(--tq-radius-input) + var(--tq-gap-related) / 2);
	background: var(--tq-color-accent-soft);
	pointer-events: none;
}
.row {
	position: relative;
	display: flex;
	align-items: flex-start;
	align-self: stretch;
	/* The whole label column selects, not only the text in it. */
	flex: 1 1 0;
	min-width: 0;
	padding-left: calc(var(--depth) * var(--indent));
	cursor: pointer;
	user-select: none;
}
/*
 * The guide along a row's children, from just below the tip of its chevron. It
 * belongs to them, so that it ends where they do.
 */
/* At the end of the label, and there when reached for. */
.add {
	display: block;
	flex-shrink: 0;
	width: var(--tq-icon-size);
	height: var(--tq-icon-size);
	margin-top: var(--inset);
	margin-left: auto;
	border-radius: var(--tq-radius-input);
	color: var(--tq-color-text-mute);
	cursor: pointer;
	opacity: 0;
	transition: opacity var(--tq-hover-transition-duration);
}
.add > * {
	display: block;
	width: 100%;
	height: 100%;
}
.row:hover .add,
.selected .add,
.add:focus-visible {
	opacity: 1;
}
.add:hover {
	color: var(--tq-color-text);
	background: var(--tq-color-input-hover);
}
.children {
	--tip: calc(
		(var(--tq-input-height) - var(--tq-icon-size)) / 2 + var(--tq-icon-size) * 0.64 + 4px
	);
	position: relative;
	display: grid;
	grid-column: 1 / -1;
	grid-template-columns: subgrid;
	row-gap: var(--tq-gap-related);
}
/*
 * The guide along a row's children: under the tip of its chevron, from the top of the first of
 * them down to the middle of the last, where it turns in to it. It is the children's, so that it
 * ends where they do.
 */
.children::before {
	content: '';
	position: absolute;
	box-sizing: border-box;
	top: var(--guide-top, 0px);
	left: calc((var(--depth) + 0.5) * var(--indent));
	width: calc(var(--indent) * 0.5);
	/* All the way down, until where the last of them is has been measured. */
	height: calc(var(--guide-end, 100%) - var(--guide-top, 0px) + var(--guide-bottom, 0px));
	border: 0 solid var(--tq-color-border);
	border-width: 0 0 1px 1px;
	pointer-events: none;
}
/* Round where it turns, as a `(` is, and square otherwise, as a `[` is. */
.children.round::before {
	border-bottom-left-radius: calc(var(--indent) * 0.5);
}
.children.none::before {
	display: none;
}
/*
 * A `{`, along all of them: in from the right at the top, out to a point on the left, straight
 * down, and in to the right again at the bottom. Its ends are drawn as large as they are, and
 * what is between them is as long as it has to be.
 */
.children.brace::before {
	--brace-top: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='14' fill='none' stroke='black'%3E%3Cpath d='M7.5 .5Q3.5 1 3.5 4Q3.5 6.5 .5 7Q3.5 7.5 3.5 10V14'/%3E%3C/svg%3E");
	--brace-bottom: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='6' fill='none' stroke='black'%3E%3Cpath d='M3.5 0Q3.5 4.5 7.5 5.5'/%3E%3C/svg%3E");
	/* The line down it is where the others have theirs, and its point is out past that. */
	left: calc((var(--depth) + 0.5) * var(--indent) - 3px);
	width: 8px;
	height: calc(100% - var(--guide-top, 0px) + var(--guide-bottom, 0px));
	border: none;
	background: var(--tq-color-border);
	mask-image: var(--brace-top), var(--brace-bottom), linear-gradient(#000, #000);
	mask-repeat: no-repeat;
	mask-position:
		0 0,
		0 100%,
		3px 14px;
	mask-size:
		8px 14px,
		8px 6px,
		1px calc(100% - 20px);
}
/* Rows whose inputs are one column, as close together as the inputs of a group are. */
.children.joined,
.children.joined > :deep(.TqInputArray) {
	row-gap: var(--tq-gap-group);
}
/* What is dragged would land along this one. */
.children.drop-parent::before {
	border-color: var(--tq-color-accent);
}
.children.brace.drop-parent::before {
	background: var(--tq-color-accent);
}
/*
 * An arrow into a row from the one before it: out to the left from the middle of that one, and
 * round into the mark of this one. A row is as far below the one before as a field and a gap.
 */
.arrow {
	position: absolute;
	box-sizing: border-box;
	top: calc((var(--tq-gap-related) + var(--tq-input-height) / 2 - 4px) * -1);
	/* Its head stops short of the mark it points at. */
	left: calc((var(--depth) - 0.6) * var(--indent));
	width: calc(var(--indent) * 0.55);
	height: calc(var(--tq-input-height) + var(--tq-gap-related) - 4px);
	border: 1px solid var(--tq-color-text-subtle);
	border-right: none;
	border-radius: 999px 0 0 999px;
	opacity: 0.6;
	pointer-events: none;
}
.arrow.dashed {
	border-style: dashed;
}
.arrow-head {
	position: absolute;
	right: -4px;
	bottom: -3.5px;
	border: 3px solid transparent;
	border-right: none;
	border-left: 5px solid var(--tq-color-text-subtle);
}
.TqParameterTreeItem.wide {
	display: flex;
	align-items: flex-start;
	grid-column: 1 / -1;
	padding-left: calc(var(--depth) * var(--indent));
}
.wide-content {
	flex: 1 1 0;
	min-width: 0;
}
.toggle {
	display: block;
	flex-shrink: 0;
	width: var(--indent);
	height: var(--tq-icon-size);
	margin-top: var(--inset);
	color: var(--tq-color-text-subtle);
	cursor: pointer;
}
.chevron {
	display: block;
	opacity: 0.5;
	width: var(--tq-icon-size);
	height: 100%;
	margin-left: calc((var(--indent) - var(--tq-icon-size)) / 2);
	transform: rotate(-90deg);
	transition: transform var(--tq-hover-transition-duration) ease;
}
.toggle:hover .chevron {
	opacity: 1;
}
/* In the place of a chevron, and as large as one looks. */
.mark {
	display: flex;
	align-items: center;
	justify-content: center;
}
.mark-icon {
	width: 13px;
	height: 13px;
	opacity: 0.7;
}
.mark-dot {
	width: 4px;
	height: 4px;
	border-radius: 50%;
	background: currentColor;
	opacity: 0.5;
}
.mark:hover .mark-icon,
.mark:hover .mark-dot {
	opacity: 1;
}
/*
 * Where the pointer is on it, it stands out as what is pressed or pulled from, by being heavier: a
 * chevron by its line, which is an outline drawn around what it is filled with, and a dot by its size.
 */
.chevron :deep(path),
.mark-icon :deep(path) {
	stroke: currentColor;
	stroke-width: 0;
	stroke-linejoin: round;
	transition: stroke-width var(--tq-hover-transition-duration) ease;
}
.toggle[data-tq-mark]:hover .chevron :deep(path),
.toggle[data-tq-mark]:hover .mark-icon :deep(path) {
	stroke-width: 1.6px;
}
.mark-dot {
	transition: transform var(--tq-hover-transition-duration) ease;
}
.mark:hover .mark-dot {
	transform: scale(1.75);
}
/* Many is a square, as a vector's port is. */
.mark-dot.many {
	border-radius: 0;
}
/* A function is a diamond, of what it takes on one side and what it gives on the other. */
.mark-dot.function {
	width: 5px;
	height: 5px;
	border-radius: 0;
	background: linear-gradient(45deg, var(--mark-takes, currentColor) 50%, var(--mark-gives, currentColor) 50%);
	rotate: 45deg;
}
/* What holds another is that one's dot, in a ring of its own. */
.mark-dot.holds {
	box-shadow: 0 0 0 1.5px var(--tq-color-text-mute);
}
/* What is there while something is pulled from it, as strong as it can be. */
.toggle .mark-icon.as {
	display: block;
	margin: auto;
	height: 100%;
	opacity: 1;
}
/*
 * Pulled from, the chevron or the mark shrinks away and what takes its place turns in, round
 * as a spiral goes, and back the other way once it is let go of. `scale` and `rotate` are apart
 * from the chevron's own `transform`, which says whether it is open.
 */
.mark-swap-enter-active,
.mark-swap-leave-active {
	transition:
		scale 90ms ease-in,
		rotate 90ms ease-in,
		opacity 90ms ease-in;
}
.mark-swap-enter-active.as {
	transition:
		scale 220ms cubic-bezier(0.2, 1.6, 0.4, 1),
		rotate 220ms cubic-bezier(0.2, 1, 0.4, 1),
		opacity 120ms ease-out;
}
.mark-swap-enter-from,
.mark-swap-leave-to {
	scale: 0.2;
	opacity: 0;
}
.mark-swap-enter-from.as {
	rotate: -270deg;
}
.mark-swap-leave-to.as {
	rotate: 180deg;
}
.mark-swap-leave-to.chevron,
.mark-swap-leave-to.mark-icon:not(.as) {
	rotate: 90deg;
}
@media (prefers-reduced-motion: reduce) {
	.mark-swap-enter-active,
	.mark-swap-leave-active,
	.mark-swap-enter-active.as {
		transition: opacity 80ms linear;
	}
	.mark-swap-enter-from,
	.mark-swap-leave-to {
		scale: 1;
		rotate: 0deg;
	}
}
/* In a color of its own, it is as strong as that color is, rather than faint. */
.toggle.colored {
	color: var(--mark-color);
}
.toggle.colored .chevron,
.toggle.colored .mark-icon,
.toggle.colored .mark-dot {
	opacity: 0.85;
}
.toggle.colored:hover > * {
	opacity: 1;
}
/* Being chosen for, by pointing at something. */
.toggle.active {
	border-radius: 50%;
	color: var(--tq-color-on-accent, white);
	background: var(--tq-color-accent);
}
.toggle.active > * {
	opacity: 1;
}
.row.open .chevron {
	transform: none;
}
.icon {
	flex-shrink: 0;
	width: var(--tq-icon-size);
	height: var(--tq-icon-size);
	margin-top: var(--inset);
	color: var(--tq-color-text-subtle);
	opacity: 0.7;
}
.icon.emphasized {
	color: var(--tq-color-info);
	opacity: 1;
}
</style>
