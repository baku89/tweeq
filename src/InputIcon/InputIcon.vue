<script lang="ts" setup>
import {Icon as Iconify} from '@iconify/vue'
import {computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch} from 'vue'

import {InputTextBase} from '../InputTextBase'
import {Popover} from '../Popover'
import {type InputEmits} from '../types'
import {searchIcons} from './iconSearch'
import {type InputIconProps} from './types'

/**
 * The name of an icon, as `set:name`, found by searching every set Iconify has: the search opens
 * as soon as the field is pressed, on what is already written in it.
 */
const model = defineModel<string>({required: true})

const props = withDefaults(defineProps<InputIconProps>(), {
	placeholder: 'Search icons',
	limit: 96,
})

const emit = defineEmits<InputEmits>()

/** How many icons there are to a row, which is how far up and down go. */
const COLUMNS = 8
/** How long to wait after a key before asking, so that a word is asked for once. */
const WAIT = 200

const $root = useTemplateRef('$root')
const $input = useTemplateRef<{select(): void; blur(): void}>('$input')
const $grid = useTemplateRef<HTMLElement>('$grid')

const text = ref(model.value)
const open = ref(false)
const results = ref<readonly string[]>([])
const active = ref(0)
/** The arrows go among the icons once one of them has gone up or down, and along the text before. */
const among = ref(false)
const state = ref<'idle' | 'searching' | 'failed'>('idle')

watch(model, value => {
	if (!open.value) text.value = value
})

let asking: AbortController | null = null
let waiting: ReturnType<typeof setTimeout> | undefined

async function search(written: string): Promise<void> {
	asking?.abort()
	const mine = (asking = new AbortController())
	state.value = 'searching'
	try {
		const icons = await searchIcons(written, {limit: props.limit, signal: mine.signal})
		if (mine.signal.aborted) return
		results.value = icons
		// What is already chosen is where it starts from, if it is among them.
		active.value = Math.max(0, icons.indexOf(model.value))
		state.value = 'idle'
	} catch {
		if (mine.signal.aborted) return
		results.value = []
		state.value = 'failed'
	}
}

watch(text, written => {
	if (!open.value) return
	among.value = false
	clearTimeout(waiting)
	waiting = setTimeout(() => void search(written), WAIT)
})

onBeforeUnmount(() => {
	clearTimeout(waiting)
	asking?.abort()
})

function onFocus(): void {
	open.value = true
	among.value = false
	void search(text.value)
	void nextTick(() => $input.value?.select())
	emit('focus')
}

function close(): void {
	open.value = false
	clearTimeout(waiting)
	asking?.abort()
	text.value = model.value
}

function onBlur(): void {
	close()
	emit('blur')
}

function pick(name: string): void {
	model.value = name
	close()
	$input.value?.blur()
	emit('confirm')
}

/** Enter takes the icon that is lit, or else what is written as it is, as a name known already. */
function onConfirm(): void {
	const lit = results.value[active.value]
	if (lit !== undefined) pick(lit)
	else pick(text.value.trim())
}

function move(by: number): void {
	const count = results.value.length
	if (count === 0) return
	active.value = Math.min(count - 1, Math.max(0, active.value + by))
	void nextTick(() =>
		$grid.value?.querySelector('.active')?.scrollIntoView({block: 'nearest'})
	)
}

function onKeydown(event: KeyboardEvent): void {
	if (!open.value) return
	switch (event.key) {
		case 'Escape':
			event.preventDefault()
			event.stopPropagation()
			close()
			$input.value?.blur()
			return
		case 'ArrowDown':
		case 'ArrowUp':
			event.preventDefault()
			// The first press goes to the icons, onto the one that is lit.
			if (among.value) move(event.key === 'ArrowDown' ? COLUMNS : -COLUMNS)
			among.value = true
			return
		case 'ArrowLeft':
		case 'ArrowRight':
			if (!among.value) return
			event.preventDefault()
			move(event.key === 'ArrowRight' ? 1 : -1)
			return
	}
}

const status = computed(() => {
	if (state.value === 'failed') return 'The search could not be reached'
	const lit = results.value[active.value]
	if (lit !== undefined) return lit
	if (state.value === 'searching') return 'Searching…'
	return text.value.trim() === '' ? 'Type to search' : 'No icons found'
})
</script>

<template>
	<div ref="$root" class="TqInputIcon" :class="{open}">
		<InputTextBase
			ref="$input"
			v-model="text"
			class="field"
			font="monospace"
			:theme="theme"
			:inline-position="inlinePosition"
			:block-position="blockPosition"
			:disabled="disabled"
			:invalid="invalid"
			:placeholder="placeholder"
			:leftIcon="model === '' ? 'mdi:magnify' : model"
			@focus="onFocus"
			@blur="onBlur"
			@keydown="onKeydown"
			@confirm="onConfirm"
		/>
		<Popover
			:open="open"
			:reference="$root"
			placement="bottom-start"
			:lightDismiss="false"
		>
			<!-- Pressing here leaves the field as it is, so that the search stays open until an icon is taken. -->
			<div class="found" @pointerdown.prevent>
				<div
					v-if="results.length > 0"
					ref="$grid"
					class="grid"
					:style="{gridTemplateColumns: `repeat(${COLUMNS}, var(--tq-input-height))`}"
				>
					<button
						v-for="(name, index) in results"
						:key="name"
						class="icon"
						:class="{active: index === active, chosen: name === model}"
						type="button"
						tabindex="-1"
						:aria-label="name"
						@pointerenter="active = index"
						@click="pick(name)"
					>
						<Iconify :icon="name" />
					</button>
				</div>
				<div class="status" :class="{failed: state === 'failed'}">{{ status }}</div>
			</div>
		</Popover>
	</div>
</template>

<style lang="stylus" scoped>
@import '../common.styl'

.TqInputIcon
	position relative
	display flex
	flex-grow 1
	height var(--tq-input-height)

.found
	popup-style()
	display flex
	flex-direction column
	gap var(--tq-popup-padding)
	box-sizing border-box

.grid
	display grid
	overflow-y auto
	max-height calc(var(--tq-input-height) * 8)
	scrollbar-width thin

.icon
	display grid
	place-items center
	width var(--tq-input-height)
	height var(--tq-input-height)
	padding 0
	border none
	border-radius var(--tq-radius-input)
	background none
	color var(--tq-color-text)
	font-size calc(var(--tq-input-height) * 0.7)
	cursor pointer

	&.chosen
		color var(--tq-color-accent)

	&.active
		background var(--tq-color-accent)
		color var(--tq-color-on-accent, #fff)

.status
	overflow hidden
	min-width calc(var(--tq-input-height) * 8)
	color var(--tq-color-text-mute)
	font-family var(--tq-font-code)
	text-overflow ellipsis
	white-space nowrap

	&.failed
		color var(--tq-color-error, var(--tq-color-text-mute))
</style>
