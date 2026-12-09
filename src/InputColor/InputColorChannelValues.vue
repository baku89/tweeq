<script setup lang="ts">
import {computed} from 'vue'

import {InputDropdown} from '../InputDropdown'
import {InputGroup} from '../InputGroup'
import {InputNumber} from '../InputNumber'
import {InputString} from '../InputString'
import {useAppConfigStore} from '../stores/appConfig'
import * as V from '../validator'
import {type ColorChannel, type ColorSpace, type HSVA} from './types'
import {hsv2rgb, setHSVAChannel} from './utils'

interface Props {
	colorCode: string
	hsva: HSVA
	alpha?: boolean
}

const props = withDefaults(defineProps<Props>(), {alpha: true})

const emit = defineEmits<{
	'update:colorCode': [string]
	'update:hsva': [HSVA]
}>()

// What the channels were last shown as, by anyone: it is how one works, not a thing of one color.
const colorSpace = useAppConfigStore().ref<ColorSpace>(
	'inputColor.colorSpace',
	'hsv'
)

const rgb = computed(() => hsv2rgb(props.hsva))

function onUpdateChannel(channel: ColorChannel, value: number) {
	const newColor = setHSVAChannel(props.hsva, channel, value)

	emit('update:hsva', newColor)
}
</script>

<template>
	<InputGroup class="InputColorChannelValues">
		<InputDropdown
			v-model="colorSpace"
			class="color-space"
			theme="minimal"
			:options="['rgb', 'hsv', 'hex']"
			:labelizer="s => s.toUpperCase()"
		/>
		<InputGroup v-if="colorSpace === 'rgb'" class="channel">
			<InputNumber
				:modelValue="rgb.r * 255"
				:min="0"
				:max="255"
				:precision="0"
				:bar="false"
				inline-position="start"
				@update:modelValue="onUpdateChannel('r', $event / 255)"
			/>
			<InputNumber
				:modelValue="rgb.g * 255"
				:min="0"
				:max="255"
				:precision="0"
				:bar="false"
				inline-position="middle"
				@update:modelValue="onUpdateChannel('g', $event / 255)"
			/>
			<InputNumber
				:modelValue="rgb.b * 255"
				:min="0"
				:max="255"
				:precision="0"
				:bar="false"
				:inline-position="props.alpha ? 'middle' : 'end'"
				@update:modelValue="onUpdateChannel('b', $event / 255)"
			/>
			<InputNumber
				v-if="props.alpha"
				:modelValue="hsva.a * 100"
				:min="0"
				:max="100"
				:precision="0"
				:bar="false"
				suffix="%"
				inline-position="end"
				@update:modelValue="onUpdateChannel('a', $event / 100)"
			/>
		</InputGroup>
		<InputGroup v-else-if="colorSpace === 'hsv'" class="channel">
			<InputNumber
				:modelValue="hsva.h * 360"
				:min="0"
				:max="360"
				:precision="0"
				:bar="false"
				angle
				suffix="°"
				inline-position="start"
				@update:modelValue="onUpdateChannel('h', $event / 360)"
			/>
			<InputNumber
				:modelValue="hsva.s * 100"
				:min="0"
				:max="100"
				:precision="0"
				:bar="false"
				suffix="%"
				inline-position="middle"
				@update:modelValue="onUpdateChannel('s', $event / 100)"
			/>
			<InputNumber
				:modelValue="hsva.v * 100"
				:min="0"
				:max="100"
				:precision="0"
				:bar="false"
				suffix="%"
				:inline-position="props.alpha ? 'middle' : 'end'"
				@update:modelValue="onUpdateChannel('v', $event / 100)"
			/>
			<InputNumber
				v-if="props.alpha"
				:modelValue="hsva.a * 100"
				:min="0"
				:max="100"
				:precision="0"
				:bar="false"
				suffix="%"
				inline-position="end"
				@update:modelValue="onUpdateChannel('a', $event / 100)"
			/>
		</InputGroup>
		<InputString
			v-else-if="colorSpace === 'hex'"
			font="monospace"
			class="channel"
			:modelValue="colorCode"
			:validator="V.colorCode"
			@update:modelValue="emit('update:colorCode', $event)"
		/>
	</InputGroup>
</template>

<style lang="stylus" scoped>

// Double class to outweigh InputDropdown's own `.TqInputDropdown { flex-grow: 1 }`
// (same element, equal specificity otherwise). Without flex-grow:0 the dropdown
// keeps filling the group and width is ignored.
// No wider than its three letters and its chevron, for the four numbers beside it to fit.
.color-space.color-space
	flex 0 0 3.75rem

// As much as is left, shared out among its numbers, none of which holds out for more.
.channel
	flex 1 1 0
	min-width 0

	> *
		flex 1 1 0
		min-width 0
</style>
