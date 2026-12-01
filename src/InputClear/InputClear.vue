<script setup lang="ts">
import {Icon} from '../Icon'
import {type TooltipValue, vTooltip} from '../Tooltip'

// The × beside a value that may be left out, which takes it away: a color that
// can be none, a handle that need not be said. It is beside every such value and
// seldom what is reached for, so it is small and quiet, and the same wherever it is.
withDefaults(
	defineProps<{
		/** What pressing it does, said to whoever rests on it. */
		tooltip?: TooltipValue
		disabled?: boolean
	}>(),
	{tooltip: 'Clear'}
)

defineEmits<{click: [event: MouseEvent]}>()
</script>

<template>
	<button
		v-tooltip="tooltip"
		class="TqInputClear"
		type="button"
		:aria-label="typeof tooltip === 'string' ? tooltip : (tooltip?.title ?? 'Clear')"
		:disabled="disabled"
		@click.stop="$emit('click', $event)"
		@dblclick.stop
	>
		<Icon icon="mdi:close" />
	</button>
</template>

<style lang="stylus" scoped>
@import '../common.styl'

.TqInputClear
	display grid
	flex none
	place-items center
	width calc(var(--tq-input-height) * 0.6)
	height var(--tq-input-height)
	padding 0
	border none
	background none
	color var(--tq-color-text-subtle)
	font-size calc(var(--tq-icon-size) * 0.65)
	cursor pointer
	hover-transition(color)

	:deep(svg),
	:deep(.TqIcon)
		width 1em
		height 1em

	&:hover
		color var(--tq-color-text)

	&:disabled
		pointer-events none
		opacity .4
</style>
