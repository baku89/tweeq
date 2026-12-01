<script lang="ts" setup>
import {computed, ref, watch} from 'vue'

import {InputColor} from '../InputColor'
import {InputDropdown} from '../InputDropdown'
import {InputRadio} from '../InputRadio'
import {InputSwitch} from '../InputSwitch'
import {InputTextBase} from '../InputTextBase'
import {Parameter, ParameterGrid, ParameterHeading} from '../ParameterGrid'
import {useThemeStore} from '../stores/theme'
import {
	BASE16_SCHEMES,
	type Base16Scheme,
	parseBase16,
	parseBase16Text,
	printBase16,
} from '../theme'

/**
 * What a skin is made from, for an application's preferences: an accent, a gray and
 * a background, or else a base16 scheme, one of a few or one that is pasted in.
 * What is changed shows at once, and is kept. Light or dark is only there to be
 * said with the first: a scheme is one or the other. A host puts its own rows in
 * the default slot, above the rest, and its own way of saying light or dark, as
 * going by the system's, in the `colorMode` slot.
 */

const theme = useThemeStore()

type Source = 'colors' | 'scheme'
const source = computed<Source>({
	get: () => (theme.base16 === null ? 'colors' : 'scheme'),
	set(next) {
		if (next === 'colors') theme.setBase16(null)
		else theme.setBase16(current.value ?? BASE16_SCHEMES[0]!)
	},
})

const dark = computed({
	get: () => theme.colorMode === 'dark',
	set: (value: boolean) => (theme.colorMode = value ? 'dark' : 'light'),
})

/** The scheme the skin is made from now, if it is from one. */
const current = computed<Base16Scheme | null>(() =>
	theme.base16 === null ? null : parseBase16(theme.base16)
)

const CUSTOM = 'Custom'
const names = computed(() => {
	const known = BASE16_SCHEMES.map(each => each.scheme ?? '')
	return isKnown.value ? known : [...known, CUSTOM]
})
const isKnown = computed(() =>
	BASE16_SCHEMES.some(each => each.scheme !== undefined && sameColors(each, current.value))
)
const name = computed({
	get: () =>
		BASE16_SCHEMES.find(each => sameColors(each, current.value))?.scheme ?? CUSTOM,
	set(next: string) {
		const found = BASE16_SCHEMES.find(each => each.scheme === next)
		if (found !== undefined) theme.setBase16(found)
	},
})

function sameColors(a: Base16Scheme, b: Base16Scheme | null): boolean {
	return b !== null && [...TONES, ...ACCENTS].every(key => a[key] === b[key])
}

const TONES = ['base00', 'base01', 'base02', 'base03', 'base04', 'base05', 'base06', 'base07'] as const
const ACCENTS = ['base08', 'base09', 'base0A', 'base0B', 'base0C', 'base0D', 'base0E', 'base0F'] as const

// The scheme as it would be in its file, to be changed by hand or pasted over: it
// is taken once it reads as one, and until then the skin stays as it was.
const written = ref(current.value === null ? '' : printBase16(current.value))
const writtenIsScheme = computed(() => parseBase16Text(written.value) !== null)

watch(current, scheme => {
	const now = parseBase16Text(written.value)
	if (scheme !== null && (now === null || !sameColors(scheme, now))) {
		written.value = printBase16(scheme)
	}
})

watch(written, text => {
	const scheme = parseBase16Text(text)
	if (scheme !== null && !sameColors(scheme, current.value)) theme.setBase16(scheme)
})
</script>

<template>
	<ParameterGrid class="TqThemePreferences">
		<slot />
		<Parameter label="Colors From" icon="mdi:palette-outline">
			<InputRadio
				v-model="source"
				:options="['colors', 'scheme']"
				:labels="['Accent & Gray', 'Base16 Scheme']"
				:icons="['mdi:format-color-fill', 'mdi:palette-swatch-outline']"
			/>
		</Parameter>
		<template v-if="source === 'colors'">
			<slot name="colorMode">
				<Parameter label="Dark Mode" icon="mdi:weather-night">
					<InputSwitch v-model="dark" />
				</Parameter>
			</slot>
			<Parameter label="Accent" icon="mdi:water">
				<InputColor v-model="theme.accentColor" />
			</Parameter>
			<Parameter label="Gray" icon="mdi:circle-half-full">
				<InputColor v-model="theme.grayColor" />
			</Parameter>
			<Parameter label="Background" icon="mdi:square-rounded-outline">
				<InputColor v-model="theme.backgroundColor" />
			</Parameter>
		</template>
		<template v-else>
			<Parameter label="Scheme" icon="mdi:palette-swatch-outline">
				<InputDropdown v-model="name" :options="names" :labelizer="each => each" />
			</Parameter>
			<Parameter v-if="current" label="Colors" icon="mdi:dots-grid">
				<div class="swatches">
					<span
						v-for="key in [...TONES, ...ACCENTS]"
						:key="key"
						class="swatch"
						:style="{background: current[key]}"
						:title="`${key} ${current[key]}`"
					/>
				</div>
			</Parameter>
			<ParameterHeading>Scheme File</ParameterHeading>
			<InputTextBase
				v-model="written"
				class="written"
				font="monospace"
				multiline
				:invalid="!writtenIsScheme"
				placeholder="Paste a base16 scheme, as JSON or YAML"
			/>
		</template>
	</ParameterGrid>
</template>

<style lang="stylus" scoped>
.swatches
	display grid
	grid-template-columns repeat(8, 1fr)
	gap 2px
	width 100%

.swatch
	height calc(var(--tq-input-height) * 0.75)
	border-radius 2px
	box-shadow inset 0 0 0 1px var(--tq-color-border)

.written
	grid-column 1 / -1
	max-height 18em
	overflow-y auto
</style>
