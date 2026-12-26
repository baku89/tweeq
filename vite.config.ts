/// <reference types="vitest/config" />
import vue from '@vitejs/plugin-vue'
import {existsSync, readFileSync} from 'fs'
import {resolve} from 'path'
import {defineConfig} from 'vite'
import cssInjectedByJs from 'vite-plugin-css-injected-by-js'
import dts from 'vite-plugin-dts'
import glsl from 'vite-plugin-glsl'

const curve = resolve(__dirname, '../curve/src')

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8'))

// Two library builds:
//
// - default: lib/index.es.js, for apps with a bundler. Vue and every dependency
//   stay external, so the app's bundler shares them. Vue and Pinia are peer
//   dependencies: the app and Tweeq must use the same copy of each.
// - `--mode browser`: lib/browser/tweeq.js, for pages without a build step.
//   Everything but Vue is inside; load Vue through an import map.
//
// Both inject their CSS from JavaScript, so there is no stylesheet to link.
export default defineConfig(({mode}) => {
	const browser = mode === 'browser'

	const deps = Object.keys({...pkg.dependencies, ...pkg.peerDependencies})
	const isDependency = (id: string) =>
		deps.some(dep => id === dep || id.startsWith(dep + '/'))

	return {
		plugins: [
			glsl(),
			vue(),
			cssInjectedByJs({relativeCSSInjection: true}),
			...(browser ? [] : [dts({tsconfigPath: './tsconfig.build.json'})]),
		],
		publicDir: mode === 'development' ? undefined : false,
		resolve: {
			// @qnu/curve is used from source where it is checked out beside this.
			alias: existsSync(curve)
				? [{find: /^@qnu\/curve(\/.*)?$/, replacement: `${curve}$1`}]
				: [],
		},
		build: {
			lib: {
				entry: resolve(__dirname, browser ? 'src/browser.ts' : 'src/index.ts'),
				formats: ['es'],
				fileName: () => (browser ? 'tweeq.js' : 'index.es.js'),
			},
			outDir: browser ? 'lib/browser' : 'lib',
			emptyOutDir: !browser,
			cssCodeSplit: true,
			rollupOptions: {
				external: id => (browser ? id === 'vue' : isDependency(id)),
			},
		},
		test: {
			server: {
				deps: {
					// Its ES build imports without extensions, which Node does not
					// resolve: let vitest transform it as it does the sources.
					inline: ['@qnu/curve'],
				},
			},
		},
		ssr: {
			noExternal: ['@baku89/pave'],
			external: ['paper', 'paper-jsdom-canvas'],
		},
		define: {
			// This is needed to make the PromiseQueue class available in the browser.
			'process.env.PROMISE_QUEUE_COVERAGE': false,
			// A page without a bundler has no `process`.
			...(browser ? {'process.env.NODE_ENV': JSON.stringify('production')} : {}),
		},
	}
})
