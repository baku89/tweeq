<script lang="ts" setup>
import {
	at as valueAt,
	type Curve,
	ease as easings,
	type Handle,
	insert,
	isBezier,
	type Key,
	type Kind,
	kindOf,
	mate,
	MIN_INFLUENCE,
	move,
	numbers,
	type Point,
	remove,
	resolve,
	sides as sidesInUse,
	slide,
	split,
	withHandlePoint,
	withInfluence,
	withKind,
	withSpeed,
} from '@qnu/curve'
import {useElementSize} from '@vueuse/core'
import {computed, ref, shallowRef, useTemplateRef} from 'vue'

import {InputCubicBezier} from '../InputCubicBezier'
import {InputDropdown} from '../InputDropdown'
import {InputNumber} from '../InputNumber'
import {useDrag} from '../use/useDrag'
import type {InputCurveProps} from './types'
import {
	fit,
	fitSpeed,
	type Frame,
	fromScreen,
	handlesOf,
	hit,
	hitSpeed,
	joinClose,
	jumpsOf,
	keysWithin,
	panned,
	pathOf,
	perPixel,
	speedDotsOf,
	speedHandlesOf,
	type SpeedHit,
	speedKeysWithin,
	speedPathOf,
	speedsAt,
	toScreen,
	type View,
	zoomed,
} from './view'

/**
 * A curve of numbers, as a graph of its keys. A key is dragged, and so are the handles of
 * the keys that are selected. Several keys are selected with SHIFT or by dragging around
 * them, and what is done to one is done to all of them. OPT dragging a key makes a jump of
 * it, and bringing the two values of a jump together makes one key of it again.
 */
const props = defineProps<InputCurveProps>()

const emit = defineEmits<{
	'update:modelValue': [Curve<number>]
	'update:selection': [number[]]
	'update:graph': ['value' | 'speed']
	confirm: []
}>()

const $graph = useTemplateRef<HTMLElement>('$graph')
const {width, height} = useElementSize($graph)
const frame = computed<Frame>(() => ({
	width: width.value,
	height: height.value,
	pad: 12,
}))

//------------------------------------------------------------------------------
// What is selected

const own = ref<readonly number[]>([])

const selected = computed(() =>
	(props.selection ?? own.value).filter(i => i < props.modelValue.keys.length)
)

function select(next: readonly number[]) {
	const unique = [...new Set(next)]
	own.value = unique
	emit('update:selection', unique)
}

//------------------------------------------------------------------------------
// What the graph is of: the value, or its speed, as After Effects has the two

const ownGraph = ref<'value' | 'speed'>('value')
const speedy = computed(() => (props.graph ?? ownGraph.value) === 'speed')

function toggleGraph() {
	const next = speedy.value ? 'value' : 'speed'
	ownGraph.value = next
	chosen.value = null
	emit('update:graph', next)
}

//------------------------------------------------------------------------------
// The view: all of the curve, until someone zooms or moves it. It stays as it is while
// something is dragged.

const held = shallowRef<View | null>(null)
const chosen = shallowRef<View | null>(null)
const view = computed(
	() =>
		held.value ??
		chosen.value ??
		(speedy.value ? fitSpeed : fit)(props.modelValue)
)

const within = (event: MouseEvent): Point => {
	const box = $graph.value?.getBoundingClientRect()
	return [event.clientX - (box?.left ?? 0), event.clientY - (box?.top ?? 0)]
}

/**
 * OPT, or a pinch, zooms about the pointer, and SHIFT keeps that to `t`. Once the view has
 * been chosen a scroll moves it, and until then it is left to what is around.
 */
function onWheel(event: WheelEvent) {
	const zooming = event.altKey || event.ctrlKey || event.metaKey
	if (!zooming && !chosen.value) return
	event.preventDefault()
	if (zooming) {
		const by = (event.ctrlKey ? 1.01 : 1.003) ** (event.deltaY || event.deltaX)
		chosen.value = zoomed(
			view.value,
			frame.value,
			within(event),
			by,
			event.shiftKey ? 1 : by
		)
	} else {
		chosen.value = panned(view.value, frame.value, [
			-event.deltaX,
			-event.deltaY,
		])
	}
}

// The middle button moves the view.
let panning: number | null = null

function onPanStart(event: PointerEvent) {
	if (event.button !== 1) return
	event.preventDefault()
	panning = event.pointerId
	$graph.value?.setPointerCapture(event.pointerId)
}

function onPanMove(event: PointerEvent) {
	if (panning !== event.pointerId) return
	chosen.value = panned(view.value, frame.value, [
		event.movementX,
		event.movementY,
	])
}

function onPanEnd(event: PointerEvent) {
	if (panning === event.pointerId) panning = null
}

const place = (p: Point) => toScreen(view.value, frame.value, p)

const path = computed(() =>
	(speedy.value ? speedPathOf : pathOf)(
		props.modelValue,
		view.value,
		frame.value
	)
)

// Where nothing changes, on the speed graph.
const zero = computed(() => (speedy.value ? place([0, 0])[1] : null))

const jumps = computed(() =>
	speedy.value
		? []
		: jumpsOf(props.modelValue).map(([a, b]) => ({a: place(a), b: place(b)}))
)

const dots = computed(() =>
	speedy.value
		? speedDotsOf(props.modelValue).map(dot => ({
				id: `${dot.index}-${dot.which}`,
				at: place(dot.at),
				selected: selected.value.includes(dot.index),
			}))
		: props.modelValue.keys.map((k, index) => ({
				id: String(index),
				at: place([k.t, k.v]),
				selected: selected.value.includes(index),
			}))
)

const handles = computed(() =>
	(speedy.value ? speedHandlesOf : handlesOf)(
		props.modelValue,
		selected.value
	).map(h => ({
		id: `${h.index}-${h.which}`,
		at: place(h.at),
		key: place(h.key),
	}))
)

/** What is at a point of the graph, on whichever of the two it is. */
const hitAt = (curve: Curve<number>, at: Point) =>
	(speedy.value ? hitSpeed : hit)(
		curve,
		view.value,
		frame.value,
		at,
		selected.value
	)

//------------------------------------------------------------------------------
// Writing

// What was last written, as it may not have come back yet as the model.
let latest: Curve<number> | null = null
const current = () => latest ?? props.modelValue

function write(curve: Curve<number>) {
	if (curve === current()) return
	latest = curve
	emit('update:modelValue', curve)
}

function confirm() {
	latest = null
	emit('confirm')
}

//------------------------------------------------------------------------------
// Dragging

type Mode =
	| {kind: 'move'; from: Curve<number>; keys: readonly number[]; start: Point}
	| {kind: 'handle'; index: number; which: 'in' | 'out'; tied: boolean}
	| {kind: 'marquee'; start: Point; kept: readonly number[]}
	| {
			kind: 'speed'
			from: Curve<number>
			keys: readonly number[]
			index: number
			which: 'in' | 'out' | 'both'
			start: Point
	  }
	| {kind: 'reach'; index: number; which: 'in' | 'out'}

let mode: Mode | null = null
const marquee = ref<{a: Point; b: Point} | null>(null)

const speedOf = (key: Key<number>, which: 'in' | 'out') => {
	const side = key[which]
	return typeof side === 'object' && typeof side.speed === 'number'
		? side.speed
		: null
}

/** Whether the two sides of a key go on from each other, to be kept so. */
function continuous(key: Key<number>): boolean {
	if (!key.in || !key.out) return false
	if (key.in === 'smooth' || key.out === 'smooth') return true
	const a = speedOf(key, 'in')
	const b = speedOf(key, 'out')
	return (
		a !== null &&
		b !== null &&
		Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a))
	)
}

const additive = (e: PointerEvent | MouseEvent) =>
	e.shiftKey || e.metaKey || e.ctrlKey

useDrag($graph, {
	disabled: computed(() => !!props.disabled),
	onClick(state, event) {
		const at: Point = [
			state.initial[0] - state.left,
			state.initial[1] - state.top,
		]
		const found = hitAt(props.modelValue, at)
		if (found?.kind === 'handle') return
		if (!found) {
			if (!additive(event)) select([])
		} else if (!additive(event)) {
			select([found.index])
		} else if (selected.value.includes(found.index)) {
			select(selected.value.filter(i => i !== found.index))
		} else {
			select([...selected.value, found.index])
		}
	},
	onDragStart(state, event) {
		held.value = view.value
		const start: Point = [
			state.initial[0] - state.left,
			state.initial[1] - state.top,
		]
		const curve = props.modelValue
		const found = hitAt(curve, start)

		if (!found) {
			mode = {
				kind: 'marquee',
				start,
				kept: additive(event) ? selected.value : [],
			}
			return
		}
		if (speedy.value) {
			if (found.kind === 'handle') {
				// A side that is worked out becomes a handle, to reach as far as it is dragged.
				if (typeof curve.keys[found.index]?.[found.which] !== 'object') {
					write(withKind(curve, found.index, found.which, 'bezier'))
				}
				mode = {kind: 'reach', index: found.index, which: found.which}
				return
			}
			const keys = selected.value.includes(found.index)
				? selected.value
				: additive(event)
					? [...selected.value, found.index]
					: [found.index]
			select(keys)
			const {which} = found as Extract<SpeedHit, {kind: 'key'}>
			mode = {
				kind: 'speed',
				from: curve,
				keys,
				index: found.index,
				which,
				start,
			}
			return
		}
		if (found.kind === 'handle') {
			const key = curve.keys[found.index]
			mode = {
				kind: 'handle',
				index: found.index,
				which: found.which,
				tied: !!key && continuous(key),
			}
			return
		}
		const key = curve.keys[found.index]
		if (event.altKey && key && mate(curve.keys, found.index) === null) {
			// A jump is made of it, and its second key is what is dragged.
			const from = split(curve, found.index, key.v)
			write(from)
			select([found.index + 1])
			mode = {kind: 'move', from, keys: [found.index + 1], start}
			return
		}
		const keys = selected.value.includes(found.index)
			? selected.value
			: additive(event)
				? [...selected.value, found.index]
				: [found.index]
		select(keys)
		mode = {kind: 'move', from: curve, keys, start}
	},
	onDrag(state, event) {
		if (!mode) return
		const now: Point = [state.xy[0] - state.left, state.xy[1] - state.top]

		if (mode.kind === 'reach') {
			const k = current().keys[mode.index]
			const to = current().keys[mode.index + (mode.which === 'out' ? 1 : -1)]
			if (!k || !to) return
			const [t] = fromScreen(view.value, frame.value, now)
			write(
				withInfluence(
					current(),
					mode.index,
					mode.which,
					(t - k.t) / (to.t - k.t)
				)
			)
			return
		}
		if (mode.kind === 'speed') {
			const [perX, perY] = perPixel(view.value, frame.value)
			let dx = now[0] - mode.start[0]
			let dy = now[1] - mode.start[1]
			if (event.shiftKey) {
				if (Math.abs(dx) > Math.abs(dy)) dy = 0
				else dx = 0
			}
			// Each key selected is as much faster as the one dragged, on the sides it has: the
			// one dragged on the side taken hold of, where its two differ.
			let next = slide(mode.from, mode.keys, dx * perX, 2 * perX)
			for (const i of mode.keys) {
				const was = speedsAt(mode.from, i)
				const used = sidesInUse(mode.from.keys, i)
				const only =
					i === mode.index && mode.which !== 'both' ? mode.which : null
				for (const side of ['in', 'out'] as const) {
					const speed = was[side]
					if (speed === null || !used[side] || (only && only !== side)) continue
					next = withSpeed(next, i, side, speed - dy * perY)
				}
			}
			write(next)
			return
		}
		if (mode.kind === 'marquee') {
			marquee.value = {a: mode.start, b: now}
			const within = (speedy.value ? speedKeysWithin : keysWithin)(
				current(),
				view.value,
				frame.value,
				mode.start,
				now
			)
			select([...mode.kept, ...within])
		} else if (mode.kind === 'handle') {
			if (event.altKey) mode.tied = false
			const to = fromScreen(view.value, frame.value, now)
			write(withHandlePoint(current(), mode.index, mode.which, to, mode.tied))
		} else {
			const [perX, perY] = perPixel(view.value, frame.value)
			let dx = now[0] - mode.start[0]
			let dy = now[1] - mode.start[1]
			if (event.shiftKey) {
				if (Math.abs(dx) > Math.abs(dy)) dy = 0
				else dx = 0
			}
			write(move(mode.from, mode.keys, dx * perX, -dy * perY, 2 * perX))
		}
	},
	onDragEnd() {
		if (mode?.kind === 'move') {
			const [, perY] = perPixel(view.value, frame.value)
			const [joined, kept] = joinClose(current(), mode.keys, 5 * perY)
			write(joined)
			select(kept)
		}
		const wrote = mode !== null && mode.kind !== 'marquee'
		mode = null
		marquee.value = null
		held.value = null
		if (wrote) confirm()
	},
})

function onDoubleClick(event: MouseEvent) {
	if (props.disabled || !$graph.value) return
	const box = $graph.value.getBoundingClientRect()
	const at: Point = [event.clientX - box.left, event.clientY - box.top]
	const curve = props.modelValue
	if (hitAt(curve, at)) return

	const [t, shown] = fromScreen(view.value, frame.value, at)
	// On the speed graph a place says no value: a key goes where the curve is.
	const v = speedy.value ? (valueAt(curve, t) ?? 0) : shown
	const added = insert(curve, t)
	if (added) {
		write(added[0])
		select([added[1]])
	} else if (curve.keys.every(k => k.t !== t)) {
		// Outside the keys there are, a key goes before or after them, where it was put.
		const before = curve.keys.length > 0 && t < (curve.keys[0] as Key<number>).t
		write({
			...curve,
			keys: before ? [{t, v}, ...curve.keys] : [...curve.keys, {t, v}],
		})
		select([before ? 0 : curve.keys.length])
	}
	confirm()
}

function onKeydown(event: KeyboardEvent) {
	if (props.disabled) return
	const {keys} = props.modelValue
	if (event.key === 'Delete' || event.key === 'Backspace') {
		if (selected.value.length === 0 || selected.value.length >= keys.length)
			return
		event.preventDefault()
		write(remove(props.modelValue, selected.value))
		select([])
		confirm()
	} else if (event.key === 'a' && (event.metaKey || event.ctrlKey)) {
		event.preventDefault()
		select(keys.map((_, i) => i))
	} else if (event.key === 'Escape') {
		select([])
	} else if (event.key === 'g') {
		toggleGraph()
	} else if (event.key === 'f' || event.key === 'Home') {
		// All of the curve again.
		chosen.value = null
	}
}

//------------------------------------------------------------------------------
// The fields, for the key selected last, which what is selected along with it follows

const primary = computed(() => selected.value.at(-1) ?? null)
const key = computed(() =>
	primary.value === null ? null : (props.modelValue.keys[primary.value] ?? null)
)

function setT(t: number) {
	if (key.value) write(move(current(), selected.value, t - key.value.t, 0))
}

function setV(v: number) {
	if (key.value) write(move(current(), selected.value, 0, v - key.value.v))
}

const KINDS: Record<'in' | 'out', Kind[]> = {
	in: ['linear', 'bezier', 'smooth'],
	out: ['linear', 'bezier', 'smooth', 'hold', 'ease'],
}

const sideOf = (which: 'in' | 'out') => {
	const k = key.value
	if (!k || primary.value === null) return null
	const kind = kindOf(k, which)
	const used = sidesInUse(props.modelValue.keys, primary.value)[which]
	const handle = resolve(props.modelValue.keys, primary.value, which, numbers)
	return {
		kind,
		// A side with nothing to shape, as one toward the other key of a jump is.
		idle: !used && kind !== 'hold' && kind !== 'ease',
		kinds: KINDS[which],
		// What an ease is made of, if it says, for it to be shaped.
		bezier:
			which === 'out' && isBezier(k.ease) && kind === 'ease'
				? k.ease.bezier
				: null,
		speed: typeof handle?.speed === 'number' ? handle.speed : 0,
		influence:
			typeof handle?.influence === 'number' ? handle.influence * 100 : 0,
	}
}

const sides = computed(() =>
	(['in', 'out'] as const).flatMap(which => {
		const side = sideOf(which)
		return side ? [{which, label: which === 'in' ? 'In' : 'Out', ...side}] : []
	})
)

function setKind(which: 'in' | 'out', kind: Kind) {
	if (kind === 'ease') {
		// The part to the next key is gone through by an ease, which starts as CSS ease-in-out.
		setEase([0.42, 0, 0.58, 1])
		return
	}
	write(selected.value.reduce((c, i) => withKind(c, i, which, kind), current()))
	confirm()
}

function setEase([x1, y1, x2, y2]: readonly [number, number, number, number]) {
	const chosen = new Set(selected.value)
	const curve = current()
	write({
		...curve,
		keys: curve.keys.map((k, i) => {
			if (!chosen.has(i)) return k
			const next: Key<number> = {...k, ease: easings.bezier(x1, y1, x2, y2)}
			delete (next as {out?: unknown}).out
			return next
		}),
	})
	confirm()
}

/** Change the handle on a side of each key selected that has one written. */
function eachHandle(which: 'in' | 'out', change: (handle: Handle) => Handle) {
	const chosen = new Set(selected.value)
	const curve = current()
	write({
		...curve,
		keys: curve.keys.map((k, i) => {
			const side = k[which]
			return chosen.has(i) && typeof side === 'object'
				? {...k, [which]: change(side)}
				: k
		}),
	})
}

function setSpeed(which: 'in' | 'out', speed: number, was: number) {
	eachHandle(which, h =>
		typeof h.speed === 'number' ? {...h, speed: h.speed + speed - was} : h
	)
}

function setInfluence(which: 'in' | 'out', percent: number, was: number) {
	eachHandle(which, h => {
		const now = typeof h.influence === 'number' ? h.influence : was / 100
		return {
			...h,
			influence: Math.min(
				1,
				Math.max(MIN_INFLUENCE, now + (percent - was) / 100)
			),
		}
	})
}
</script>

<template>
	<div class="TqInputCurve" :class="{disabled}">
		<div
			ref="$graph"
			class="graph"
			tabindex="0"
			@dblclick="onDoubleClick"
			@keydown="onKeydown"
			@wheel="onWheel"
			@pointerdown="onPanStart"
			@pointermove="onPanMove"
			@pointerup="onPanEnd"
			@pointercancel="onPanEnd"
		>
			<svg :width="width" :height="height">
				<line
					v-if="zero !== null"
					class="zero"
					x1="0"
					:x2="width"
					:y1="zero"
					:y2="zero"
				/>
				<path class="curve" :d="path" />
				<line
					v-for="(jump, i) in jumps"
					:key="i"
					class="jump"
					:x1="jump.a[0]"
					:y1="jump.a[1]"
					:x2="jump.b[0]"
					:y2="jump.b[1]"
				/>
				<g v-for="handle in handles" :key="handle.id">
					<line
						class="arm"
						:x1="handle.key[0]"
						:y1="handle.key[1]"
						:x2="handle.at[0]"
						:y2="handle.at[1]"
					/>
					<circle class="handle" :cx="handle.at[0]" :cy="handle.at[1]" r="3" />
				</g>
				<rect
					v-for="dot in dots"
					:key="dot.id"
					class="key"
					:class="{selected: dot.selected}"
					:x="dot.at[0] - 3.5"
					:y="dot.at[1] - 3.5"
					width="7"
					height="7"
					:transform="`rotate(45 ${dot.at[0]} ${dot.at[1]})`"
				/>
				<rect
					v-if="marquee"
					class="marquee"
					:x="Math.min(marquee.a[0], marquee.b[0])"
					:y="Math.min(marquee.a[1], marquee.b[1])"
					:width="Math.abs(marquee.b[0] - marquee.a[0])"
					:height="Math.abs(marquee.b[1] - marquee.a[1])"
				/>
			</svg>
			<button
				class="graph-of"
				type="button"
				:disabled="disabled"
				:title="speedy ? 'Show the value (G)' : 'Show the speed (G)'"
				@click="toggleGraph"
				@pointerdown.stop
				@dblclick.stop
			>
				{{ speedy ? 'Speed' : 'Value' }}
			</button>
		</div>
		<div v-if="!plain && key" class="fields">
			<span class="label">Key</span>
			<InputNumber
				:modelValue="key.t"
				prefix="t "
				:disabled="disabled"
				@update:modelValue="setT"
				@confirm="confirm"
			/>
			<InputNumber
				:modelValue="key.v"
				prefix="v "
				:disabled="disabled"
				@update:modelValue="setV"
				@confirm="confirm"
			/>
			<template v-for="side in sides" :key="side.which">
				<span class="label">{{ side.label }}</span>
				<InputDropdown
					:modelValue="side.kind"
					:options="side.kinds"
					:disabled="disabled || side.idle"
					@update:modelValue="setKind(side.which, $event)"
				/>
				<InputCubicBezier
					v-if="side.bezier"
					:modelValue="side.bezier"
					:disabled="disabled"
					@update:modelValue="setEase"
				/>
				<InputNumber
					v-if="!side.bezier"
					:modelValue="side.speed"
					:disabled="disabled || side.idle || side.kind !== 'bezier'"
					@update:modelValue="setSpeed(side.which, $event, side.speed)"
					@confirm="confirm"
				/>
				<InputNumber
					v-if="!side.bezier"
					:modelValue="side.influence"
					:min="MIN_INFLUENCE * 100"
					:max="100"
					suffix="%"
					:disabled="disabled || side.idle || side.kind !== 'bezier'"
					@update:modelValue="setInfluence(side.which, $event, side.influence)"
					@confirm="confirm"
				/>
			</template>
		</div>
	</div>
</template>

<style lang="stylus" scoped>
@import '../common.styl'

.TqInputCurve
	display flex
	flex-direction column
	gap 4px
	min-width 0

	&.disabled
		opacity .5

.graph
	position relative
	height var(--tq-input-curve-height, calc(var(--tq-input-height) * 7))
	border-radius var(--tq-radius-input)
	background var(--tq-color-input)
	overflow hidden
	touch-action none
	outline none

	&:focus-visible
		box-shadow 0 0 0 1px var(--tq-color-accent)

	svg
		display block

.zero
	stroke var(--tq-color-border)
	stroke-width 1

.graph-of
	position absolute
	top 4px
	right 4px
	padding 1px 6px
	border 0
	border-radius var(--tq-radius-input)
	background var(--tq-color-surface)
	color var(--tq-color-text-mute)
	font-size .8em
	cursor pointer
	hover-transition(color)

	&:hover
		color var(--tq-color-text)

.curve
	fill none
	stroke var(--tq-color-accent)
	stroke-width 1.5
	stroke-linejoin round

.jump
	stroke var(--tq-color-accent)
	stroke-width 1
	stroke-dasharray 2 2

.arm
	stroke var(--tq-color-text-mute)
	stroke-width 1

.handle
	fill var(--tq-color-input)
	stroke var(--tq-color-text-mute)
	stroke-width 1

.key
	fill var(--tq-color-input)
	stroke var(--tq-color-accent)
	stroke-width 1.5

	&.selected
		fill var(--tq-color-accent)

.marquee
	fill var(--tq-color-accent-soft)
	stroke var(--tq-color-accent)
	stroke-width 1
	opacity .6

.fields
	display grid
	grid-template-columns auto 1fr 1fr 1fr
	gap 4px
	align-items center

	.label
		grid-column 1
		color var(--tq-color-text-mute)
		font-size .85em
		padding-right 4px
</style>
