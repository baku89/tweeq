<script lang="ts" setup>
import {type Curve, ease, join, type Key, mate, remove, split} from '@qnu/curve'
import {useElementSize} from '@vueuse/core'
import {computed, ref, useTemplateRef} from 'vue'

import {InputColor} from '../InputColor'
import {InputNumber} from '../InputNumber'
import {Menu, type MenuItem} from '../Menu'
import {Popover} from '../Popover'
import {useDrag} from '../use/useDrag'
import {colors} from './space'
import type {InputGradientProps} from './types'
import {
	added,
	cssOf,
	distributed,
	duplicated,
	midpointsOf,
	pulledOut,
	reversed,
	shifted,
	stopsOf,
} from './view'

/**
 * The ramp of a gradient: a curve of colors, as a bar with its stops below it. Clicking where
 * there is no stop puts one there. A stop is dragged along, past the others, and off the bar
 * to be removed. Several are selected with SHIFT, and what is done to one is done to all of
 * them. OPT dragging a stop pulls a copy of it out, or one half
 * of a jump out of it, and a stop brought to another makes a jump: a hard edge. The diamond
 * between two stops is where halfway between their colors is.
 */
const props = withDefaults(defineProps<InputGradientProps>(), {
	domain: () => [0, 1] as const,
	mix: 'oklab',
})

const emit = defineEmits<{
	'update:modelValue': [Curve<string>]
	'update:selection': [number[]]
	confirm: []
}>()

const space = computed(() => colors(props.mix))

const $strip = useTemplateRef<HTMLElement>('$strip')
const {width} = useElementSize($strip)

// How far the ends of the bar keep from those of the strip, for a stop there to fit.
const PAD = 7
const BAR = 20
const TRACK = 18

const span = computed(() => props.domain[1] - props.domain[0])
const inner = computed(() => Math.max(1, width.value - 2 * PAD))
const toX = (t: number) =>
	PAD + ((t - props.domain[0]) / span.value) * inner.value
const toT = (x: number) =>
	props.domain[0] + ((x - PAD) / inner.value) * span.value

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
// Writing

let latest: Curve<string> | null = null
const current = () => latest ?? props.modelValue

function write(curve: Curve<string>) {
	if (curve === current()) return
	latest = curve
	emit('update:modelValue', curve)
}

function confirm() {
	latest = null
	emit('confirm')
}

//------------------------------------------------------------------------------
// What is shown

const background = computed(() =>
	cssOf(props.modelValue, space.value, props.domain)
)

const stops = computed(() =>
	stopsOf(props.modelValue).map(stop => ({
		...stop,
		x: toX(stop.t),
		selected: selected.value.includes(stop.index),
	}))
)

const midpoints = computed(() =>
	props.plainStops
		? []
		: midpointsOf(props.modelValue).map(mid => ({...mid, x: toX(mid.t)}))
)

type Hit = {kind: 'stop'; index: number} | {kind: 'mid'; index: number}

/** What is at a point of the strip: a stop, either half of a jump by its side, or a midpoint. */
function hit(x: number, y: number): Hit | null {
	if (y < BAR) return null
	let best: {hit: Hit; d: number} | null = null
	for (const stop of stops.value) {
		// The halves of a jump are side by side, each on its own side of where they are.
		const center =
			stop.x + (stop.half === 'first' ? -3 : stop.half === 'second' ? 3 : 0)
		const d = Math.abs(x - center)
		const reach = stop.half ? 3.5 : 7
		if (d <= reach && (!best || d < best.d)) {
			best = {hit: {kind: 'stop', index: stop.index}, d}
		}
	}
	if (best) return best.hit
	for (const mid of midpoints.value) {
		const d = Math.abs(x - mid.x)
		if (d <= 5 && (!best || d < best.d)) {
			best = {hit: {kind: 'mid', index: mid.index}, d}
		}
	}
	return best?.hit ?? null
}

//------------------------------------------------------------------------------
// Dragging

type Mode =
	| {kind: 'stops'; from: Curve<string>; keys: readonly number[]; x: number}
	| {kind: 'pull'; from: Curve<string>; index: number; t: number; x: number}
	| {kind: 'mid'; index: number}

let mode: Mode | null = null
// How far off the strip a stop is taken to be removed.
const OFF = 36
const removing = ref(false)

const additive = (e: PointerEvent | MouseEvent) =>
	e.shiftKey || e.metaKey || e.ctrlKey

useDrag($strip, {
	disabled: computed(() => !!props.disabled),
	onClick(state, event) {
		const found = hit(
			state.initial[0] - state.left,
			state.initial[1] - state.top
		)
		if (found?.kind === 'mid') return
		if (!found) {
			// Where there is nothing, a stop is put: with a modifier it is what is selected that is meant.
			if (!additive(event)) addAt(state.initial[0] - state.left)
		} else if (!additive(event)) {
			select([found.index])
		} else if (selected.value.includes(found.index)) {
			select(selected.value.filter(i => i !== found.index))
		} else {
			select([...selected.value, found.index])
		}
	},
	onDragStart(state, event) {
		const x = state.initial[0] - state.left
		const found = hit(x, state.initial[1] - state.top)
		const curve = props.modelValue
		if (!found) return
		if (found.kind === 'mid') {
			mode = {kind: 'mid', index: found.index}
			return
		}
		const key = curve.keys[found.index]
		if (event.altKey && key) {
			mode = {kind: 'pull', from: curve, index: found.index, t: key.t, x}
			return
		}
		const keys = selected.value.includes(found.index)
			? selected.value
			: additive(event)
				? [...selected.value, found.index]
				: [found.index]
		select(keys)
		mode = {kind: 'stops', from: curve, keys, x}
	},
	onDrag(state) {
		if (!mode) return
		const x = state.xy[0] - state.left
		const y = state.xy[1] - state.top

		if (mode.kind === 'mid') {
			const a = current().keys[mode.index]
			const b = current().keys[mode.index + 1]
			if (!a || !b) return
			const h = Math.min(0.95, Math.max(0.05, (toT(x) - a.t) / (b.t - a.t)))
			setBias(mode.index, Math.abs(h - 0.5) < 0.02 ? 0.5 : h)
			return
		}
		const dt = ((x - mode.x) / inner.value) * span.value
		if (mode.kind === 'pull') {
			const t = Math.min(
				props.domain[1],
				Math.max(props.domain[0], mode.t + dt)
			)
			const [pulled, index] = pulledOut(mode.from, mode.index, t)
			write(pulled)
			select([index])
			return
		}
		// Taken off the strip it is gone, as long as something is left.
		const off = y < -OFF || y > BAR + TRACK + OFF
		removing.value = off && mode.keys.length < mode.from.keys.length
		if (removing.value) {
			write(remove(mode.from, mode.keys))
			return
		}
		const [next, at] = shifted(mode.from, mode.keys, dt, props.domain, NEAR())
		write(next)
		select(at)
	},
	onDragEnd() {
		if (removing.value) select([])
		removing.value = false
		const wrote = mode !== null
		mode = null
		if (wrote) confirm()
	},
})

// How near another a stop is brought to be at it, as far as the bar is wide.
const NEAR = () => (4 / inner.value) * span.value

function setBias(index: number, h: number) {
	const curve = current()
	write({
		...curve,
		keys: curve.keys.map((k, i) => {
			if (i !== index) return k
			const next: Key<string> = {...k, ease: ease.bias(h)}
			if (h === 0.5) delete (next as {ease?: unknown}).ease
			return next
		}),
	})
}

/** A stop where `x` of the strip is, of the color that is there, which is then what is selected. */
function addAt(x: number) {
	const t = Math.min(props.domain[1], Math.max(props.domain[0], toT(x)))
	const put = added(props.modelValue, t, space.value)
	if (!put) return
	write(put[0])
	select([put[1]])
	confirm()
}

//------------------------------------------------------------------------------
// The menu

const menu = ref<{at: [number, number]; items: MenuItem[]} | null>(null)

/** What is written and selected at once, as one thing done. */
function commit(curve: Curve<string>, chosen: readonly number[]) {
	write(curve)
	select(chosen)
	confirm()
}

function onContextMenu(event: MouseEvent) {
	if (props.disabled || !$strip.value) return
	event.preventDefault()
	event.stopPropagation()
	const box = $strip.value.getBoundingClientRect()
	const x = event.clientX - box.left
	const found = hit(x, event.clientY - box.top)
	const curve = props.modelValue
	const all = curve.keys.map((_, i) => i)
	const whole: MenuItem[] = [
		...(distributed(curve, all)
			? [
					{
						label: 'Distribute All Evenly',
						icon: 'mdi:distribute-horizontal-center',
						perform: () => commit(distributed(curve, all)![0], selected.value),
					},
				]
			: []),
		{
			label: 'Reverse Gradient',
			icon: 'mdi:swap-horizontal',
			perform: () => commit(reversed(curve, props.domain), []),
		},
	]
	let items: MenuItem[]
	if (found?.kind === 'mid') {
		const index = found.index
		items = [
			...(curve.keys[index]?.ease
				? [
						{
							label: 'Reset Midpoint',
							icon: 'mdi:restore',
							perform: () => {
								setBias(index, 0.5)
								confirm()
							},
						},
					]
				: []),
			...whole,
		]
	} else if (found) {
		// What is under the pointer is what is meant, with what is selected along with it.
		const chosen = selected.value.includes(found.index)
			? selected.value
			: [found.index]
		select(chosen)
		const only = chosen.length === 1 ? found.index : null
		const paired = only !== null && mate(curve.keys, only) !== null
		const spread = distributed(curve, chosen)
		items = [
			{
				label: 'Duplicate',
				icon: 'mdi:content-duplicate',
				perform: () => commit(...duplicated(curve, chosen, props.domain)),
			},
			...(chosen.length < curve.keys.length
				? [
						{
							label: 'Delete',
							icon: 'mdi:delete-outline',
							bindIcon: ['⌫'],
							perform: () => commit(remove(curve, chosen), []),
						},
					]
				: []),
			{separator: true},
			...(only === null
				? []
				: paired
					? [
							{
								label: 'Merge Hard Edge',
								icon: 'mdi:call-merge',
								perform: () =>
									commit(join(curve, only), [
										Math.min(only, mate(curve.keys, only)!),
									]),
							},
						]
					: [
							{
								label: 'Split into Hard Edge',
								icon: 'mdi:arrow-split-vertical',
								perform: () =>
									commit(split(curve, only, curve.keys[only]!.v), [only + 1]),
							},
						]),
			...(spread
				? [
						{
							label: 'Distribute Evenly',
							icon: 'mdi:distribute-horizontal-center',
							perform: () => commit(...spread),
						},
					]
				: []),
			...whole.filter(item => !spread || !('label' in item) || item.label !== 'Distribute All Evenly'),
		]
	} else {
		items = [
			{label: 'Add Stop', icon: 'mdi:plus', perform: () => addAt(x)},
			{separator: true},
			...whole,
		]
	}
	menu.value = {at: [event.clientX, event.clientY], items}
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
	}
}

//------------------------------------------------------------------------------
// The fields, for the stop selected last, which what is selected along with it follows

const primary = computed(() => selected.value.at(-1) ?? null)
const key = computed(() =>
	primary.value === null ? null : (props.modelValue.keys[primary.value] ?? null)
)

const percent = computed(() =>
	key.value ? ((key.value.t - props.domain[0]) / span.value) * 100 : 0
)

function setColor(color: string) {
	const chosen = new Set(selected.value)
	const curve = current()
	write({
		...curve,
		keys: curve.keys.map((k, i) => (chosen.has(i) ? {...k, v: color} : k)),
	})
}

function setPercent(value: number) {
	const [next, at] = shifted(
		current(),
		selected.value,
		((value - percent.value) / 100) * span.value,
		props.domain
	)
	write(next)
	select(at)
}
</script>

<template>
	<div class="TqInputGradient" :class="{disabled}">
		<div
			ref="$strip"
			class="strip"
			tabindex="0"
			@contextmenu="onContextMenu"
			@keydown="onKeydown"
		>
			<div class="bar" :style="{height: BAR + 'px'}">
				<div class="ramp" :style="{background}" />
			</div>
			<svg class="track" :width="width" :height="TRACK">
				<rect
					v-for="mid in midpoints"
					:key="'m' + mid.index"
					class="mid"
					:x="mid.x - 2.5"
					y="3.5"
					width="5"
					height="5"
					:transform="`rotate(45 ${mid.x} 6)`"
				/>
				<g
					v-for="stop in stops"
					:key="stop.index"
					class="stop"
					:class="{selected: stop.selected}"
				>
					<path
						class="tip"
						:d="`M${stop.x - 3},5 L${stop.x},1 L${stop.x + 3},5`"
					/>
					<rect
						:x="stop.x + (stop.half === 'second' ? 0 : -5.5)"
						y="5"
						:width="stop.half ? 5.5 : 11"
						height="11"
						:rx="stop.half ? 0 : 2"
						:fill="stop.color"
					/>
				</g>
			</svg>
		</div>
		<Popover
			v-if="menu"
			:reference="$strip"
			:placement="menu.at"
			:open="true"
			teleport=".TqViewport"
			@update:open="$event || (menu = null)"
		>
			<Menu :items="menu.items" @close="menu = null" />
		</Popover>
		<div v-if="!plain && key" class="fields">
			<InputColor
				:modelValue="key.v"
				alpha
				:disabled="disabled"
				@update:modelValue="setColor"
				@confirm="confirm"
			/>
			<InputNumber
				:modelValue="percent"
				:min="0"
				:max="100"
				suffix="%"
				:disabled="disabled"
				@update:modelValue="setPercent"
				@confirm="confirm"
			/>
		</div>
	</div>
</template>

<style lang="stylus" scoped>
@import '../common.styl'

.TqInputGradient
	display flex
	flex-direction column
	gap 4px
	min-width 0

	&.disabled
		opacity .5

.strip
	position relative
	touch-action none
	outline none
	border-radius var(--tq-radius-input)

	&:focus-visible
		box-shadow 0 0 0 1px var(--tq-color-accent)

.bar
	margin 0 7px
	border-radius var(--tq-radius-input)
	overflow hidden
	// What is behind a color that is clear.
	background-color #fff
	background-image linear-gradient(45deg, #ccc 25%, transparent 25%, transparent 75%, #ccc 75%), linear-gradient(45deg, #ccc 25%, transparent 25%, transparent 75%, #ccc 75%)
	background-size 8px 8px
	background-position 0 0, 4px 4px

.ramp
	width 100%
	height 100%

.track
	display block

.mid
	fill var(--tq-color-text-mute)

.stop
	rect
		stroke var(--tq-color-border)
		stroke-width 1

	.tip
		fill none
		stroke var(--tq-color-text-mute)
		stroke-width 1

	&.selected
		rect
			stroke var(--tq-color-accent)
			stroke-width 2

		.tip
			stroke var(--tq-color-accent)
			stroke-width 2

.fields
	display grid
	grid-template-columns 1fr 1fr
	gap 4px
	align-items center
</style>
