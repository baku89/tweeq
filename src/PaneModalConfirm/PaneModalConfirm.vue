<script setup lang="ts">
/**
 * The modal behind `modal.confirm()`: a question, and buttons to go ahead or not.
 * Enter goes ahead, Esc does not.
 */
import {useEventListener} from '@vueuse/core'
import {onBeforeUnmount, ref, shallowRef} from 'vue'

import {InputButton} from '../InputButton'
import {hasNestedPopover, PaneModal} from '../PaneModal'
import {type ConfirmOptions, useModalStore} from '../stores/modal'

const modal = useModalStore()

const options = shallowRef<ConfirmOptions | null>(null)
const open = ref(false)

let settle: (value: boolean) => void = () => {}

function confirmImpl(o: ConfirmOptions): Promise<boolean> {
	// A question still open is taken as declined.
	settle(false)
	options.value = o
	open.value = true
	return new Promise(resolve => {
		settle = value => {
			open.value = false
			settle = () => {}
			resolve(value)
		}
	})
}

modal.registerConfirm(confirmImpl)
onBeforeUnmount(() => modal.registerConfirm(null))

// Taken in the capture phase and stopped there, so that the app's own shortcuts
// (Enter may well mean something there) don't also see the key.
useEventListener(
	window,
	'keydown',
	(e: KeyboardEvent) => {
		if (!open.value || hasNestedPopover() || e.isComposing) return
		if (e.key !== 'Escape' && e.key !== 'Enter') return
		e.preventDefault()
		e.stopImmediatePropagation()
		settle(e.key === 'Enter')
	},
	{capture: true}
)
</script>

<template>
	<PaneModal v-model:open="open">
		<div v-if="options" class="TqPaneModalConfirm">
			<div v-if="options.title" class="title">{{ options.title }}</div>
			<div class="message">{{ options.message }}</div>
			<div class="footer">
				<InputButton
					subtle
					:label="options.cancelLabel ?? 'Cancel'"
					@click="settle(false)"
				/>
				<InputButton
					:class="{destructive: options.destructive}"
					:label="options.confirmLabel ?? 'OK'"
					@click="settle(true)"
				/>
			</div>
		</div>
	</PaneModal>
</template>

<style lang="stylus" scoped>
.TqPaneModalConfirm
	display flex
	flex-direction column
	gap var(--tq-gap-section)
	max-width 28rem

.title
	font-weight bold

.message
	white-space pre-line
	overflow-wrap anywhere
	line-height 1.5

.footer
	display flex
	gap var(--tq-gap-control)

	> *
		flex 1

.destructive
	--tq-color-accent var(--tq-color-error)
	--tq-color-accent-hover var(--tq-color-error)
	--tq-color-on-accent var(--tq-color-on-error)
</style>
