<script lang="ts" setup>
/**
 * A status icon for the title bar that opens a popover: a device or service's
 * state at a glance, and its controls on click. The popover has a heading
 * (title + state), an optional error row, and whatever the default slot holds.
 */
import {ref, watch} from 'vue'

import {IconIndicator} from '../IconIndicator'
import {Popover} from '../Popover'
import {vTooltip} from '../Tooltip'
import type {TitleBarStatusProps} from './types'

withDefaults(defineProps<TitleBarStatusProps>(), {
	width: '17rem',
})

const open = defineModel<boolean>('open', {default: false})

const trigger = ref<HTMLButtonElement>()

// A press on the trigger while open first light-dismisses the popover on
// pointerdown, then its click would open it again. Ignore that click.
let lastDismissAt = 0

function onTriggerClick() {
	if (performance.now() - lastDismissAt < 200) return
	open.value = !open.value
}

function onUpdateOpen(value: boolean) {
	if (!value) lastDismissAt = performance.now()
	open.value = value
}

// Focus the trigger so that a title bar's drag region doesn't swallow the
// clicks that follow.
watch(open, isOpen => {
	if (isOpen) trigger.value?.focus()
})

defineExpose({trigger})
</script>

<template>
	<button
		ref="trigger"
		v-tooltip="tooltip"
		class="TqTitleBarStatus"
		:class="tone"
		@click="onTriggerClick"
	>
		<IconIndicator :icon="icon" :active="active" glow />
	</button>
	<Popover
		:reference="trigger ?? null"
		:open="open"
		placement="bottom-end"
		arrow
		exit-transition
		@update:open="onUpdateOpen"
	>
		<div class="TqTitleBarStatus-menu" :style="{width}">
			<div class="head">
				<span class="title">{{ title }}</span>
				<span v-if="state" class="state" :class="tone">{{ state }}</span>
			</div>
			<div v-if="error" class="error-text">{{ error }}</div>
			<slot />
		</div>
	</Popover>
</template>

<style lang="stylus" scoped>
.TqTitleBarStatus
	display flex
	align-items center
	cursor pointer

	&.error :deep(.TqIconIndicator)
		color var(--tq-color-error)

	&.warning :deep(.TqIconIndicator)
		color var(--tq-color-warning)

.TqTitleBarStatus-menu
	display flex
	flex-direction column
	gap 0.5em

.head
	display flex
	flex-wrap wrap
	justify-content space-between
	align-items baseline
	gap 0.25em 0.5em

.title
	font-weight bold

.state
	font-size 0.85em
	color var(--tq-color-text-mute)

	&.error
		color var(--tq-color-error)

	&.warning
		color var(--tq-color-warning)

	&.busy
		color var(--tq-color-accent)

// Not `.error`: the trigger carries its tone as a class of that name, and would
// take this width too.
.error-text
	// Takes the menu's width rather than setting it, and wraps inside it.
	width 0
	min-width 100%
	font-size 0.85em
	color var(--tq-color-error)
	overflow-wrap anywhere
</style>
