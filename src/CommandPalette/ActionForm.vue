<script setup lang="ts">
import {useEventListener, useWindowSize} from '@vueuse/core'
import Case from 'case'
import {computed, nextTick, ref, useTemplateRef, watch} from 'vue'

import {Icon} from '../Icon'
import {InputButton} from '../InputButton'
import {InputComplex, type Scheme} from '../InputComplex'
import {Parameter, ParameterGrid} from '../ParameterGrid'
import {useActionsStore} from '../stores/actions'
import {
	activated,
	emptied,
	entered,
	type Hole,
	isComplete,
	isPick,
	keptOnScreen,
	picked,
} from './holes'

/**
 * An action waiting for what it is missing. Everything behind this goes on as it was, as
 * what it is missing may well be something back there to point at.
 */
const actions = useActionsStore()

const form = computed(() => actions.form)
const complete = computed(() => form.value !== null && isComplete(form.value))
const types = computed(() => actions.context?.types ?? null)

const nameOf = ({param}: Hole) => Case.capital(param.name)

// -----------------------------------------------------------------------------
// Hanging from the top, until it is pulled away to float
// -----------------------------------------------------------------------------
// It opens hanging from the top of the window, with no button to close it: it goes
// when something else is pressed, or with Escape. Pulled away by its title it floats
// where it is put, and stays until it is closed, as something to keep at hand. A
// host is told when it comes to float, and can take it from there: to keep it as
// part of what is being worked on, rather than as this form.

const WIDTH = 300
/** As much of it as stays on screen: its title, to take hold of it by. */
const HOLD = 36
/** How far its title is pulled before it comes away. */
const PULL = 4

const $root = useTemplateRef<HTMLElement>('$root')
const placed = ref<[number, number] | null>(null)
const floating = computed(() => placed.value !== null)
const {width: screenWidth, height: screenHeight} = useWindowSize()

// Each time it opens it hangs again, with what is typed first ready to be typed.
watch(
	() => form.value?.action ?? null,
	async action => {
		placed.value = null
		if (action === null) return
		await nextTick()
		const first = $root.value?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
			'input:not([disabled]), textarea:not([disabled])'
		)
		first?.focus()
		first?.select()
	}
)

const place = computed(() => {
	if (placed.value === null) return undefined
	const [left, top] = keptOnScreen(
		placed.value,
		[WIDTH, HOLD],
		[screenWidth.value, screenHeight.value]
	)
	return {left: `${left}px`, top: `${top}px`, transform: 'none'}
})

function onTitlePress(event: PointerEvent) {
	if (event.button !== 0 || (event.target as Element).closest('.close')) return
	event.preventDefault()
	const title = event.currentTarget as HTMLElement
	const box = title.parentElement!.getBoundingClientRect()
	const [fromX, fromY] = [event.clientX - box.left, event.clientY - box.top]
	const [startX, startY] = [event.clientX, event.clientY]
	const wasFloating = floating.value
	title.setPointerCapture(event.pointerId)
	const onMove = (move: PointerEvent) => {
		// A press on the title that goes nowhere leaves it hanging.
		if (!floating.value && Math.hypot(move.clientX - startX, move.clientY - startY) < PULL) return
		placed.value = [move.clientX - fromX, move.clientY - fromY]
	}
	const onUp = () => {
		title.removeEventListener('pointermove', onMove)
		title.removeEventListener('pointerup', onUp)
		title.removeEventListener('pointercancel', onUp)
		// Let go of where it first came to float: a host that keeps it takes it from here.
		if (!wasFloating && placed.value !== null) actions.floatForm(placed.value)
	}
	title.addEventListener('pointermove', onMove)
	title.addEventListener('pointerup', onUp)
	title.addEventListener('pointercancel', onUp)
}

function dismiss() {
	actions.form = null
	endPull?.()
}

function fill(at: number, values: readonly unknown[]) {
	if (form.value) actions.form = picked(form.value, at, values, types.value)
}

/** What is in a hole, each with its name and what it looks like: none, while it is empty. */
function filledOf({input, param, value, empty}: Hole): {label: string; icon?: string}[] {
	if (!isPick(input) || empty) return []
	const values = param.many === true ? (value as unknown[]) : [value]
	return values.map(each => {
		const icon = input.icon?.(each)
		return {label: input.label(each), ...(icon === undefined ? {} : {icon})}
	})
}

const schemeOf = (hole: Hole) =>
	({
		[hole.param.name]: {...('field' in hole.input ? hole.input.field : {}), label: nameOf(hole)},
	}) as unknown as Scheme<Record<string, unknown>>

// -----------------------------------------------------------------------------
// Pulling a line from a hole to what goes in it
// -----------------------------------------------------------------------------

const pull = ref<{x1: number; y1: number; x2: number; y2: number} | null>(null)
let endPull: (() => void) | null = null

function onHolePress(event: PointerEvent, at: number, {input}: Hole) {
	if (event.button !== 0 || !isPick(input)) return
	event.preventDefault()
	const box = (event.currentTarget as Element).getBoundingClientRect()
	const [x1, y1] = [box.left + box.width / 2, box.top + box.height / 2]
	const [startX, startY] = [event.clientX, event.clientY]
	let pulled = false

	const onMove = (move: PointerEvent) => {
		if (!pulled && Math.hypot(move.clientX - startX, move.clientY - startY) < 4) {
			return
		}
		pulled = true
		pull.value = {x1, y1, x2: move.clientX, y2: move.clientY}
	}
	const onUp = (up: PointerEvent) => {
		endPull?.()
		if (!pulled) {
			if (form.value) actions.form = activated(form.value, at)
			return
		}
		const value = input.at?.(up.clientX, up.clientY) ?? null
		if (value !== null) fill(at, [value])
	}
	endPull = () => {
		window.removeEventListener('pointermove', onMove)
		window.removeEventListener('pointerup', onUp)
		pull.value = null
		endPull = null
	}
	window.addEventListener('pointermove', onMove)
	window.addEventListener('pointerup', onUp)
}

// -----------------------------------------------------------------------------
// Dropping what is being dragged, from wherever it is, on a hole
// -----------------------------------------------------------------------------

const holeUnder = (x: number, y: number): number | null => {
	const hole = document
		.elementFromPoint(x, y)
		?.closest('.TqActionForm [data-hole]')
		?.getAttribute('data-hole')
	return hole == null ? null : Number(hole)
}

/** What a drag from where the pointer went down would bring to each hole. */
let dragged: readonly unknown[] = []
const dropOn = ref<number | null>(null)

useEventListener(
	window,
	'pointerdown',
	(event: PointerEvent) => {
		dragged =
			form.value?.holes.map(({input}) =>
				isPick(input) ? (input.from?.(event.clientX, event.clientY) ?? null) : null
			) ?? []
	},
	{capture: true}
)

useEventListener(window, 'pointermove', (event: PointerEvent) => {
	if (dragged.length === 0 || event.buttons === 0 || pull.value) {
		dropOn.value = null
		return
	}
	const under = holeUnder(event.clientX, event.clientY)
	dropOn.value = under !== null && dragged[under] != null ? under : null
})

useEventListener(
	window,
	'pointerup',
	(event: PointerEvent) => {
		const at = dropOn.value
		if (at !== null) {
			fill(at, [dragged[at]])
			// It was only ever being brought here, as what it was dragged from can tell by this.
			event.preventDefault()
		}
		dropOn.value = null
		dragged = []
	},
	{capture: true}
)

// -----------------------------------------------------------------------------

/** Where a line can be broken by Enter, which is then not for the form. */
const takesEnter = (target: EventTarget | null) => {
	const element = target as HTMLElement | null
	return !!element && (element.tagName === 'TEXTAREA' || element.isContentEditable)
}

// While it hangs, pressing anything else lets go of it: unless it is waiting to be
// pointed at something, which is somewhere else to press.
useEventListener(
	window,
	'pointerdown',
	(event: PointerEvent) => {
		if (form.value === null || floating.value) return
		if (form.value.holes.some(({input}) => isPick(input))) return
		const root = $root.value
		if (!root || event.composedPath().includes(root)) return
		dismiss()
	},
	{capture: true}
)

useEventListener(
	window,
	'keydown',
	(event: KeyboardEvent) => {
		if (form.value === null || event.isComposing) return
		if (event.key === 'Escape') {
			event.stopPropagation()
			if (pull.value) endPull?.()
			else dismiss()
		} else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
			// CMD+ENTER is OK from anywhere in it, a field that takes Enter for a new line too:
			// what is being typed is let go of first, for it to be what the field holds.
			event.stopPropagation()
			event.preventDefault()
			const active = document.activeElement
			if (active instanceof HTMLElement && $root.value?.contains(active)) active.blur()
			void nextTick(() => {
				if (form.value !== null && complete.value) actions.submitForm()
			})
		} else if (event.key === 'Enter' && complete.value && !takesEnter(event.target)) {
			event.stopPropagation()
			event.preventDefault()
			actions.submitForm()
		}
	},
	{capture: true}
)
</script>

<template>
	<div
		v-if="form"
		ref="$root"
		class="TqActionForm"
		:class="{hanging: !floating}"
		:style="place"
		data-tq-takes-drag
	>
		<div class="header" @pointerdown="onTitlePress">
			<span class="title">{{ form.action.label }}</span>
			<!-- Only once it floats: hanging, it goes by anything else being pressed. -->
			<button v-if="floating" class="close" type="button" aria-label="Close" @click="dismiss">
				<Icon icon="mdi:close" />
			</button>
		</div>
		<ParameterGrid>
			<template v-for="(hole, at) in form.holes" :key="hole.param.name">
				<Parameter v-if="isPick(hole.input)" :label="nameOf(hole)">
					<span class="hole-box">
						<button
							class="hole"
							type="button"
							:data-hole="at"
							:class="{
								active: form.active === at,
								empty: hole.empty,
								filled: !hole.empty,
								dropping: dropOn === at,
							}"
							@pointerdown="onHolePress($event, at, hole)"
						>
							<template v-if="hole.empty">{{ isPick(hole.input) ? hole.input.placeholder : '' }}</template>
							<span v-for="(item, i) in filledOf(hole)" v-else :key="i" class="picked">
								<Icon v-if="item.icon" class="picked-icon" :icon="item.icon" />{{ item.label }}
							</span>
						</button>
						<!-- With something in it, that can be taken out again. -->
						<button
							v-if="!hole.empty"
							class="clear"
							type="button"
							aria-label="Clear"
							@click="actions.form = emptied(form!, at)"
						>
							<Icon icon="mdi:close" />
						</button>
					</span>
				</Parameter>
				<InputComplex
					v-else
					class="typed"
					:scheme="schemeOf(hole)"
					:modelValue="{[hole.param.name]: hole.value}"
					@update:modelValue="
						actions.form = entered(form!, at, $event[hole.param.name])
					"
				/>
			</template>
		</ParameterGrid>
		<div class="footer">
			<InputButton
				label="OK"
				:disabled="!complete"
				@click="actions.submitForm()"
			/>
		</div>
	</div>
	<svg v-if="pull" class="TqActionForm-pull">
		<defs>
			<marker id="TqActionForm-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
				<path d="M0 0 L10 5 L0 10 Z" />
			</marker>
		</defs>
		<line :x1="pull.x1" :y1="pull.y1" :x2="pull.x2" :y2="pull.y2" marker-end="url(#TqActionForm-arrow)" />
	</svg>
</template>

<!--
	This is outside of .TqViewport, so it misses Tweeq's viewport reset, as the
	palette does. It is applied here, unscoped, in the same way.
-->
<style lang="stylus">
@import '../common.styl'

reset-viewport('.TqActionForm')
</style>

<style lang="stylus" scoped>
@import '../common.styl'

.TqActionForm
	position fixed
	z-index 100
	top 56px
	left 50%
	transform translateX(-50%)
	width 300px
	display flex
	flex-direction column
	gap var(--tq-gap-related)
	padding 9px 12px 12px
	border-radius 8px
	background var(--tq-color-surface)
	border 1px solid var(--tq-color-border)
	box-shadow var(--tq-shadow-popup)
	// It comes down from the top and a little past where it stops, then settles: by `translate`
	// and `scale`, which leave alone the `transform` that puts it where it is.
	transform-origin 50% 0
	animation action-form-in 260ms cubic-bezier(.34, 1.56, .64, 1) both

@keyframes action-form-in
	from
		opacity 0
		translate 0 -18px
		scale .94
	to
		opacity 1
		translate 0 0
		scale 1

@media (prefers-reduced-motion: reduce)
	.TqActionForm
		animation none
	backdrop-filter blur(var(--tq-popup-blur))

	// Hanging from under the title bar: joined to its edge, and square there. The
	// title bar is as tall as the window's own controls where there are those.
	&.hanging
		top env(titlebar-area-height, 38px)
		border-top none
		border-top-left-radius 0
		border-top-right-radius 0

// What is typed in is a grid of its own, a label and a field: it is a row of this one
// from side to side, and lines up with the rest by having the same columns.
.TqActionForm .typed
	grid-column 1 / -1
	display grid
	grid-template-columns subgrid
	padding-left 0

.header
	display flex
	align-items center
	justify-content space-between
	cursor move
	touch-action none
	user-select none

.title
	font-weight bold

.close
	display flex
	border none
	background none
	color inherit
	padding 0
	cursor pointer
	opacity .6

	&:hover
		opacity 1

.hole
	display block
	width 100%
	height var(--tq-input-height)
	padding 0 6px
	border none
	border-radius var(--tq-radius-input)
	background var(--tq-color-input)
	color inherit
	font inherit
	text-align left
	overflow hidden
	white-space nowrap
	text-overflow ellipsis
	cursor pointer

	&.empty
		opacity .7

	// Past what takes out what is in it.
	&.filled
		padding-right var(--tq-input-height)

	&.active,
	&.dropping
		opacity 1
		outline 1px solid var(--tq-color-accent)
		color var(--tq-color-accent)

	&.dropping
		background var(--tq-color-accent)
		color var(--tq-color-on-accent)

	// Waiting to be told what goes in it, which whatever is selected next is: it says so by
	// slowly coming and going, as nothing else in the form does.
	// Only while nothing is in it: one that takes several goes on taking them, with something in it already.
	&.active.empty:not(.dropping)
		animation hole-waiting 1.6s ease-in-out infinite

@keyframes hole-waiting
	0%, 100%
		box-shadow 0 0 0 0 transparent
		background var(--tq-color-input)
	50%
		box-shadow 0 0 0 3px unquote('color-mix(in srgb, var(--tq-color-accent) 35%, transparent)')
		background unquote('color-mix(in srgb, var(--tq-color-accent) 14%, var(--tq-color-input))')

@media (prefers-reduced-motion: reduce)
	.hole.active.empty:not(.dropping)
		animation none
		box-shadow 0 0 0 3px unquote('color-mix(in srgb, var(--tq-color-accent) 35%, transparent)')

.picked
	display inline-flex
	align-items center
	gap 4px
	vertical-align top
	height 100%

	& + &
		margin-left 8px

.picked-icon
	flex none
	width var(--tq-icon-size)
	height var(--tq-icon-size)

.hole-box
	position relative
	display block
	width 100%

.clear
	position absolute
	top 0
	right 0
	display grid
	place-items center
	width var(--tq-input-height)
	height var(--tq-input-height)
	padding 0
	border none
	background none
	color inherit
	cursor pointer
	opacity .4

	&:hover
		opacity 1

.footer
	display flex
	justify-content flex-end

.TqActionForm-pull
	position fixed
	z-index 101
	inset 0
	width 100%
	height 100%
	pointer-events none

	line
		stroke var(--tq-color-accent)
		stroke-width 1.5

	marker path
		fill var(--tq-color-accent)
</style>
