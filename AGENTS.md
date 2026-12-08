# Tweeq for coding agents

Tweeq is a set of Vue 3 components for design tools. This file is for an agent that builds an app with Tweeq, or that works on Tweeq itself. The full text, with setup snippets and tables, is [docs/guide.md](./docs/guide.md); read it before writing UI. The short version:

## Using Tweeq in an app

- **Install** with `npm install tweeq vue pinia`. Vue and Pinia are peer dependencies and must not be duplicated. No CSS import and no build plugins are needed. A page without a bundler imports `lib/browser/tweeq.js` from a CDN with an import map for `vue`, and uses `createPinia` from `tweeq`. Both setups, and the one for working from source, are in the guide.
- **Start-up order.** `app.use(createPinia())`, `app.directive('tooltip', vTooltip)`, then `initTweeq(appId, {colorMode, accentColor})` and `useTweeq()` in the root component, and wrap everything in `App` with a `TitleBar` in its `#title` slot.
- **Find the component before writing one.** The list is `src/components.ts`. Props are in the `types.ts` next to each component; read them, do not guess from other libraries. Do not hand-write tabs, sliders, toggles, tooltips or split panes.
- **Features that get missed.** Units (`suffix`, `prefix`), icons (`icon`, Iconify names such as `mdi:angle-acute`), hints (`hint` on `Parameter`, `tooltip` on `InputButton`), ranges (`min`, `max`, `bar`), `precision`, `default`, the specialized inputs (`InputAngle`, `InputVec`, `InputTime` ...), actions with key bindings (`useTweeq().actions.register`), and remembered settings (`useTweeq().config.ref`). A screen of bare `InputNumber`s with text labels is not finished.
- **`InputDropdown` and `InputRadio`** take parallel arrays: `options`, `labels`, `icons`. Not `{value, label}` objects.
- **Tooltips never repeat the label.** Add information or leave them out. No filler instructions on the page.
- **No paragraphs of explanation on a pane.** Never put a muted note under a parameter, a section or a button that says what it is or how it works. Label, icon, unit, and at most a one-line `hint` or `tooltip`. Text on a pane is only what changes: a status, an error, a value.
- **No colour or gap literals.** Use `--tq-color-*`, `--tq-gap-*`, `--tq-pane-padding`, `--tq-input-height`, `--tq-radius-*`, `--tq-font-*`. From script, the same values are reactive on `useTweeq().theme` in camelCase.
- **The accent colour is rare.** It marks the live value, the selection and the main action. Custom graphs and canvases are achromatic (text colour, muted text colour, border colour), with a fixed scale rather than one that fits itself to the data.
- **Show the unit a person thinks in** (degrees, %, ms) and convert in code.

## Working on Tweeq itself

- Vue 3 with `<script setup lang="ts">`, scoped styles in Stylus, VueUse
- [Linearly](https://github.com/baku89/linearly) for linear algebra
- Comments and commit messages in English; a commit message says what was done, not why
- `yarn dev` runs the documentation site, `yarn test` the unit tests, `yarn lint` ESLint
- When a prop or a convention changes, update `docs/guide.md` and this file in the same change
