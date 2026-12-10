<script setup lang="ts">
import {Path} from '@baku89/pave'
import {useElementBounding, useMagicKeys} from '@vueuse/core'
import {scalar, vec2} from 'linearly'
import {range} from 'lodash-es'
import {
	computed,
	nextTick,
	ref,
	toRef,
	useTemplateRef,
	watch,
	watchSyncEffect,
} from 'vue'

import {InputTextBase} from '../InputTextBase'
import {type MenuItem} from '../Menu'
import {useMultiSelectStore} from '../stores/multiSelect'
import {Tooltip} from '../Tooltip'
import {TweakOverlay} from '../TweakOverlay'
import {type InputEmits} from '../types'
import {useDrag} from '../use/useDrag'
import {type ValidateResult} from '../validator'
import {type InputTimeProps, type TimeFormat} from './types'
import {
	formatTimecode,
	nominalRate,
	replaceTimecodeWithFrames,
	useInputTimeContext,
} from './utils'

const model = defineModel<number>({required: true})

const props = withDefaults(defineProps<InputTimeProps>(), {
	frameRate: 24,
	min: -Infinity,
	max: Infinity,
})

const emit = defineEmits<InputEmits>()

/** The whole number of frames a second is counted by: 30 for 29.97. */
const nominal = computed(() => nominalRate(props.frameRate))

const context = useInputTimeContext()

const focused = ref(false)

const $input = useTemplateRef('$input')

// The tweak overlay renders in the browser top layer (a full-viewport popover),
// so it can't centre on the input with CSS percentages — that would centre it on
// the viewport. Position it at the input's viewport-space centre instead.
const inputBounds = useElementBounding(
	computed(() => $input.value?.$el as HTMLElement | undefined)
)
const overlayStyle = computed(() => ({
	left: `${inputBounds.x.value + inputBounds.width.value / 2}px`,
	top: `${inputBounds.y.value + inputBounds.height.value / 2}px`,
}))

//------------------------------------------------------------------------------
// Tweak

const {
	q: doSnap,
	shift: increaseTweakScale,
	alt: decreaseTweakScale,
	h: forceHourTweak,
	m: forceMinuteTweak,
	s: forceSecondTweak,
	t: forceFrameTweak,
} = useMagicKeys()

const tweakScaleByHover = ref<number>(0)
const tweakScaleOffset = computed(() => {
	if (increaseTweakScale!.value) return 1
	if (decreaseTweakScale!.value) return -1
	return 0
})
const tweakScale = computed(() => {
	if (forceFrameTweak!.value) return 0
	if (forceSecondTweak!.value) return 1
	if (forceMinuteTweak!.value) return 2
	if (forceHourTweak!.value) return 3

	return scalar.clamp(tweakScaleByHover.value + tweakScaleOffset.value, 0, 3)
})

const tweakSpeed = computed(() => {
	const scale = tweakScale.value
	const fps = nominal.value

	if (scale <= 0) return 1 / 4 // frames
	if (scale === 1) return fps / 10 // seconds
	if (scale === 2) return (fps * 60) / 10 // minutes
	return (fps * 60 * 60) / 100 // hours
})

const tweakSnapParams = computed<[step: number, offset: number]>(() => {
	const scale = tweakScale.value
	const fps = nominal.value

	if (!doSnap!.value) return [1, 0]

	if (scale === 0) return [1, 0]
	if (scale === 1) return [fps, model.value % fps]
	if (scale === 2) return [fps * 60, model.value % (fps * 60)]
	return [fps * 60 * 60, model.value % (fps * 60 * 60)]
})

const tweakLocal = ref(0)
let tweakAccumlated = 0

const {dragging: tweaking} = useDrag($input, {
	disabled: toRef(() => props.disabled ?? false),
	lockPointer: true,
	onClick(_, e) {
		const target = e.target as HTMLElement
		if (!target.classList.contains('digit')) {
			$input.value!.select()
		} else {
			const digitsInOrder = [...digits.value!].reverse()
			const len = digitsInOrder.length
			const i = len - tweakScale.value - 1
			const str = digitsInOrder.slice(0, i).join(':')

			const start = str.length === 0 ? 0 : str.length + 1
			const width = digitsInOrder[i]!.length

			$input.value!.select(start, start + width)
		}
	},
	onDragStart() {
		tweakLocal.value = model.value
		tweakAccumlated = 0
		multi.begin()
		emit('focus')
	},
	onDrag({delta: [dx]}) {
		tweakLocal.value = scalar.clamp(
			tweakLocal.value + dx * tweakSpeed.value,
			props.min,
			props.max
		)
		tweakAccumlated += dx
		multi.apply(x => x + tweakAccumlated)
	},
	onDragEnd() {
		emit('confirm')
		multi.commit()
		emit('blur')
	},
})

watch(
	doSnap!,
	(curt, prev) => {
		if (!curt && prev) {
			tweakLocal.value = model.value
		}
	},
	{flush: 'sync'}
)

watchSyncEffect(() => {
	const value = scalar.clamp(
		scalar.quantize(tweakLocal.value, ...tweakSnapParams.value),
		props.min,
		props.max
	)

	if (tweaking.value) {
		model.value = value
	}
})

//------------------------------------------------------------------------------
// Multi Select

const multi = useMultiSelectStore().register({
	type: 'number',
	el: $input,
	focusing: computed(() => focused.value || tweaking.value),
	getValue: () => model.value,
	setValue(value) {
		model.value = scalar.clamp(value, props.min, props.max)
	},
	confirm() {
		emit('confirm')
	},
})

//------------------------------------------------------------------------------
// State management

function print(model: number, format: TimeFormat) {
	if (format === 'frames') {
		return model + 'F'
	}

	return formatTimecode(model, props.frameRate, props.dropFrame)
}

const display = ref('')

// Model -> Display
watch(
	() => [model.value, context.format, focused.value] as const,
	([model, format, focused]) => {
		if (focused) return
		display.value = print(model, format)
	},
	{immediate: true, flush: 'sync'}
)

let localAtFocus = 0

type Parser = (
	x: number,
	context: {i: number; fps: number}
) => ValidateResult<number>

const parse = computed<Parser>(() => {
	const code = replaceTimecodeWithFrames(display.value, props.frameRate)

	try {
		const fn = eval(`(x, {i, fps}) => {
			try {
				const value = (${code})
				if (typeof value === 'number') {
					return {value, log: []}
				} else {
					return {value, log: ['Value is not a number']}
				}
			} catch (e) {
				return {log: [e.message]}
			}
		}`)
		return fn
	} catch (e) {
		return () => ({value: undefined, log: [(e as Error).message]})
	}
})

const parseResult = computed(() =>
	parse.value(localAtFocus, {i: multi.index, fps: props.frameRate})
)

const validLocal = ref<number>()

watchSyncEffect(() => {
	if (parseResult.value.value === undefined) return

	validLocal.value = parseResult.value.value

	if (focused.value) {
		model.value = validLocal.value
	}
})

watchSyncEffect(() => {
	if (focused.value) {
		localAtFocus = model.value
		emit('focus')
	} else {
		emit('blur')
	}
})

watchSyncEffect(() => {
	const _parse = parse.value
	if (!tweaking.value && !focused.value) return

	multi.apply((x, ctx) => {
		const result = _parse(x, {...ctx, fps: props.frameRate})
		return result.value === undefined ? x : result.value
	})
})

function confirm() {
	emit('confirm')
	multi.commit()
	nextTick(() => {
		display.value = print(model.value, context.format)
	})
}

function onReset() {
	if (props.default !== undefined) {
		model.value = props.default
		emit('confirm')
	}
}

// Right-click menu: switch the (app-wide, persisted) display format. A check
// marks the active one; the display re-renders via the format watcher.
const formatMenuItems = computed<MenuItem[]>(() => [
	{
		label: 'Frames',
		icon: context.format === 'frames' ? 'mdi:check' : undefined,
		perform: () => (context.format = 'frames'),
	},
	{
		label: 'SMPTE Timecode',
		icon: context.format === 'timecode' ? 'mdi:check' : undefined,
		perform: () => (context.format = 'timecode'),
	},
])

//------------------------------------------------------------------------------
// Display

const digits = computed(() => {
	if (context.format === 'frames') {
		return null
	}
	return display.value.split(':').reverse()
})

function getDigitLabel(i: number) {
	if (i === 0) return 'F'
	if (i === 1) return 'Secs'
	if (i === 2) return 'Mins'
	return 'Hrs'
}

//------------------------------------------------------------------------------
// Hotkeys

function increment(inc: number) {
	model.value = scalar.clamp(model.value + inc, props.min, props.max)
	confirm()
}

//------------------------------------------------------------------------------
// Overlay

function radialLine(t: number, innerRadius: number, outerRadius: number) {
	const deg = t * 360 - 90
	return Path.line(
		vec2.dir(deg, innerRadius, [50, 50]),
		vec2.dir(deg, outerRadius, [50, 50])
	)
}

const meters = computed(() => {
	const scale = tweakScale.value
	const fps = nominal.value

	let angles
	if (scale === 0) {
		angles = range(0, 1, 1 / fps)
	} else {
		angles = range(0, 1, 1 / 12)
	}

	const lines = angles.map(a => radialLine(a, 48, 49))

	return Path.toD(Path.merge(lines))
})

const frameTick = computed(() => {
	const f = model.value % nominal.value
	return Path.toD(radialLine(f / nominal.value, 48, 48))
})

const secondTick = computed(() => {
	const s = Math.floor(model.value / nominal.value) % 60
	return Path.toD(radialLine(s / 60, -15, 45))
})

const minuteTick = computed(() => {
	const m = Math.floor(model.value / (nominal.value * 60)) % 60
	return Path.toD(radialLine(m / 60, 0, 40))
})

const hourTick = computed(() => {
	const h = Math.floor(model.value / (nominal.value * 60 * 60)) % 24

	if (h === 0) return Path.toD(Path.empty)

	return Path.toD(radialLine(h / 12, 0, 20))
})
</script>

<template>
	<InputTextBase
		ref="$input"
		v-model:focused="focused"
		v-model="display"
		class="TqInputTime"
		:inline-position="inlinePosition"
		:block-position="blockPosition"
		:ignoreInput="!focused"
		:active="multi.subfocus"
		:disabled="disabled"
		font="numeric"
		leftIcon="mdi-clock"
		align="center"
		:default="props.default"
		:menuItems="formatMenuItems"
		@confirm="confirm"
		@reset="onReset"
		@pointerenter="tweakScaleByHover = 0"
		@keydown.exact.up.prevent="increment(nominal)"
		@keydown.exact.down.prevent="increment(-nominal)"
		@keydown.exact.alt.up.prevent="increment(1)"
		@keydown.exact.alt.down.prevent="increment(-1)"
		@keydown.exact.shift.up.prevent="increment(60 * nominal)"
		@keydown.exact.shift.down.prevent="increment(-60 * nominal)"
	>
		<template #inactiveContent>
			<div class="digits">
				<template v-if="digits">
					<template v-for="(digit, i) in digits" :key="i">
						<div
							class="digit"
							:class="{tweak: tweakScale === i}"
							@pointerenter="tweakScaleByHover = i"
						>
							{{ digit }}
							<Tooltip v-if="tweakScale === i" class="digit-label">
								<label>{{ getDigitLabel(i) }}</label>
							</Tooltip>
						</div>
						<div v-if="i !== digits.length - 1" class="separator">:</div>
					</template>
				</template>
				<div v-else>
					{{ display }}
				</div>
			</div>
		</template>
		<template #front>
			<TweakOverlay v-if="tweaking">
				<Transition appear>
					<div class="overlay" :style="overlayStyle">
						<svg class="overlay-svg" viewBox="0 0 100 100">
							<!-- <circle cx="50" cy="50" r="50" class="bold gray" /> -->
							<path :d="meters" class="meters" />
							<path :d="frameTick" class="frame" :tweaking="tweakScale === 0" />
							<path
								:d="secondTick"
								class="second"
								:tweaking="tweakScale === 1"
							/>
							<path
								:d="minuteTick"
								class="minute"
								:tweaking="tweakScale === 2"
							/>
							<path :d="hourTick" class="hour" :tweaking="tweakScale === 3" />
						</svg>
					</div>
				</Transition>
			</TweakOverlay>
		</template>
	</InputTextBase>
</template>

<style lang="stylus" scoped>
@import '../common.styl'

.TqInputTime
	position relative
	overflow visible

.digits
	z-index 100
	position absolute
	inset 0
	display flex
	align-items center
	justify-content center
	flex-direction row-reverse

.digit
	position relative
	padding .1em .2em
	border-radius var(--tq-radius-input)

	.TqInputTime:not(:has(:disabled)):hover &.tweak
		background set-alpha(--tq-color-text-subtle, .3)

.digit-label
	position absolute
	z-index 1
	bottom calc(100% + .6em)
	left 50%
	transform translate(-50%, 0)
	display none

	.TqInputTime:not(:has(:disabled)):hover &
		display block

.separator
	padding .1em 0
	font-weight bold
	color var(--tq-color-text-mute)

$size = 360px

.overlay
	input-overlay()
	z-index 0
	// top/left come from :style (the input's viewport-space centre); translate
	// re-centres the box on that point.
	position absolute
	inset auto
	pointer-events none
	hover-transition(scale, opacity)
	width $size
	height $size
	translate -50% -50%
	mask radial-gradient(closest-side, transparent 0%, black 50%)


	&.v-enter-from,
	&.v-leave-to
		opacity 0
		scale .5


.overlay-svg
	overflow visible
	width $size !important
	height $size !important

	path, circle
		stroke var(--tq-color-text-subtle)
		vector-effect non-scaling-stroke

	.frame
		stroke-width 10
		stroke var(--tq-color-border)

	.second
		stroke-width 1

	.minute
		stroke-width 3

	.hour
		stroke-width 5

	[tweaking=true]
		stroke var(--tq-color-accent)
</style>
