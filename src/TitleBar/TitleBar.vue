<script setup lang="ts">
import {computed, useTemplateRef} from 'vue'
import {ref} from 'vue'

import {ColorIcon} from '../ColorIcon'
import {glyphOfBind} from '../InputBind/bind'
import {Menu, type MenuItem} from '../Menu'
import {Popover} from '../Popover'
import {type ActionItem, useActionsStore} from '../stores/actions'
import type {TitleBarProps} from './types'

defineProps<TitleBarProps>()

defineSlots<{
	left(): any
	center(): any
	right(): any
}>()

const actions = useActionsStore()

const app = useTemplateRef<HTMLElement>('app')
const appMenu = useTemplateRef<any>('appMenu')

const isMenuShown = ref(false)

// The whole bar is a drag region (-webkit-app-region: drag), and the OS
// swallows pointer events over drag regions — so clicking the bar's background
// never reaches the DOM, and neither a popover's light-dismiss nor an input's
// blur fires. While the app menu is open or something inside the bar is
// focused, turn dragging off so those background clicks register and dismiss.
const hasFocusWithin = ref(false)
const noDrag = computed(() => isMenuShown.value || hasFocusWithin.value)

function convertToMenuItem(item: MenuItem): MenuItem {
	if ('separator' in item) return item
	if ('perform' in item) {
		// Registered actions carry a `bind` whose glyph is the shortcut hint
		// (dynamic extras have none).
		return {
			...item,
			bindIcon: glyphOfBind((item as ActionItem).bind) ?? (item as ActionItem).hint,
		}
	}
	return {...item, children: item.children.map(convertToMenuItem)}
}

const menus = computed(() => actions.menu.map(convertToMenuItem))
</script>

<template>
	<div
		class="TqTitleBar"
		:class="{noDrag}"
		@focusin="hasFocusWithin = true"
		@focusout="hasFocusWithin = false"
	>
		<div class="left">
			<!-- The icon and the name are one thing to press: all of what says which app this is opens its menu. -->
			<button
				ref="app"
				class="app"
				type="button"
				:class="{shown: isMenuShown}"
				aria-haspopup="menu"
				:aria-expanded="isMenuShown"
				:aria-label="`${name} menu`"
				@click="isMenuShown = !isMenuShown"
			>
				<ColorIcon class="app-icon" :src="icon" />
				<span class="app-name">{{ name }}</span>
			</button>
			<Popover
				:reference="app"
				placement="bottom-start"
				v-model:open="isMenuShown"
			>
				<Menu
					v-if="isMenuShown"
					ref="appMenu"
					:items="menus"
					@close="isMenuShown = false"
				/>
			</Popover>
			<slot name="left" />
		</div>
		<div class="center">
			<slot name="center" />
		</div>
		<div class="right">
			<slot name="right" />
		</div>
	</div>
</template>

<style lang="stylus" scoped>
.TqTitleBar
	--titlebar-area-height: env(titlebar-area-height, 38px)
	--background: var(--tq-titlebar-background, var(--tq-color-background))

	position fixed
	display grid
	grid-template-columns 1fr min-content 1fr
	left env(titlebar-area-x, 0)
	top env(titlebar-area-y, 0)
	width env(titlebar-area-width, 100%)
	height var(--titlebar-area-height)

	z-index 100
	user-select none
	background linear-gradient(to bottom, var(--background), transparent)
	backdrop-filter blur(2px)
	gap var(--tq-gap-control)
	padding calc((var(--titlebar-area-height) - var(--tq-input-height)) / 2) 9px
	-webkit-app-region: drag
	app-region: drag

	&.noDrag
		-webkit-app-region: no-drag
		app-region: no-drag

	@media (display-mode: window-controls-overlay)
		background \
			linear-gradient(to bottom, var(--background) 20%, transparent), \
			linear-gradient(to right, var(--background) 0, transparent 15%, transparent 85%, var(--background) 100%)

.left, .center, .right
	display flex
	align-items center
	gap var(--tq-gap-control)

	& > *
		flex-grow 0

	& > :deep(*)
		-webkit-app-region no-drag
		app-region no-drag

.right
	justify-content flex-end

.app
	display flex
	align-items center
	gap var(--tq-gap-control)
	height var(--tq-input-height)
	padding 0
	border none
	border-radius var(--tq-radius-input)
	background none
	color inherit
	font inherit
	cursor pointer
	transition color .1s

	// It says it can be pressed by its color, the icon's lines and the name alike, and not by a box behind it.
	&:hover
	&.shown
		color var(--tq-color-accent)

	&:focus-visible
		outline 2px solid var(--tq-color-accent)
		outline-offset 1px

.app-icon
	height var(--tq-input-height)

.app-name
	font-family 500
	font-family var(--tq-font-heading)
	font-size calc(var(--titlebar-area-height) * .4)
	line-height var(--tq-input-height)
</style>
