<script lang="ts" setup>
/**
 * A scrolling log: monospace lines that can be selected and copied, kept at
 * the bottom as lines arrive unless scrolled up to read.
 */
import {computed, nextTick, ref, watch} from 'vue'

import {InputButton} from '../InputButton'
import type {LogLine, LogViewProps} from './types'

const props = withDefaults(defineProps<LogViewProps>(), {
	maxHeight: '12em',
})

const shown = computed(() =>
	props.tail !== undefined ? props.lines.slice(-props.tail) : props.lines
)

const $el = ref<HTMLElement>()

// Follow the end only if it was there already, so as not to pull the view away
// from what is being read.
watch(
	() => props.lines.length && props.lines[props.lines.length - 1],
	async () => {
		const el = $el.value
		const atEnd = !el || el.scrollHeight - el.scrollTop - el.clientHeight < 4
		await nextTick()
		if (atEnd && $el.value) $el.value.scrollTop = $el.value.scrollHeight
	},
	{flush: 'pre', immediate: true}
)

function format(line: LogLine) {
	return (line.prefix ?? '') + line.text
}

async function copy() {
	try {
		await navigator.clipboard.writeText(props.lines.map(format).join('\n'))
	} catch (e) {
		// eslint-disable-next-line no-console
		console.error('[LogView] Could not copy the log', e)
	}
}
</script>

<template>
	<div class="TqLogView">
		<div ref="$el" class="lines" :style="{maxHeight}">
			<div v-for="(line, i) in shown" :key="i" class="line" :class="line.tone">
				{{ format(line) }}
			</div>
		</div>
		<InputButton
			v-if="copyable"
			class="copy"
			ghost
			narrow
			icon="mdi:content-copy"
			tooltip="Copy log"
			:disabled="lines.length === 0"
			@click="copy"
		/>
	</div>
</template>

<style lang="stylus" scoped>
@import '../common.styl'

.TqLogView
	position relative
	background var(--tq-color-input)
	border-radius var(--tq-radius-input)

.lines
	overflow auto
	padding 0.4em 0.6em
	font-family var(--tq-font-code, monospace)
	font-size 0.75em
	line-height 1.4
	color var(--tq-color-text-mute)
	user-select text
	cursor text

.line
	white-space pre-wrap
	word-break break-all

	&.strong
		color var(--tq-color-text)

	&.accent
		color var(--tq-color-accent)

	&.error
		color var(--tq-color-error)

.copy
	position absolute
	top 0
	right 0
	opacity 0
	hover-transition(opacity)

.TqLogView:hover .copy
	opacity 1
</style>
