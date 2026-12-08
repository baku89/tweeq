<script lang="ts" setup>
import {nextTick, onBeforeUnmount, ref, watch} from 'vue'

import {Icon} from '../Icon'
import {InputButton} from '../InputButton'
import {Markdown} from '../Markdown'
import {useActionsStore} from '../stores/actions'
import {type Toast, TOAST_DURATION, useToastStore} from './toast'

const store = useToastStore()

// A form that is asking for something is at the top too, where these are: while it is there and
// they would be over it, they are under it instead, so that neither is in the way of the other.
const actions = useActionsStore()
const below = ref<string | undefined>(undefined)
const GAP_UNDER_FORM = 8

function clearOfForm() {
	const element = document.querySelector<HTMLElement>('.TqActionForm')
	const form = element?.getBoundingClientRect()
	const own = document.querySelector('.TqToastRoot')?.getBoundingClientRect()
	// Only where they share the width of the screen it is on, and it has not been moved down out of the way.
	const across = form && own ? form.left < own.right && own.left < form.right : false
	// Where it is laid out, and not where it is on the way to that as it comes in.
	const bottom = element ? element.offsetTop + element.offsetHeight : 0
	below.value = element && across && element.offsetTop < 200 ? `${Math.round(bottom + GAP_UNDER_FORM)}px` : undefined
}
watch(
	[() => actions.form, () => store.toasts],
	() => void nextTick(clearOfForm),
	{immediate: true, flush: 'post'}
)

// Each goes by itself after a while, unless the pointer is over it, when it waits.
const timers = new Map<number, ReturnType<typeof setTimeout>>()

function wait(toast: Toast) {
	clearTimeout(timers.get(toast.id))
	const duration = toast.duration ?? TOAST_DURATION
	if (duration <= 0) return
	timers.set(
		toast.id,
		setTimeout(() => store.dismiss(toast.id), duration)
	)
}

function hold(toast: Toast) {
	clearTimeout(timers.get(toast.id))
	timers.delete(toast.id)
}

watch(
	() => store.toasts,
	(toasts, was = []) => {
		for (const toast of toasts) if (!was.includes(toast)) wait(toast)
		for (const toast of was) if (!toasts.includes(toast)) hold(toast)
	},
	{immediate: true}
)

onBeforeUnmount(() => timers.forEach(clearTimeout))

function perform(toast: Toast, action: () => void) {
	store.dismiss(toast.id)
	action()
}
</script>

<template>
	<TransitionGroup tag="div" name="toast" class="TqToastRoot" :style="below === undefined ? undefined : {top: below}">
		<div
			v-for="toast in store.toasts"
			:key="toast.id"
			class="toast"
			:class="toast.tone ?? 'info'"
			role="status"
			@pointerenter="hold(toast)"
			@pointerleave="wait(toast)"
		>
			<Icon v-if="toast.icon" class="icon" :icon="toast.icon" />
			<Markdown v-if="toast.markdown" class="message markdown" :source="toast.message" breaks />
			<span v-else class="message">{{ toast.message }}</span>
			<InputButton
				v-for="action in toast.actions ?? []"
				:key="action.label"
				class="action"
				:label="action.label"
				:tooltip="action.tooltip"
				subtle
				@click="perform(toast, action.perform)"
			/>
			<InputButton
				class="close"
				icon="mdi:close"
				aria-label="Dismiss"
				ghost
				@click="store.dismiss(toast.id)"
			/>
		</div>
	</TransitionGroup>
</template>

<style lang="stylus" scoped>
@import '../common.styl'

// Outside the viewport, as a modal is, so it has the same fonts and resets of its own.
reset-viewport('.TqToastRoot')

.TqToastRoot
	position fixed
	top calc(env(titlebar-area-height, 38px) + 12px)
	// To under a form that comes up, and back, without jumping.
	transition top var(--tq-hover-transition-duration) ease
	left 50%
	transform translateX(-50%)
	z-index 2000
	display flex
	flex-direction column
	align-items center
	gap var(--tq-gap-related, 4px)
	max-width calc(100vw - 32px)
	pointer-events none

.toast
	popup-style()
	pointer-events auto
	display flex
	// From the top: its icon, what it has to do and what dismisses it are in line with the first
	// line of what it says, however many lines that goes on for.
	align-items flex-start
	gap var(--tq-gap-related, 4px)
	max-width 100%
	padding var(--tq-popup-padding)
	padding-left calc(var(--tq-popup-padding) * 2)

.icon
	flex none
	// As tall as a button beside it, to be in the middle of the first line as that is.
	height var(--tq-input-height)

.warning .icon
	color var(--tq-color-warning)

.error .icon
	color var(--tq-color-error)

// What is written as Markdown is one or a few short lines: no room is left around them.
.markdown
	:deep(p)
		margin 0

	:deep(p + p)
		margin-top .4em

	:deep(code)
		font-family var(--tq-font-code)

	:deep(a)
		color var(--tq-color-accent)

.message
	min-width 0
	padding-right .5em
	// Its first line in the middle of a button's height, as one line alone would be.
	padding-block calc((var(--tq-input-height) - 1lh) / 2)

// A message of several lines keeps them, as Markdown does with `breaks`.
span.message
	white-space pre-line
	overflow-wrap anywhere

.action, .close
	flex none

.toast-enter-active, .toast-leave-active
	transition opacity var(--tq-hover-transition-duration) ease, transform var(--tq-hover-transition-duration) ease

.toast-enter-from, .toast-leave-to
	opacity 0
	transform translateY(-4px)
</style>
