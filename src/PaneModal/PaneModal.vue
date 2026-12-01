<script setup lang="ts">
import {useEventListener, useResizeObserver} from '@vueuse/core'
import {nextTick, ref, useTemplateRef, watch, watchEffect} from 'vue'

defineSlots<{
	default: void
}>()

const props = withDefaults(
	defineProps<{
		open: boolean
	}>(),
	{
		open: false,
	}
)

const $root = useTemplateRef('$root')

watchEffect(() => {
	$root.value?.togglePopover(props.open)
})

// It opens in the middle, and from then on its top stays where it was: what is in
// it getting taller or shorter, as a form does when a choice shows other fields,
// grows it downward, and nothing in it moves under the pointer. Its top only goes
// up as far as it has to for its bottom to keep the gutter from the viewport's.
const top = ref<number | null>(null)

/** How far the modal keeps from the edges of the viewport, in pixels. */
function gutter(el: HTMLElement): number {
	return parseFloat(getComputedStyle(el).getPropertyValue('--tq-pane-margin')) || 0
}

function settle() {
	const el = $root.value
	if (!el || !props.open) return
	const height = el.offsetHeight
	const margin = gutter(el)
	// Where it would be in the middle, the first time, and where it has been since.
	const pinned = top.value ?? (window.innerHeight - height) / 2
	const fits = Math.max(margin, window.innerHeight - margin - height)
	top.value = Math.max(margin, Math.min(pinned, fits))
}

watch(
	() => props.open,
	async open => {
		top.value = null
		if (!open) return
		await nextTick()
		settle()
	}
)

useResizeObserver($root, settle)

// A window of another size is another middle to open in.
useEventListener('resize', () => {
	top.value = null
	settle()
})

// The modal is `popover="manual"`, so it never light-dismisses: closing is up to
// the slotted Save/Cancel buttons. A pointerdown outside bounces the modal to
// signal that it's modal rather than silently doing nothing.
const emphasize = ref(false)

useEventListener('pointerdown', e => {
	if (!props.open) return
	const root = $root.value
	if (!root || e.composedPath().includes(root)) return

	// Restart the animation even on rapid repeated clicks.
	emphasize.value = false
	requestAnimationFrame(() => (emphasize.value = true))
})
</script>

<template>
	<div
		ref="$root"
		class="TqPaneModal"
		:class="{emphasize}"
		:style="top === null ? undefined : {marginTop: `${top}px`, marginBottom: 'auto'}"
		popover="manual"
		@animationend="emphasize = false"
	>
		<slot />
	</div>
</template>

<!--
	The popover is promoted to the top layer and rendered outside .TqViewport,
	so it misses Tweeq's viewport reset (font-family, etc.) and falls back to
	the UA serif font. Apply the reset here, unscoped so it also reaches slotted
	content — same approach as MultiSelectPopup.
-->
<style lang="stylus">
@import '../common.styl'

reset-viewport('.TqPaneModal')
</style>

<style scoped lang="stylus">
@import '../common.styl'

.TqPaneModal
	popup-style()
	inset 0
	margin auto
	padding var(--tq-pane-padding)
	// Never let tall content spill past the viewport without a way to reach it.
	// Cap to the viewport minus a gutter (so a full-height modal still keeps a
	// margin from the screen edges — margin:auto splits the slack evenly) and
	// let the slotted content own its own scrolling.
	max-height calc(100dvh - 2 * var(--tq-pane-margin))
	max-width calc(100dvw - 2 * var(--tq-pane-margin))
	overflow hidden
	flex-direction column
	transition opacity var(--tq-hover-transition-duration), transform var(--tq-hover-transition-duration), overlay var(--tq-hover-transition-duration) allow-discrete, display var(--tq-hover-transition-duration) allow-discrete
	opacity 0
	transform translateY(calc(var(--tq-rem) / -2))

	&[popover]::backdrop
		backdrop-filter blur(0px)
		transition backdrop-filter var(--tq-hover-transition-duration)

	// Only while open: an author `display` beats the UA's
	// `[popover]:not(:popover-open) {display: none}`, which would leave the closed
	// modal laid out, invisible, and swallowing clicks on whatever is beneath it.
	&:popover-open
		display flex
		opacity 1
		transform translateY(0)

		&::backdrop
			backdrop-filter blur(4px)

		@starting-style
			&
				transform translateY(calc(var(--tq-rem) / -2))
				opacity 0

			&::backdrop
				backdrop-filter blur(0px)

	// Bounce when the user clicks outside, signalling the modal won't dismiss.
	&.emphasize
		animation modal-emphasize 0.2s ease

@keyframes modal-emphasize
	0%
		transform scale(1)
	35%
		transform scale(1.03)
	100%
		transform scale(1)
</style>
