---
home: true
heroImage: /logo.svg
heroHeight: 160
actionText: Get Started →
actions:
  - text: Guide
    link: /guide
    type: secondary
  - text: Components
    link: /components
  - text: Features
    link: /features
    type: secondary
  - text: Example
    link: /example
    type: secondary
  - text: UIST 2025 Paper
    link: /uist2025
    type: secondary
features:
  - title: Specialized Inputs for Creators
    details: Tweeq offers a suite of specialized input components tailored for professional creative applications.
  - title: Drag-to-tweak Interaction
    details: Components support various types of micro-interactions, including direct drag gestures for precise and quick parameter adjustments.
  - title: Simultaneous Editing
    details: Select and edit multiple parameters parametrically at once.
  - title: Expression Support
    details: Control parameters dynamically through JavaScript expressions.
  - title: Peer-Reviewed Research
    details: Accepted at UIST 2025, demonstrating the academic rigor and practical value of Tweeq's design principles.
---

<div class="badges">
	<p>
		<a href="http://spdx.org/licenses/MIT">
			<img src="https://img.shields.io/npm/l/tweeq.svg?style=flat-square" alt="npm license">
		</a>
	</p>
</div>

Tweeq is a collection of [Vue.js](https://vuejs.org) components for creative professionals. The components range from fundamental UIs such as numeric sliders, color pickers, to advanced and niche controls like a cubic-bezier editor. It also supports various micro-interactions suitable for professional use.

It is continuously developed by the visual artist [Baku Hashimoto](https://baku89.com).

## How to Use

The [Guide](./guide.md) has the setup details, a minimal app, and the conventions for units, icons, hints, layout, colors and custom graphics.

### Installation

```bash
npm install tweeq vue pinia
```

Vue and Pinia are peer dependencies: the app and Tweeq share one copy of each. There is no stylesheet to import; the components bring their styles.

### Without a build step

A page without a bundler can load the self-contained bundle from a CDN. Only Vue comes from outside, through an import map:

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
			Tq.initTweeq('com.yourid.yourapp', {colorMode: 'dark'})
		},
		template: `<App>...</App>`,
	})
	app.use(Tq.createPinia()) // the copy of Pinia that is inside the bundle
	app.directive('tooltip', Tq.vTooltip)
	app.mount('#app')
</script>
```

A complete page is in [examples/no-build.html](https://github.com/baku89/tweeq/blob/main/examples/no-build.html). The code editor (Monaco) is a separate chunk that is downloaded only when an `InputCode` is shown.

### index.ts 

```ts
import {createPinia} from 'pinia'
import {initTweeq} from 'tweeq'

app.use(pinia)

initTweeq('com.yourid.yourapp', {
	colorMode: 'dark',
	accentColor: '#ff0000',
})
```

### App.vue

```ts
import {useTweeq} from 'tweeq'

const Tq = useTweeq()

const projectName = Tq.config.ref('projectName', 'Untitled')
const accentColor = Tq.theme.accentColor
```

```html
<Tq.App>
  <template #title>
    <Tq.TitleBar name="My App" icon="favicon.svg">
  </template>
  <template #default>
    <Tq.ParameterGrid>
      <Tq.Parameter label="Opacity">
        <Tq.InputNumber v-model="opacity" :min="0" :max="1" />
      </Tq.Parameter>
    </Tq.ParameterGrid>
  </template>
</Tq.App>
```


