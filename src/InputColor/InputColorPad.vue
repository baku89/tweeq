<script lang="ts" setup>
import {
	useEventListener,
	useFocus,
	useFocusWithin,
	useMagicKeys,
	whenever,
} from '@vueuse/core'
import chroma from 'chroma-js'
import Color from 'colorjs.io'
import {vec2} from 'linearly'
import {computed, ref, shallowRef, toRef, useTemplateRef, watch} from 'vue'

import {GlslCanvas} from '../GlslCanvas'
import {Popover} from '../Popover'
import {useMultiSelectStore} from '../stores/multiSelect'
import {useThemeStore} from '../stores/theme'
import {Tooltip} from '../Tooltip'
import {TweakOverlay} from '../TweakOverlay'
import {type InputEmits} from '../types'
import {useCopyPaste} from '../use/useCopyPaste'
import {useDrag} from '../use/useDrag'
import {useModifierKeys} from '../use/useModifierKeys'
import InputColorPicker from './InputColorPicker.vue'
import PadFragmentString from './pad.frag'
import SliderFragmentString from './slider.frag'
import {
	type ColorChannel,
	colorChannelToIndex,
	type HSVA,
	type InputColorProps,
} from './types'
import {
	carriedAlong,
	css2hsva,
	hsv2rgb,
	hsva2hex,
	tweakHSVAChannel,
} from './utils'
import WheelFragmentString from './wheel.frag'

const model = defineModel<string>({required: true})
const props = withDefaults(defineProps<InputColorProps>(), {
	alpha: true,
})
const emit = defineEmits<
	InputEmits & {
		'update:tweaking': [boolean]
		'update:mixed': [colors: string[]]
	}
>()

const theme = useThemeStore()

defineSlots<{
	default: void
}>()

const $button = useTemplateRef('$button')
const open = ref(false)

const {h, f, a, s, v, r, g, b} = useMagicKeys()
const {shift, meta, control, alt} = useModifierKeys()

const ctrlOrCommand = computed(() => meta.value || control.value)

const tweakMode = computed(() => {
	if (shift.value || h!.value || f!.value) {
		return 'h'
	}

	if (s!.value) return 's'
	if (v!.value) return 'v'

	if (r!.value) return 'r'
	if (g!.value) return 'g'
	if (b!.value) return 'b'

	if (props.alpha && (alt.value || a!.value)) {
		return 'a'
	}

	return 'pad'
})

const local = shallowRef<HSVA>({h: 0, s: 0, v: 0, a: 0})
const decompose = css2hsva
const compose = hsva2hex

const $floating = useTemplateRef('$floating')
const floatingFocused = useFocusWithin($floating).focused

const temporarilyHidePopup = computed(() => {
	return !floatingFocused.value && (shift.value || ctrlOrCommand.value)
})

const tweakWidth = theme.popupWidth

// Most of the wheel stays in view near an edge. A little of it may stick out.
const OVERLAY_REACH = tweakWidth * 0.35

let localOnTweak: HSVA | null = null

// The colors it stands for, as they were when a drag began, if each is to be changed by as
// much: what is done to the others selected along with it is done to each of them too.
let mixedOnTweak: HSVA[] | null = null
/** What each of them has come to, while they are dragged, for where each is to be shown. */
const mixedNow = shallowRef<HSVA[] | null>(null)

function beginOthers() {
	multi.begin()
	const mixed = props.mixedRelative ? (props.mixed ?? []) : []
	mixedOnTweak = new Set(mixed).size > 1 ? mixed.map(decompose) : null
	mixedNow.value = mixedOnTweak
}

function applyOthers(change: (hsva: HSVA) => HSVA) {
	multi.apply(change)
	if (mixedOnTweak) {
		const changed = mixedOnTweak.map(change)
		mixedNow.value = changed
		emit('update:mixed', changed.map(compose))
	}
}

/**
 * The others go as far as this one has, from where it was when the drag began to where it is now:
 * not by each step it took on the way, so that one taken to grey and back has them as they were.
 */
function carryOthers() {
	if (localOnTweak) applyOthers(carriedAlong(localOnTweak, local.value))
}

/** What it is itself goes by `local`, unless it stands for several that each go their own way. */
function sayOwn() {
	if (!mixedOnTweak) model.value = compose(local.value)
}

// Whether the picker was open when this press began. The native popover is
// `auto`, so Chrome light-dismisses it on the pointerdown of a click on the
// button (the button is outside the popover); by onClick `open` is already
// false and would read as "open it again". Our pointerdown listener runs before
// that default action, so this is the state the user actually clicked on.
let openOnPointerDown = false
useEventListener($button, 'pointerdown', () => {
	openOnPointerDown = open.value
})

const {origin, dragging: tweaking} = useDrag($button, {
	disabled: toRef(() => props.disabled ?? false),
	lockPointer: true,
	onClick() {
		if (multi.multiSelected) return
		const next = !openOnPointerDown
		// useDrag reports a click from the pointerup handler. Chrome light-
		// dismisses an `auto` popover on the press that ends outside it: older
		// versions did it on pointerup, Chrome 159 does it on `click`, which with
		// a real mouse is a task of its own after pointerup. A popover shown before
		// that is closed by it, so open only once the click has been dispatched
		// (or, should no click follow, a moment later).
		let done = false
		const show = () => {
			if (done) return
			done = true
			window.removeEventListener('click', onClickDispatched, true)
			setTimeout(() => {
				open.value = next
			})
		}
		const onClickDispatched = () => show()
		window.addEventListener('click', onClickDispatched, true)
		setTimeout(show, 300)
	},
	onDragStart() {
		local.value = localOnTweak = decompose(model.value)
		beginOthers()
		emit('update:tweaking', true)
	},
	onDrag({delta}) {
		const [dx, dy] = vec2.div(delta, [tweakWidth, -tweakWidth])

		const mode = tweakMode.value

		if (mode === 'pad') {
			local.value = tweakHSVAChannel(local.value, 's', dx)
			local.value = tweakHSVAChannel(local.value, 'v', dy)
		} else {
			local.value = tweakHSVAChannel(local.value, mode, mode === 'v' ? dy : dx)
		}

		carryOthers()
		sayOwn()
	},
	onDragEnd() {
		emit('confirm')
		multi.commit()
		mixedOnTweak = null
		mixedNow.value = null
		emit('update:tweaking', false)
	},
})

/**
 * Wheel is assigned to tewak the hue
 */
const wheelTweaking = ref(false)
let wheelTweakingTimeout: ReturnType<typeof setTimeout> | undefined

useEventListener(
	$button,
	'wheel',
	e => {
		if (tweaking.value) {
			e.preventDefault()
			e.stopPropagation()
			local.value = tweakHSVAChannel(local.value, 'h', (e.deltaY / 360) * 0.5)
			sayOwn()
			carryOthers()
		}
		wheelTweaking.value = true
		clearTimeout(wheelTweakingTimeout)
		wheelTweakingTimeout = setTimeout(() => {
			wheelTweaking.value = false
		}, 500)
	},
	{passive: false}
)

// Which channel is being dragged can change on the way: what the others go by is still where
// this one was when the drag began, so nothing done before the change is lost to them.

// Update local value when model value changes externally
watch(
	model,
	model => {
		if (tweaking.value) return

		local.value = decompose(model)
	},
	{immediate: true, flush: 'sync'}
)

whenever(tweaking, () => {
	open.value = false
})

const overlayLabel = computed<[string, string, boolean?][]>(() => {
	const mode = tweakMode.value
	if (mode === 'h') {
		const h = (local.value.h * 360).toFixed(1)
		return [['Hue', h + '°']]
	} else if (mode === 's' || mode === 'v' || mode === 'a') {
		const label = mode === 's' ? 'Sat' : mode === 'v' ? 'Val' : 'α'
		const value = (local.value[mode] * 100).toFixed(1)
		return [[label, value + '%']]
	} else if (mode === 'r' || mode === 'g' || mode === 'b') {
		const label = mode.toUpperCase()
		const rgb = hsv2rgb(local.value)
		const value = (rgb[mode] * 255).toFixed(0)
		return [[label, value, true]]
	} else {
		const s = (local.value.s * 100).toFixed(1)
		const v = (local.value.v * 100).toFixed(1)
		return [
			['Sat', s + '%'],
			['Val', v + '%'],
		]
	}
})

// Styles
const tweakUIOffset = computed(() => {
	return {
		left: `${origin.value[0]}px`,
		top: `${origin.value[1]}px`,
	}
})

/** What is no color, as `none` is, which is struck through from corner to corner. */
const absent = computed(() => !chroma.valid(model.value))

const defaultButtonStyle = computed(() => {
	// A string that is no color, as `none` is, has nothing to contrast.
	const contrast = chroma.valid(model.value)
		? Color.contrastWCAG21(model.value, theme.backgroundColor)
		: 0

	// Several colors are stripes of each, slanted, as wide as one another, with no color being white.
	// Each of them once, however many have it.
	const mixed = [...new Set(props.mixed ?? [])]
	if (mixed.length > 1) {
		const stops = mixed.map((each, i) => {
			const color = chroma.valid(each) ? each : 'white'
			return `${color} ${(i / mixed.length) * 100}% ${((i + 1) / mixed.length) * 100}%`
		})
		return {
			color: 'transparent',
			background: `linear-gradient(135deg, ${stops.join(', ')})`,
			'--outline': 'var(--tq-color-border)',
		}
	}

	return {
		color: absent.value ? 'transparent' : model.value,
		'--outline': contrast > 1.1 ? 'transparent' : 'var(--tq-color-border)',
	}
})

const overlayStyle = computed(() => {
	return {
		transformOrigin: `${origin.value[0]}px ${origin.value[1]}px`,
	}
})

const tweakPreviewStyle = computed(() => {
	let color = chroma(chroma.valid(model.value) ? model.value : 'black')

	if (tweakMode.value !== 'a') {
		color = color.alpha(1)
	}

	return {
		...tweakUIOffset.value,
		color: color.css(),
	}
})

const padStyle = computed(() => {
	return {
		opacity: tweakMode.value === 'pad' ? 1 : 0.1,
		left: `${origin.value[0] - local.value.s * tweakWidth}px`,
		top: `${origin.value[1] - (1 - local.value.v) * tweakWidth}px`,
	}
})

const padUniforms = computed(() => {
	const {h, s, v, a} = local.value
	return {
		hsva: [h, s, v, a],
		axes: [colorChannelToIndex('s'), colorChannelToIndex('v')],
	}
})

const wheelUniforms = computed(() => {
	const {h, s, v, a} = local.value
	return {
		hsva: [h, s, v, a],
	}
})

const wheelStyle = computed(() => {
	return {
		...tweakUIOffset.value,
		opacity: tweakMode.value === 'h' || wheelTweaking.value ? 1 : 0.1,
		rotate: `${local.value.h * -360}deg`,
	}
})

const sliderStyle = computed(() => {
	if (tweakMode.value === 'pad') return {}

	let value: number

	if (
		tweakMode.value === 'r' ||
		tweakMode.value === 'g' ||
		tweakMode.value === 'b'
	) {
		const rgb = hsv2rgb(local.value)
		value = rgb[tweakMode.value]
	} else {
		value = local.value[tweakMode.value]
	}

	const offsetAxis = -(value - 0.5) * tweakWidth

	const offset: vec2 =
		tweakMode.value === 'v' ? [0, offsetAxis] : [offsetAxis, 0]

	return {
		left: `${origin.value[0] + offset[0]}px`,
		top: `${origin.value[1] - offset[1]}px`,
	}
})

/**
 * Each of the colors it stands for, as a dot where that color is on what is shown: on the pad by
 * how saturated and how light it is, around the wheel by its hue, and along a slider by the one
 * channel. They are where they are against the one being dragged, which is where the pointer is.
 */
const dots = computed((): {color: string; left: string; top: string}[] => {
	const colors =
		mixedNow.value ??
		[...new Set(props.mixed ?? [])].filter(each => chroma.valid(each)).map(decompose)
	if (colors.length < 2) return []
	const [ox, oy] = origin.value
	const own = local.value
	const mode = tweakMode.value
	const place = (hsva: HSVA): [number, number] => {
		if (mode === 'pad') {
			return [ox + (hsva.s - own.s) * tweakWidth, oy - (hsva.v - own.v) * tweakWidth]
		}
		if (mode === 'h') {
			// Around the middle of the ring, whose top is where the pointer is, by how far round from this one.
			const radius = tweakWidth / 2 - 2
			const turn = (hsva.h - own.h) * Math.PI * 2
			return [ox + Math.sin(turn) * radius, oy + tweakWidth / 2 - 4 - Math.cos(turn) * radius]
		}
		const channel = (of: HSVA): number =>
			mode === 'r' || mode === 'g' || mode === 'b' ? hsv2rgb(of)[mode] : of[mode]
		const along = (channel(hsva) - channel(own)) * tweakWidth
		return mode === 'v' ? [ox, oy - along] : [ox + along, oy]
	}
	return colors.map(hsva => {
		const [left, top] = place(hsva)
		return {color: compose({...hsva, a: 1}), left: `${left}px`, top: `${top}px`}
	})
})

const sliderUniforms = computed(() => {
	const {h, s, v, a} = local.value
	return {
		hsva: [h, s, v, a],
		axis: colorChannelToIndex(tweakMode.value as ColorChannel),
		offset: 0,
	}
})

//------------------------------------------------------------------------------
// Multi Select

const focusing = useFocus($button).focused

const multi = useMultiSelectStore().register({
	type: 'color',
	el: $button,
	focusing,
	// What it stands for, for a host to select it by, as the other inputs say.
	data: toRef(() => props.multiSelectData),
	getValue: () => local.value,
	setValue(value: HSVA) {
		local.value = value
		model.value = compose(value)
	},
	confirm() {
		emit('confirm')
	},
})

whenever(
	() => multi.multiSelected,
	() => {
		open.value = false
	}
)

//------------------------------------------------------------------------------
// Copy and paste

useCopyPaste({
	target: $button,
	onCopy() {
		navigator.clipboard.writeText(model.value)
	},
	onPaste: async () => {
		const text = await navigator.clipboard.readText()
		if (!text) return
		model.value = text

		const hsva = decompose(text)

		multi.apply(() => hsva)
		multi.commit()
	},
})

//------------------------------------------------------------------------------
// Component settings

defineOptions({
	inheritAttrs: false,
})
</script>

<template>
	<button
		ref="$button"
		v-bind="$attrs"
		class="TqInputColorPad"
		:disabled="disabled"
		:class="{focus: (open && temporarilyHidePopup) || multi.subfocus}"
	>
		<slot>
			<div
				class="default-button"
				:class="{open, tweaking, absent: absent && new Set(mixed ?? []).size < 2}"
				:style="defaultButtonStyle"
				:inline-position="inlinePosition"
				:block-position="blockPosition"
			/>
		</slot>
	</button>
	<Popover
		:open="open && !temporarilyHidePopup"
		:reference="$button"
		placement="bottom-start"
		:offset="4"
		@update:open="open = $event"
	>
		<div ref="$floating" class="floating">
			<InputColorPicker
				v-model="model"
				:alpha="alpha"
				:pickers="pickers"
				:presets="presets"
				@confirm="emit('confirm')"
			/>
		</div>
	</Popover>
	<TweakOverlay
		v-if="tweaking"
		:keepInView="{center: origin, reach: OVERLAY_REACH}"
	>
		<div class="overlay" :style="overlayStyle">
			<template
				v-if="
					tweakMode === 'pad' ||
					tweakMode === 'h' ||
					tweakMode === 's' ||
					tweakMode === 'v'
				"
			>
				<GlslCanvas
					class="pad"
					:fragmentString="PadFragmentString"
					:uniforms="padUniforms"
					:style="padStyle"
				/>
				<GlslCanvas
					class="wheel"
					:fragmentString="WheelFragmentString"
					:uniforms="wheelUniforms"
					:style="wheelStyle"
				/>
			</template>
			<GlslCanvas
				v-if="
					tweakMode === 's' ||
					tweakMode === 'v' ||
					tweakMode === 'r' ||
					tweakMode === 'g' ||
					tweakMode === 'b' ||
					tweakMode === 'a'
				"
				class="slider"
				:class="{[tweakMode]: true}"
				:fragmentString="SliderFragmentString"
				:uniforms="sliderUniforms"
				:style="sliderStyle"
			/>
			<!-- Each of the colors it stands for, where it is on what is shown. -->
			<div
				v-for="(dot, i) in dots"
				:key="i"
				class="mixed-dot"
				:style="{left: dot.left, top: dot.top, background: dot.color}"
			/>
			<div class="tweak-preview" :style="tweakPreviewStyle" />
			<Tooltip class="overlay-label" :style="tweakUIOffset">
				<template v-for="([label, value, rgb], i) in overlayLabel" :key="i">
					<label>{{ label }}</label>
					<span class="value" :rgb="rgb">{{ value }}</span>
				</template>
			</Tooltip>
		</div>
	</TweakOverlay>
</template>

<style lang="stylus" scoped>
@import './common.styl'

$color-absent = #e5252a

.TqInputColorPad
	width fit-content
	position relative
	display flex

	// The color is still to be read, so it is faded rather than taken away.
	&:disabled
		cursor not-allowed

		.default-button
			opacity .4
			--outline var(--tq-color-border) !important

.default-button
	position relative
	overflow hidden
	border-radius var(--tq-radius-input)
	width var(--tq-input-height)
	height var(--tq-input-height)
	hover-transition(box-shadow)
	background-checkerboard()
	use-input-position()
	box-shadow inset 0 0 0 1px var(--outline)

	&.absent
		background white linear-gradient(to top right, transparent calc(50% - 1px), $color-absent calc(50% - 1px), $color-absent calc(50% + 1px), transparent calc(50% + 1px))

	.TqInputColorPad:focus &,
	.TqInputColorPad.focus &,
	.TqInputColorPad:not(:disabled) &:hover, &.tweaking
		--outline var(--tq-color-accent) !important
		box-shadow 0 0 0 1px var(--outline)

.floating
	width var(--tq-popup-width)
	position relative
	popup-style()

.overlay
	input-overlay()
	active-transition(opacity, scale)
	opacity 1

	&.v-enter-from,
	&.v-leave-to
		opacity 0
		scale .5

:is(.pad, .wheel, .slider)
	position fixed
	border-radius var(--tq-radius-input)
	width var(--tq-popup-width)
	overflow hidden
	active-transition(opacity)

.pad
	position absolute
	aspect-ratio 1
	mask linear-gradient(to right, black 4px, transparent 4px, transparent calc(100% - 4px), black calc(100% - 4px)) 0 0,
		linear-gradient(to bottom, black 4px, transparent 4px, transparent calc(100% - 4px), black calc(100% - 4px)) 0 0

.wheel
	aspect-ratio 1
	border-radius 50%
	margin-left calc(var(--tq-popup-width) / -2)
	margin-top -4px

	dot(angle)
		'radial-gradient(closest-side, black 80%, transparent 100%) calc(50% + sin(%s) * (50% - 6px)) calc(50% - cos(%s) * (50% - 6px)) / 4px 4px' % (angle angle)

	mask \
		radial-gradient(closest-side, transparent calc(100% - 4.5px), black calc(100% - 4px)),
		dot(0deg), dot(60deg), dot(120deg), dot(180deg), dot(240deg), dot(300deg)
	mask-repeat no-repeat

.slider
	height calc(0.5 * var(--tq-input-height))
	transform translate(-50%, -50%)
	color transparent
	background-checkerboard()

	&.v
		transform translate(-50%, -50%) rotate(-90deg)

.mixed-dot
	position absolute
	width 10px
	height 10px
	margin -5px 0 0 -5px
	border-radius 50%
	pointer-events none
	box-shadow 0 0 0 1.5px white, 0 0 0 2.5px rgba(0, 0, 0, .35)

.tweak-preview
	position absolute
	overflow hidden
	width var(--tq-input-height)
	height var(--tq-input-height)
	margin calc(var(--tq-input-height) / -2) 0 0 calc(var(--tq-input-height) / -2)
	pointer-events none
	active-transition(transform, border-radius)
	transform scale(1.8)
	border-radius calc(var(--tq-input-height) / 2)
	background-checkerboard()
	box-shadow 0 0 1px 0px var(--tq-color-shadow)

.overlay-label
	position absolute
	transform translate(-50%, calc(-100% - var(--tq-input-height) * 1.7))
	display flex
	gap .2em

	.value
		width 3.7em
		text-align right
		color var(--tq-color-text)

		&:not(:last-child)
			margin-right 1em

		&[rgb]
			width 2.2em
</style>
