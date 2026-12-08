import {defineAsyncComponent} from 'vue'

// Monaco is several megabytes. Loading it on demand keeps it out of the main
// chunk, so apps that never mount a code editor never download it.
export const MonacoEditor = defineAsyncComponent(
	() => import('./MonacoEditor.vue')
)
export * from './types'
