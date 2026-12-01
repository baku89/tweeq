<script lang="ts" setup>
import * as Bndr from 'bndr-js'
import {computed, onBeforeUnmount, ref, useTemplateRef, watch} from 'vue'

import {BindIcon} from '../BindIcon'
import {Icon} from '../Icon'
import {type InputBoxProps, type InputEmits} from '../types'
import {bindOfButton, bindOfKeys, capturingBind, partsOfBind, sharedKeyboard} from './bind'

/**
 * A key, keys held together, or a button of a gamepad, as a bind is written:
 * `command+s`, or `gamepad:a`. It is not typed: pressing the field has it listen,
 * and what is pressed next is what it is. Escape leaves it as it was, and Backspace
 * or Delete has it be none.
 */
const model = defineModel<string>({required: true})

withDefaults(defineProps<InputBoxProps & {placeholder?: string}>(), {
	placeholder: 'None',
})

const emit = defineEmits<InputEmits>()

const $root = useTemplateRef<HTMLElement>('$root')
const listening = ref(false)

const parts = computed(() => partsOfBind(model.value))

/** How the keys are shown, as Bndr has them for a shortcut. */
const icon = computed(() => {
	if (parts.value?.kind !== 'keys') return null
	try {
		return sharedKeyboard().hotkey(parts.value.value).icon ?? null
	} catch {
		return null
	}
})

type KeyEvent = {type: string; key: string; pressedKeys: Set<string>; preventDefault(): void}
type PadEvent = {type: string; name?: string | number; pressed?: boolean}

let stop: (() => void) | null = null

function take(bind: string) {
	model.value = bind
	end()
	emit('confirm')
}

function begin() {
	if (listening.value) return
	listening.value = true
	capturingBind.value = true
	emit('focus')

	const keyboard = sharedKeyboard()
	const gamepad = Bndr.gamepad()

	const onKey = (e: KeyEvent) => {
		if (e.type !== 'keydown') return
		e.preventDefault()
		if (e.key === 'esc') return end()
		if (e.key === 'backspace' || e.key === 'delete') return take('')
		const bind = bindOfKeys(e.key, e.pressedKeys)
		if (bind !== null) take(bind)
	}
	const onPad = (e: PadEvent) => {
		if (e.type === 'button' && e.pressed && e.name !== undefined) take(bindOfButton(e.name))
	}
	// What is pressed is for this, and not for the page: a shortcut of the browser's
	// is not to open its dialog while one is being captured.
	const onRaw = (e: KeyboardEvent) => e.preventDefault()
	// Pressing anything else lets go of it.
	const onPress = (e: PointerEvent) => {
		if ($root.value && !e.composedPath().includes($root.value)) end()
	}

	keyboard.on(onKey as never)
	gamepad.on(onPad as never)
	window.addEventListener('keydown', onRaw, true)
	window.addEventListener('pointerdown', onPress, true)
	stop = () => {
		keyboard.off(onKey as never)
		gamepad.off(onPad as never)
		window.removeEventListener('keydown', onRaw, true)
		window.removeEventListener('pointerdown', onPress, true)
	}
}

function end() {
	if (!listening.value) return
	stop?.()
	stop = null
	listening.value = false
	// After this turn, so that the press that ended it is not taken as a shortcut.
	setTimeout(() => (capturingBind.value = false))
	$root.value?.blur()
	emit('blur')
}

// It lights up each time what it says is pressed, wherever that is listened to, for it to be
// seen that it is: listened to here only to be shown, and taking nothing from the page.
const fired = ref(false)
let lit: ReturnType<typeof setTimeout> | undefined
function light() {
	fired.value = false
	clearTimeout(lit)
	// Taken away for a frame first, so that pressing it again while it shows lights it up again.
	requestAnimationFrame(() => {
		fired.value = true
		lit = setTimeout(() => (fired.value = false), 400)
	})
}
let unwatch: (() => void) | null = null
watch(
	() => model.value,
	bind => {
		unwatch?.()
		unwatch = null
		const said = partsOfBind(bind)
		if (said === null || typeof window === 'undefined') return
		const pressed =
			said.kind === 'gamepad'
				? Bndr.gamepad().button((/^\d+$/.test(said.value) ? Number(said.value) : said.value) as Bndr.ButtonName).down()
				: sharedKeyboard().hotkey(said.value, {capture: false, preventDefault: false})
		// Not while it is being said again: that press is for it, and not what it says.
		const onPressed = () => {
			if (!listening.value) light()
		}
		pressed.on(onPressed)
		unwatch = () => pressed.off(onPressed)
	},
	{immediate: true}
)

onBeforeUnmount(() => {
	end()
	unwatch?.()
	clearTimeout(lit)
})
</script>

<template>
	<button
		ref="$root"
		class="TqInputBind"
		:class="{listening, empty: parts === null, invalid, fired}"
		type="button"
		:disabled="disabled"
		:inline-position="inlinePosition"
		:block-position="blockPosition"
		@click="listening ? end() : begin()"
	>
		<template v-if="listening">
			<Icon class="pulse" icon="mdi:record-circle-outline" />
			<span class="hint">Press a key or a button…</span>
		</template>
		<template v-else-if="parts === null">
			<span class="hint">{{ placeholder }}</span>
		</template>
		<template v-else-if="parts.kind === 'gamepad'">
			<Icon icon="mdi:controller-classic-outline" />
			<span class="name">{{ parts.value }}</span>
		</template>
		<BindIcon v-else-if="icon" class="keys" :icon="icon" />
		<span v-else class="name">{{ parts.value }}</span>
	</button>
</template>

<style lang="stylus" scoped>
@import '../common.styl'

.TqInputBind
	display flex
	flex-grow 1
	align-items center
	justify-content center
	gap var(--tq-gap-related)
	min-width 0
	height var(--tq-input-height)
	padding 0 .5em
	border none
	border-radius var(--tq-radius-input)
	background var(--tq-color-input)
	color var(--tq-color-text)
	font inherit
	cursor pointer
	hover-transition(background, box-shadow)
	use-input-position()

	&:hover
		background var(--tq-color-input-hover)

	&:disabled
		input-disabled()

	// What it says was just pressed: a flash of the accent, which fades back.
	&.fired
		animation tq-input-bind-fired .4s ease-out

	// Waiting for what is pressed: marked as the field that has the keyboard.
	&.listening
		box-shadow 0 0 0 1px var(--tq-color-accent)
		color var(--tq-color-accent)

.hint
	color var(--tq-color-text-mute)
	white-space nowrap
	overflow hidden
	text-overflow ellipsis

	.listening &
		color inherit

.name
	font-family var(--tq-font-code)

.pulse
	flex none
	animation tq-input-bind-pulse 1s ease-in-out infinite alternate

@keyframes tq-input-bind-fired
	from
		background var(--tq-color-accent)
		color var(--tq-color-on-accent)
		box-shadow 0 0 0 1px var(--tq-color-accent), 0 0 10px 1px var(--tq-color-accent)

@keyframes tq-input-bind-pulse
	from
		opacity .35
	to
		opacity 1
</style>
