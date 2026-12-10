<script lang="ts" setup>
import {Path} from '@baku89/pave'
import {useFocus, useMagicKeys, useWindowSize} from '@vueuse/core'
import {Rect} from 'geome'
import {scalar, vec2} from 'linearly'
import {range} from 'lodash-es'
import {computed, ref, toRef, useTemplateRef, watch} from 'vue'

import {Menu, type MenuItem} from '../Menu'
import {Popover} from '../Popover'
import {useMultiSelectStore} from '../stores/multiSelect'
import {useThemeStore} from '../stores/theme'
import {SvgIcon} from '../SvgIcon'
import {Tooltip} from '../Tooltip'
import {TweakOverlay} from '../TweakOverlay'
import type {InputEmits} from '../types'
import {useLastActive} from '../use/use'
import {useCopyPaste} from '../use/useCopyPaste'
import {useCursorStyle} from '../use/useCursorStyle'
import {useDrag} from '../use/useDrag'
import {useElementCenter} from '../use/useElementCenter'
import {unsignedMod} from '../util'
import * as V from '../validator'
import type {InputRotaryProps} from './types'
import {angleMenu} from './menu'
import {clampPosWithinRect} from './utils'

const props = withDefaults(defineProps<InputRotaryProps>(), {
	snap: 45,
	angleOffset: -90,
})

const theme = useThemeStore()

const model = defineModel<number>({required: true})

const emit = defineEmits<InputEmits>()

// Right-click menu, opened at the cursor: bringing the angle within one turn, then what the host offers.
const menuPosition = ref<[number, number]>([0, 0])
const menuOpen = ref(false)
const menuItems = computed<MenuItem[]>(() =>
	angleMenu(
		model.value,
		value => {
			model.value = value
			emit('confirm')
		},
		props.menuItems
	)
)
function onContextMenu(e: MouseEvent) {
	if (props.disabled || menuItems.value.length === 0) return
	e.preventDefault()
	menuPosition.value = [e.clientX, e.clientY]
	menuOpen.value = true
}

function signedAngleBetween(target: number, source: number) {
	const ret = target - source
	return unsignedMod(ret + 180, 360) - 180
}

const display = computed(() => {
	const revs = Math.trunc(model.value / 360)
	const rot = model.value - revs * 360

	return (revs !== 0 ? revs + 'x ' : '') + rot.toFixed(1) + '°'
})

const initialValueOnTweak = ref(model.value)

const snapMeterRadii: vec2 = [theme.inputHeight * 4, 160]

const $root = useTemplateRef('$root')
const center = useElementCenter($root)

const {
	dragging: tweaking,
	initial,
	origin,
	xy,
} = useDrag($root, {
	disabled: toRef(() => props.disabled ?? false),
	dragDelaySeconds: 0,
	onDragStart({xy}) {
		initialValueOnTweak.value = local.value = model.value

		if (tweakMode.value === 'absolute') {
			const p = vec2.sub(xy, center.value)
			const angle = vec2.angle(p) - props.angleOffset
			const diff = signedAngleBetween(angle, local.value)

			local.value += diff
		}

		multi.begin()
	},
	onDrag({xy, previous}) {
		const p = vec2.sub(xy, center.value)
		const pp = vec2.sub(previous, center.value)

		const delta = vec2.angle(pp, p)
		local.value += delta
	},
	onDragEnd() {
		emit('confirm')
		multi.commit()
	},
})

const {shift, q, a: absoluteModeKey, r: relativeModeKey} = useMagicKeys()
const doSnapKey = computed(() => shift!.value || q!.value)

const doSnap = computed(() => {
	const radius = vec2.dist(center.value, xy.value)
	return (
		doSnapKey.value ||
		(snapMeterRadii[0] <= radius && radius <= snapMeterRadii[1])
	)
})

const tweakModeByPointer = ref<'absolute' | 'relative'>('relative')

const tweakModeByKey = useLastActive({
	absolute: absoluteModeKey!,
	relative: relativeModeKey!,
})

const tweakMode = computed(
	() => tweakModeByKey.value ?? tweakModeByPointer.value
)

// Local value before snap
const local = ref(model.value)

const validate = computed<V.Validator<number>>(() => {
	return doSnap.value ? V.quantize(props.snap) : V.identity
})

const validateResult = computed(() => validate.value(local.value))

watch(
	() =>
		[
			validateResult.value,
			tweaking.value,
			tweakMode.value,
			doSnap.value,
			props.snap,
		] as const,
	([result]) => {
		if (result.value === undefined) return

		if (tweaking.value) {
			model.value = result.value
		}

		if (tweaking.value) {
			if (tweakMode.value === 'absolute') {
				multi.apply(() => result.value)
			} else {
				const delta = result.value - initialValueOnTweak.value

				multi.apply(x => {
					const newX = x + delta
					return doSnap.value ? scalar.quantize(newX, props.snap) : newX
				})
			}
		}
	},
	{flush: 'sync'}
)

useCursorStyle(() => (tweaking.value ? 'none' : null))

const rotaryStyles = computed(() => {
	const rotation = model.value + props.angleOffset
	return {
		transform: `rotate(${rotation}deg)`,
	}
})

const windowSize = useWindowSize()

const overlayBounds = computed<Rect>(() => {
	const margin = 40
	const left = margin,
		top = margin,
		right = windowSize.width.value - margin,
		bottom = windowSize.height.value - margin

	return [
		[left, top],
		[right, bottom],
	]
})

const overlayLabelPos = computed(() => {
	return clampPosWithinRect(initial.value, xy.value, overlayBounds.value)
})

const overlayArrowStyles = computed(() => {
	const p = vec2.sub(xy.value, origin.value)
	const angle = vec2.angle(p) + 90

	return {
		transform: `rotate(${angle}deg)`,
	}
})

function radialLine(angle: number, innerRadius: number, outerRadius: number) {
	const a = angle + props.angleOffset
	return Path.line(
		vec2.dir(a, innerRadius, center.value),
		vec2.dir(a, outerRadius, center.value)
	)
}

const metersPath = computed(() =>
	Path.toSVGString(
		Path.merge(
			range(0, 360, props.snap).map(a => radialLine(a, ...snapMeterRadii))
		)
	)
)

const activeMeterPath = computed(() => {
	return Path.toSVGString(
		doSnap.value && model.value % props.snap === 0
			? radialLine(model.value, ...snapMeterRadii)
			: Path.empty
	)
})

const overlayPath = computed(() => {
	const c = center.value

	if (tweakMode.value === 'absolute') {
		const dist = vec2.distance(center.value, xy.value)
		const angle = model.value

		const innerRadius = theme.inputHeight
		const outerRadius = dist

		return Path.toSVGString(radialLine(angle, innerRadius, outerRadius))
	} else {
		const baseRadius = theme.inputHeight * 4
		const radiusStep = theme.inputHeight * 0.25

		const start = initialValueOnTweak.value + props.angleOffset
		const end = model.value + props.angleOffset

		const turns =
			Math.floor(Math.abs(end - start) / 360) * Math.sign(end - start)

		// Create revolutions
		const revolutions = range(0, turns).map(i =>
			Path.circle(c, baseRadius + i * radiusStep)
		)

		// Create arc
		const arcRadius = baseRadius + turns * radiusStep

		let offsetInTurn = unsignedMod(signedAngleBetween(end, start), 360)
		if (end < start) {
			offsetInTurn -= 360
		}

		const startInTurn = unsignedMod(start, 360)
		const endInTurn = startInTurn + offsetInTurn

		const arc = Path.arc(c, arcRadius, startInTurn, endInTurn)

		return Path.toSVGString(Path.merge([...revolutions, arc]))
	}
})

//------------------------------------------------------------------------------
// Multi Select

const multi = useMultiSelectStore().register({
	type: 'number',
	el: $root,
	focusing: useFocus($root).focused,
	// An angle in degrees, without end.
	range: computed(() => ({
		min: Number.MIN_SAFE_INTEGER,
		max: Number.MAX_SAFE_INTEGER,
		clampMin: false,
		clampMax: false,
		precision: 2,
		angle: true,
	})),
	getValue: () => local.value,
	setValue(value) {
		local.value = value
		if (validateResult.value.value) {
			model.value = validateResult.value.value
		}
	},
	confirm() {
		emit('confirm')
	},
})

//------------------------------------------------------------------------------
// Copy and paste

useCopyPaste({
	target: $root,
	onCopy() {
		navigator.clipboard.writeText(model.value.toString())
	},
	onPaste: async () => {
		const text = await navigator.clipboard.readText()
		if (!text) return

		const value = parseFloat(text)

		if (isNaN(value)) return

		model.value = value

		multi.apply(() => value)
		multi.commit()
	},
})
</script>

<template>
	<button
		ref="$root"
		class="TqInputRotary"
		:class="{tweaking, subfocus: multi.subfocus}"
		:tweak-mode="tweakMode"
		:disabled="disabled"
		@focus="emit('focus')"
		@blur="emit('blur')"
		@contextmenu="onContextMenu"
	>
		<SvgIcon mode="block" class="rotary">
			<circle class="circle" cx="16" cy="16" r="16" />
			<g
				transform-origin="16 16"
				:style="rotaryStyles"
				@pointerenter="tweakModeByPointer = 'absolute'"
				@pointerleave="!tweaking && (tweakModeByPointer = 'relative')"
			>
				<path
					class="absolute-mode-area"
					d="M 16 16 L 16 32 A 16 16 0 0 0 16 0 Z"
				/>
				<path class="tip" d="M20 16 L30 16" />
			</g>
			<circle cx="16" cy="16" r="7" fill="transparent" stroke="none" />
		</SvgIcon>
	</button>
	<Popover
		v-if="menuOpen"
		:reference="$root"
		:placement="menuPosition"
		:open="true"
		teleport=".TqViewport"
		@update:open="menuOpen = $event"
	>
		<Menu :items="menuItems" @close="menuOpen = false" />
	</Popover>
	<TweakOverlay v-if="tweaking">
		<div class="overlay">
			<svg>
				<defs>
					<marker
						id="arrow"
						markerWidth="6"
						markerHeight="6"
						refX="3"
						refY="3"
						orient="auto"
						fill="var(--tq-color-accent)"
					>
						<path d="M 0 0 L 6 3 L 0 6 Z" />
					</marker>
				</defs>
				<path class="thin gray" :class="{snap: doSnap}" :d="metersPath" />
				<path
					class="bold"
					:d="overlayPath"
					:marker-end="tweakMode === 'relative' ? 'url(#arrow)' : ''"
				/>
				<path class="bold" :d="activeMeterPath" />
			</svg>
			<Tooltip
				ref="overlayLabel"
				class="overlay-label"
				:style="{
					top: overlayLabelPos[1] + 'px',
					left: overlayLabelPos[0] + 'px',
				}"
			>
				{{ display }}
				<span class="arrows" :style="overlayArrowStyles" />
			</Tooltip>
		</div>
	</TweakOverlay>
</template>

<style lang="stylus" scoped>
@import '../common.styl'

.TqInputRotary
	position relative
	display block
	width var(--tq-input-height)
	height var(--tq-input-height)
	z-index 1

	&:not(:disabled):hover, &.tweaking
		z-index 2

		.rotary
			transform scale(1.8)

	// A ring with its tip, and nothing in it, as the other inputs are outlined.
	&:disabled
		cursor not-allowed

		.circle
			fill transparent
			stroke var(--tq-color-border)
			stroke-width 2
			// The line is half outside of the circle, where it would be cut.
			transform-origin 16px 16px
			transform scale(.94)

		.tip
			stroke var(--tq-color-text-subtle)

	&:focus,
	&.subfocus
		&:before
			content ''
			position absolute
			inset -3px
			border-radius 50%
			border 1px solid var(--tq-color-accent-hover)


.rotary
	width var(--tq-input-height)
	height var(--tq-input-height)
	hover-transition(transform)

.circle
	fill var(--tq-color-accent)
	stroke none

	.TqInputRotary:not(:disabled) &:hover,
	.TqInputRotary:focus-visible &,
	.TqInputRotary:not(:disabled):hover[tweak-mode=relative] &
		fill var(--tq-color-accent-hover)

	.TqInputRotary:not(:disabled):hover[tweak-mode=absolute] &
		fill var(--tq-color-accent-soft)

.absolute-mode-area
	fill transparent
	stroke none

.tip
	transform-origin 16px 16px
	stroke var(--tq-color-input)
	stroke-width 3
	stroke-linecap round

	[tweak-mode=absolute]:not(:disabled):hover &
		stroke var(--tq-color-accent-hover)

.overlay
	input-overlay()

	.snap
		stroke-width 2
		stroke var(--tq-color-accent-soft-hover) !important

.overlay-label
	z-index 1001
	position fixed
	transform translate(-50%, -50%)

	.arrows
		position absolute
		inset 0
		color var(--tq-color-accent)

		&:before, &:after
			position absolute
			top 50%
			display block
			width 1em
			font-size 14px
			text-align center
			font-weight normal
			transform translateY(-50%)

		&:before
			right 100%
			content '<'

		&:after
			left 100%
			content '>'
</style>
