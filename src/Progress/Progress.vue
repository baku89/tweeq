<script setup lang="ts">
/**
 * How far something has got: a bar, and under it a caption on the left (the
 * default slot: what is counted) and one on the right (`right`: the time it
 * took and has left). The captions are set in tabular figures, so they do not
 * shift as the numbers change. Without `value` the bar only shows that
 * something is going on.
 */
import {computed} from 'vue'

const props = defineProps<{
	/** 0 to 1. Omit while how far is not known. */
	value?: number
}>()

const known = computed(() => props.value !== undefined && Number.isFinite(props.value))
const fraction = computed(() => Math.min(1, Math.max(0, known.value ? props.value! : 0)))
</script>

<template>
	<div
		class="TqProgress"
		role="progressbar"
		aria-valuemin="0"
		aria-valuemax="1"
		:aria-valuenow="known ? fraction : undefined"
	>
		<div class="bar" :class="{unknown: !known}">
			<div class="fill" :style="known ? {width: `${fraction * 100}%`} : undefined" />
		</div>
		<div v-if="$slots.default || $slots.right" class="captions">
			<span class="left"><slot /></span>
			<span class="right"><slot name="right" /></span>
		</div>
	</div>
</template>

<style lang="stylus" scoped>
@import '../common.styl'

.TqProgress
	display flex
	flex-direction column
	gap var(--tq-gap-related)
	min-width 0

.bar
	height 4px
	border-radius 2px
	background var(--tq-color-input)
	overflow hidden

.fill
	height 100%
	border-radius 2px
	background var(--tq-color-accent)
	transition width 0.3s linear

.unknown .fill
	width 30%
	animation tq-progress-unknown 1.2s ease-in-out infinite alternate

.captions
	font-numeric()
	display flex
	justify-content space-between
	align-items baseline
	gap var(--tq-gap-control)
	white-space nowrap

.left
	min-width 0
	overflow hidden
	text-overflow ellipsis

.right
	flex none
	text-align right

@keyframes tq-progress-unknown
	from
		margin-left 0
	to
		margin-left 70%
</style>
