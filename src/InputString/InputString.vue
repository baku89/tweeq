<script lang="ts" setup>
import {computed, nextTick, ref, toRef, useTemplateRef, watch} from 'vue'

import {InputTextBase} from '../InputTextBase'
import {useMultiSelectStore} from '../stores/multiSelect'
import {type InputEmits} from '../types'
import {useLazyModel} from '../use/useLazyModel'
import {useValidator} from '../use/useValidator'
import * as V from '../validator'
import {type InputStringProps} from './types'

const rawModel = defineModel<string>({required: true})
// Held back until confirmed while `lazy`; see useLazyModel.
const {model, commit} = useLazyModel(rawModel, () => props.lazy)

const props = defineProps<InputStringProps>()

// Not a `withDefaults` default: a function default without a runtime
// `type: Function` is called as a factory in production builds, which handed
// the validator's result (not the validator) to the component.
const validator = computed(() => props.validator ?? V.identity)

const emit = defineEmits<InputEmits>()

function emitConfirm() {
	commit()
	emit('confirm')
}

const local = ref(model.value)
const display = ref(model.value)
const {validLocal, validateResult} = useValidator(local, validator)

const $input = useTemplateRef('$input')
const focused = ref(false)

const expressionEnabled = ref(false)
const expressionError = ref<string | undefined>(undefined)

const invalid = computed(
	() =>
		props.invalid ||
		validateResult.value.log.length > 0 ||
		!!expressionError.value
)

watch(
	() => model.value,
	value => {
		if (value !== validLocal.value) {
			local.value = value
		}
	},
	{flush: 'sync'}
)

watch(
	() => [local.value, focused.value] as const,
	([local, focusing]) => {
		if (!focusing) {
			display.value = local
		}
	},
	{flush: 'sync'}
)

watch(
	validLocal,
	validLocal => {
		if (validLocal !== undefined && validLocal !== model.value) {
			model.value = validLocal
		}
	},
	{flush: 'sync'}
)

function onFocus() {
	multi.begin()
	emit('focus')
}

function onKeyDown(e: KeyboardEvent) {
	if (e.metaKey && e.key === '=') {
		e.preventDefault()
		enableExpression()
	}
}

let localAtFocus = ''

function enableExpression() {
	expressionEnabled.value = true
	display.value = `"${local.value}"`
	localAtFocus = local.value
}

function onInput(e: Event) {
	const newValue = (e.target as HTMLInputElement).value
	display.value = newValue

	if (expressionEnabled.value) {
		try {
			const fn = eval(`(x, {i}) => {
				const result = (${newValue});
				if (typeof result === 'string') {
					return result
				} else if (typeof result === 'number') {
					return result.toString()
				}
				throw new Error('Value is not a string or number')
			}`)
			multi.batch(() => {
				local.value = fn(localAtFocus, {i: multi.index})
				multi.apply(fn)
			})
			expressionError.value = undefined
		} catch (e) {
			// eslint-disable-next-line no-console
			console.error('[InputString] Error evaluating expression', e)
			expressionError.value = (e as Error).message
			multi.apply(x => x)
		}
	} else {
		multi.batch(() => {
			local.value = newValue
			multi.apply(() => newValue)
		})
	}
}

function confirm() {
	emitConfirm()
	multi.commit()

	expressionEnabled.value = false
	expressionError.value = undefined

	nextTick(() => {
		display.value = local.value = model.value
	})
}

function onBlur() {
	confirm()
	emit('blur')
}

defineExpose({
	select: () => {
		$input.value?.select()
	},
	blur: () => {
		$input.value?.blur()
	},
})

//------------------------------------------------------------------------------
// Styles

const font = computed(() => {
	if (props.font) return props.font

	if (expressionEnabled.value) return 'monospace'

	return undefined
})

//------------------------------------------------------------------------------
// Multi Select

const multi = useMultiSelectStore().register({
	type: 'string',
	el: $input,
	focusing: computed(() => props.multiSelect !== false && focused.value),
	data: toRef(() => props.multiSelectData),
	getValue: () => local.value,
	setValue(value) {
		local.value = value
	},
	confirm() {
		emitConfirm()
	},
})

function onReset() {
	if (props.default === undefined) return
	model.value = props.default
	emitConfirm()
}
</script>

<template>
	<InputTextBase
		ref="$input"
		v-model:focused="focused"
		class="TqInputString"
		multiline
		:active="multi.subfocus"
		:modelValue="display"
		:menuItems="menuItems"
		:presets="presets"
		:placeholder="placeholder"
		:leftIcon="leftIcon"
		:leftIconPressable="leftIconPressable"
		:rightIcon="rightIcon"
		:rightIconPressable="rightIconPressable"
		:theme="theme"
		:font="font"
		:align="align"
		:inline-position="inlinePosition"
		:block-position="blockPosition"
		:disabled="disabled"
		:invalid="invalid"
		:default="props.default"
		@focus="onFocus"
		@blur="onBlur"
		@input="onInput"
		@keydown="onKeyDown"
		@keydown.enter.exact="confirm"
		@reset="onReset"
	/>
</template>
