# Guide

How to put Tweeq into an app, and how to make the result look and behave like a Tweeq app. It is written for people and for coding agents (LLMs) alike. Everything here was needed, or got corrected, while building a real app with Tweeq, so it favours the points that are easy to get wrong over a full reference. For props and live demos see [Components](./components.md).

[[toc]]

## Before writing any UI

1. **Look for an existing component first.** The full list is `src/components.ts`. There are panes (`PaneSplit`, `PaneTabs`, `PaneExpandable`, `PaneFloating`, `PaneModal`), an app shell (`App`, `TitleBar`), a command palette, popovers, tooltips and about twenty inputs. Hand-written tabs, sliders, toggles or tooltips are almost always a mistake.
2. **Read the props in source.** Each component has a `types.ts` next to it (`src/InputNumber/types.ts` and so on) with doc comments. It is short and it is the truth; do not guess prop names from other UI libraries.
3. **Use the features, not only the boxes.** See the next section.

## Features that are easy to miss

A first attempt at a Tweeq screen tends to be `Parameter label` + `InputNumber v-model` and nothing more. It works, and it misses most of what the library is for. Nothing warns about it, so check this list:

| Feature | Where | Example |
|---|---|---|
| Units | `suffix` / `prefix` on `InputNumber` and `InputDropdown`, `suffix` on `InputVec` | `suffix="°"`, `suffix=" ms"`, `prefix="×"` |
| Icons | `icon` on `Parameter`, `ParameterGroup`, `InputButton`, `PaneTab`, actions; `icons` on `InputDropdown`; `leftIcon` / `rightIcon` on `InputNumber` | `icon="mdi:angle-acute"` |
| Hints | `hint` on `Parameter`, `tooltip` on `InputButton`, `v-tooltip` anywhere | `hint="Measured at the output shaft"` |
| Range bar | `min` + `max` (+ `bar`) on `InputNumber` | `:min="-100" :max="100" :bar="0"` |
| Reset value | `default` on `InputNumber` (right-click menu) | `:default="50"` |
| A specialized input | `InputAngle`, `InputRotary`, `InputVec`, `InputPosition`, `InputTime`, `InputColor`, `InputCubicBezier`, `InputSwitch`, `InputRadio` ... | An angle is an `InputAngle`, not an `InputNumber` |
| Command palette, menu and keys | `useTweeq().actions.register([...])` | `{id, icon, bind: 'r', perform}` |
| Remembered settings | `useTweeq().config.ref(name, default)` | Survives a reload |
| Remembered layout | `name` on `PaneSplit`, `PaneTabs`, `PaneFloating` | |

## Setup

```bash
npm install tweeq vue pinia
```

Vue and Pinia are peer dependencies: the app and Tweeq must share one copy of each, so install them in the app and do not let a second copy in (a second Pinia makes `initTweeq` fail with an error about `_s`).

Things to know:

- **No CSS import and no build plugins.** The package is plain JavaScript that injects its own styles; the theme is set as `--tq-*` variables on `<body>` at run time.
- **The code editor loads on demand.** Monaco (several megabytes) is a separate chunk that is downloaded when an `InputCode` is first shown.
- **Network at run time.** The Geist and Geist Mono fonts are loaded from Google Fonts and icons are fetched from Iconify. Offline, the app shows fallback fonts and empty icons until they have been cached once.
- **Persistence.** The app id given to `initTweeq` is the `localStorage` namespace. Theme settings, `PaneSplit` sizes and `PaneTabs` selections are stored under it by their `name`, so names must be unique within an app and stable across releases.

### Without a build step

A page with no bundler loads the self-contained bundle through an import map. Only Vue comes from outside, and `createPinia` is taken from Tweeq so that it is the copy inside the bundle:

```html
<script type="importmap">
	{
		"imports": {
			"vue": "https://cdn.jsdelivr.net/npm/vue@3/dist/vue.esm-browser.prod.js",
			"tweeq": "https://cdn.jsdelivr.net/npm/tweeq@0.1/lib/browser/tweeq.js"
		}
	}
</script>
<script type="module">
	import {createApp} from 'vue'
	import * as Tq from 'tweeq'

	const app = createApp({
		components: Tq,
		setup() {
			Tq.initTweeq('com.example.myapp', {colorMode: 'dark'})
		},
		template: `<App>...</App>`,
	})
	app.use(Tq.createPinia())
	app.directive('tooltip', Tq.vTooltip)
	app.mount('#app')
</script>
```

A complete page is [examples/no-build.html](https://github.com/baku89/tweeq/blob/main/examples/no-build.html).

### From source

To work against an unreleased Tweeq, clone it into the project and alias `tweeq` to its `src/`:

```bash
git clone --depth 1 https://github.com/baku89/tweeq dev_modules/tweeq
cd dev_modules/tweeq && yarn install --production --ignore-scripts
```

```ts
// vite.config.ts (also add `stylus` and `vite-plugin-glsl` as dev dependencies)
export default defineConfig({
	plugins: [glsl(), vue()],
	resolve: {
		// Tweeq has its own node_modules; keep a single instance of these.
		dedupe: ['vue', 'pinia', '@vueuse/core'],
		alias: [
			{
				find: 'tweeq',
				replacement: fileURLToPath(
					new URL('./dev_modules/tweeq/src', import.meta.url)
				),
			},
		],
	},
	// Needed by p-queue inside Tweeq.
	define: {'process.env.PROMISE_QUEUE_COVERAGE': false},
})
```

In `tsconfig.json`, map `tweeq` to `./dev_modules/tweeq/src/index.ts` under `paths`. With `vue-tsc` under stricter settings than Tweeq's own, errors are reported inside Tweeq's source; filter the report to the project's own files.

## Minimal app

```ts
// main.ts
import {createPinia} from 'pinia'
import {vTooltip} from 'tweeq'
import {createApp} from 'vue'

import App from './App.vue'

const app = createApp(App)
app.use(createPinia()) // before any Tweeq call
app.directive('tooltip', vTooltip) // not installed for you
app.mount('#app')
```

```vue
<!-- App.vue -->
<script setup lang="ts">
import {
	App as TqApp,
	initTweeq,
	InputNumber,
	PaneSplit,
	Parameter,
	ParameterGrid,
	TitleBar,
	useTweeq,
} from 'tweeq'
import {ref} from 'vue'

initTweeq('com.example.myapp', {colorMode: 'dark', accentColor: '#f2b84b'})
const Tq = useTweeq() // {theme, actions, config, modal}

const opacity = ref(50)

// Menu, command palette and key bindings come from registered actions.
Tq.actions.register([
	{
		id: 'reset',
		icon: 'mdi:backup-restore',
		bind: '0',
		perform: () => (opacity.value = 50),
	},
])
</script>

<template>
	<TqApp>
		<template #title>
			<TitleBar name="My App" icon="./icon.svg" />
		</template>
		<PaneSplit name="main" direction="horizontal" :size="60" :scroll="[false, true]">
			<template #first><!-- the canvas / viewport --></template>
			<template #second>
				<ParameterGrid>
					<Parameter label="Opacity" icon="mdi:opacity" hint="How much of the layer below shows through">
						<InputNumber v-model="opacity" :min="0" :max="100" :precision="0" suffix="%" />
					</Parameter>
				</ParameterGrid>
			</template>
		</PaneSplit>
	</TqApp>
</template>
```

`initTweeq`'s options (`colorMode`, `accentColor`, `backgroundColor`, `grayColor`) are defaults: a value the user changed earlier is restored from storage and wins.

`App` fills the window (`position: fixed`). `PaneSplit` does not turn itself around on a narrow window; switch `direction` yourself, for example with `useMediaQuery` from VueUse.

## Parameters

A parameter is one row: `Parameter` inside `ParameterGrid`. The grid aligns the labels and inputs of all its rows, so put related rows in one grid rather than one grid per row.

| Do | Instead of |
|---|---|
| `suffix="°"`, `suffix=" ms"`, `prefix="×"` on the input | A unit in the label ("Angle (deg)") or no unit at all |
| Show the unit a person thinks in (degrees, %, ms) and convert in code | Showing the internal unit (radians, 0..1 ratios) |
| `icon="mdi:angle-acute"` on `Parameter` | Text-only labels |
| A label of one or two words, the explanation in `hint` | A long label, or a paragraph of help text under the row |
| `min` and `max` whenever the value has a range | An unranged number field for a ranged value |
| `precision` that matches what is meaningful | The default of 4 decimals on a percentage |
| `ParameterGroup` or `ParameterHeading` to divide a long grid | Custom `<h3>` elements between grids |
| `InputNumber` with `disabled` for a live read-out | Custom text that looks different from the inputs |

### InputNumber

| Prop | Default | Note |
|---|---|---|
| `min`, `max` | none | With both set, the field shows a bar and a press on it sets the value absolutely |
| `clampMin`, `clampMax` | `true` | Set to `false` for a soft range: the bar covers `min..max` but the value may go beyond |
| `bar` | `0` | The value the bar grows from. `:bar="0"` on a `-100..100` field gives a bar from the centre; `:bar="false"` hides it |
| `step` | none | Step of the value; also sets the number of decimals shown |
| `snap` | `10` | Increment used while the snap key is held |
| `precision` | `4` | Maximum number of decimals shown |
| `prefix`, `suffix` | `''` | Units. Include the space yourself when the unit wants one (`' rad/s'`) |
| `leftIcon`, `rightIcon` | none | |
| `default` | none | Restored by "Reset to Default" in the right-click menu |

It is edited by dragging; a click selects the text for typing. The modifier keys are listed in [Features](./features.md).

### InputDropdown and InputRadio

Options are parallel arrays, not an array of objects:

```vue
<InputDropdown
	v-model="mode"
	:options="['sine', 'tri', 'saw']"
	:labels="['Sine', 'Triangle', 'Sawtooth']"
	:icons="['mdi:sine-wave', 'mdi:triangle-wave', 'mdi:sawtooth-wave']"
/>
```

Without `labels`, each option is shown as `Case.capital(String(option))`, which is often good enough. `labelizer` takes a function instead. `prefix` and `suffix` work here as well.

### InputButton

`icon`, `label`, `tooltip`, `subtle`, `narrow`, `chevron`, `blink`, `disabled`.

- One accent-filled button per group at most: the main action. Everything else is `subtle` (neutral fill, lights up on hover).
- An icon-only button needs a `tooltip`.
- Join buttons with `InputGroup` instead of placing them side by side with a gap.

## Icons

Every `icon` prop takes an [Iconify](https://icon-sets.iconify.design/) name such as `mdi:rotate-right`. Two more forms exist: `char:A` draws a character as the icon, and `fill:` takes SVG path data. Stay within one icon set per app (Tweeq's own UI uses Material Design Icons, `mdi:`), and check that the name exists: a wrong name renders nothing, without an error.

## Tooltips and hints

`v-tooltip`, `InputButton`'s `tooltip` and `Parameter`'s `hint` take the same value: a string, or `{title, description}` for a bold title with a muted second line (also `content` + `html`, `placement`, `actions`).

- **Do not repeat the label.** A tooltip that says the name already printed on the control is noise. Say what it does, in what unit, or what to expect; if there is nothing to add, leave the tooltip out.
- One short line. Use `{title, description}` rather than a "Title - explanation" string.
- No instructions for the obvious ("Turn the knob", "Click to select") as text on the page either. Empty space is better than filler.
- **No paragraphs of explanation on a pane.** A muted note under a parameter, a section or a button, saying what it is, how it works or what happens when, is not allowed, however true. It reads as generated filler, and nobody reads it twice. What a control does is said by its label, icon and unit; anything more goes in `hint` or `tooltip`, one line. Text in a pane is only what changes: a status, an error, a value.

## Layout

- **Panes, not divs.** `PaneSplit` for resizable halves (slots `#first` and `#second`, `size` in percent, or pixels with `fixed`), `PaneTabs` with `PaneTab` for a tabbed side panel, `PaneExpandable` for something that folds away, `PaneFloating` and `PaneModal` for overlays.
- **Spacing comes from the theme.** Use `var(--tq-pane-padding)` and the gap scale, named by how related the two things are: `--tq-gap-group` (segments of one control), `--tq-gap-related` (icon and label), `--tq-gap-control` (independent controls), `--tq-gap-section` (sections). No pixel literals for gaps.
- **Sizes too.** `--tq-input-height`, `--tq-icon-size`, `--tq-radius-input`, `--tq-radius-pane`, `--tq-rem`.
- **The workspace is the point.** Controls stay small and quiet so the thing being edited gets the room. Do not add cards, borders, shadows or headings that Tweeq's own components do not have.
- There is no toast component. A `Popover` anchored to a status icon works for notices.

## Colors

Never write a colour literal in an app's CSS. All colours are `--tq-color-*` variables derived from the accent, gray, background and mode, so they stay correct when the theme changes. See [Colors](./colors.md) for the palette.

| Variable | Role |
|---|---|
| `--tq-color-background` | App background |
| `--tq-color-text` | Text and foreground strokes |
| `--tq-color-text-mute` | Labels, secondary text |
| `--tq-color-text-subtle` | Placeholders, carets |
| `--tq-color-border`, `--tq-color-border-subtle` | Hairlines, grid lines |
| `--tq-color-input`, `--tq-color-input-hover` | Background of an input, of a plot |
| `--tq-color-neutral`, `--tq-color-neutral-hover` | Achromatic filled button |
| `--tq-color-accent`, `--tq-color-accent-hover` | The one thing that matters right now |
| `--tq-color-accent-soft` | Tinted background, such as the bar of a number input |
| `--tq-color-error`, `-warning`, `-success`, `-info` (each with `-soft`) | Status |

**The accent is rare.** It marks the current value, the selection, the pressed state, the main action. If large areas of a screen are accent-coloured, something is wrong.

## Custom drawing: graphs, canvases, read-outs

Most apps draw something of their own next to the controls. To make it belong:

- **Achromatic by default.** Curves, axes and ticks are drawn in the text colour (full for the main curve, lowered opacity or `--tq-color-text-mute` for secondary ones) and `--tq-color-border` for grid lines. A default "chart blue" does not fit any theme. The accent is kept for the live marker: the playhead, the current value, the handle being dragged.
- **Background** of a plot is `--tq-color-input` with `--tq-radius-input`, the same as an input box.
- **Fixed scales.** Do not rescale an axis automatically to fit the data: a shallow curve and a deep one then look the same, and the picture jumps while a value is being tuned. Choose a fixed range with a few faint, labelled grid lines, so that shapes can be compared across settings.
- **Text** uses `--tq-font-numeric` for numbers (with `font-variant-numeric: tabular-nums` for values that change) and `--tq-font-ui` for labels, in the muted text colour.
- **Reading the theme from script.** The same values are reactive properties of the theme store, in camelCase, so a canvas can redraw when the theme changes:

```ts
const Tq = useTweeq()

watchEffect(() => {
	ctx.strokeStyle = Tq.theme.colorText
	ctx.fillStyle = Tq.theme.colorAccent
	draw()
})
```

Most of them are plain colour strings; `colorSurface` and `colorShadow` are `color-mix()` expressions. Numbers such as `Tq.theme.inputHeight` are in pixels.

## Writing components

For code that goes into an app's own components, and for contributions to Tweeq itself:

- `<script setup lang="ts">` and scoped styles
- English for comments and commit messages
- [Linearly](https://github.com/baku89/linearly) for vector and matrix math
- VueUse for the usual composables

## Checklist

Before calling a screen done:

- [ ] Every number has a unit (or is truly unitless), a sensible `precision`, and `min`/`max` if it has a range
- [ ] Every parameter has an icon; anything not self-explanatory has a `hint`
- [ ] No tooltip repeats its label; no filler instructions and no paragraphs of explanation on the page
- [ ] No hand-made tabs, toggles, sliders or tooltips where a Tweeq component exists
- [ ] No colour or gap literals; only `--tq-*` variables
- [ ] Custom graphics are achromatic, with the accent only on the live value, and have fixed scales
- [ ] Common actions are registered with `Tq.actions.register` so they appear in the command palette and have keys
- [ ] It still works in the other colour mode
