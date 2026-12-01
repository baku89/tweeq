<script setup lang="ts">
import {computedInject} from '@vueuse/core'

import {vTooltip} from '../Tooltip'
import type {ColorPreset} from './types'
import {InputColorPresetsKey} from './useInputColor'

interface Props {
	presets?: ColorPreset[]
}

const props = withDefaults(defineProps<Props>(), {
	presets: () => [],
})

const emit = defineEmits<{
	'update:modelValue': [string]
}>()

// Its own come first, as they are of where it is, before those of the whole app.
const presetsMerged = computedInject(InputColorPresetsKey, injectedPresets => {
	return [...props.presets, ...(injectedPresets ?? [])].map(preset =>
		typeof preset === 'string' ? {color: preset} : preset
	)
})

function pick(preset: Exclude<ColorPreset, string>) {
	if (preset.pick) preset.pick()
	else emit('update:modelValue', preset.color)
}
</script>

<template>
	<div class="TqInputColorPresets">
		<button
			v-for="(preset, i) in presetsMerged"
			:key="i"
			v-tooltip="preset.label"
			:class="{named: preset.label !== undefined}"
			:style="{background: preset.color}"
			@click="pick(preset)"
		/>
	</div>
</template>

<style lang="stylus" scoped>
@import './common.styl'

.TqInputColorPresets
	display flex
	flex-wrap wrap
	align-items start
	gap var(--tq-gap-related)

// As large as an input, and smaller for as many as there are to fit.
button
	flex 0 1 var(--tq-input-height)
	min-width 0
	aspect-ratio 1
	border-radius var(--tq-radius-input)

	// One that is called something is round, as what refers to it is marked.
	&.named
		border-radius 50%
</style>
./useInputColor
