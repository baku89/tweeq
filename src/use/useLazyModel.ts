import {
	computed,
	type Ref,
	type ShallowRef,
	shallowRef,
	type WritableComputedRef,
} from 'vue'

/**
 * What an input edits, for one that may hold its value back until it is confirmed (the `lazy`
 * prop). While lazy, what is set goes into a draft that the input shows as its value, and only
 * `commit()`, which the input calls just before it emits `confirm` (a drag let go, a typed value
 * entered, an option clicked), writes it to the model. Otherwise everything set goes to the
 * model at once, as before.
 *
 * A draft set back to what the model is gives way to the model again, so that an edit undone
 * (Esc on an open list) leaves nothing behind to hide what the model later becomes.
 */
export function useLazyModel<T>(
	model: Ref<T>,
	lazy: () => boolean | undefined
): {model: WritableComputedRef<T>; commit: () => void} {
	const draft: ShallowRef<{value: T} | null> = shallowRef(null)

	const value = computed<T>({
		get: () => (draft.value ? draft.value.value : model.value),
		set: v => {
			if (!lazy()) {
				draft.value = null
				model.value = v
			} else if (Object.is(v, model.value)) {
				draft.value = null
			} else {
				draft.value = {value: v}
			}
		},
	})

	function commit() {
		const d = draft.value
		if (!d) return
		draft.value = null
		if (!Object.is(d.value, model.value)) model.value = d.value
	}

	return {model: value, commit}
}
