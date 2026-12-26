import {describe, expect, it} from 'vitest'
import {ref} from 'vue'

import {useLazyModel} from './useLazyModel'

describe('useLazyModel', () => {
	it('writes through at once when not lazy', () => {
		const source = ref(1)
		const {model} = useLazyModel(source, () => false)
		model.value = 2
		expect(source.value).toBe(2)
	})

	it('holds the value back until commit when lazy, and shows it meanwhile', () => {
		const source = ref('P')
		const {model, commit} = useLazyModel(source, () => true)
		model.value = 'A'
		model.value = 'M'
		expect(source.value).toBe('P')
		expect(model.value).toBe('M')
		commit()
		expect(source.value).toBe('M')
	})

	it('drops a draft set back to the model, so later outside changes show', () => {
		const source = ref('M')
		const {model, commit} = useLazyModel(source, () => true)
		model.value = 'P'
		model.value = 'M'
		source.value = 'S'
		expect(model.value).toBe('S')
		commit()
		expect(source.value).toBe('S')
	})

	it('commits nothing when nothing was edited', () => {
		const source = ref(1)
		const {commit} = useLazyModel(source, () => true)
		let writes = 0
		const counted = {
			get value() {
				return source.value
			},
			set value(v: number) {
				writes++
				source.value = v
			},
		}
		useLazyModel(counted as any, () => true).commit()
		commit()
		expect(writes).toBe(0)
	})
})
