import {
	type MaybeElement,
	type MaybeElementRef,
	unrefElement,
	type UnRefElementReturn,
} from '@vueuse/core'
import {Subscription} from 'rxjs'
import {onBeforeUnmount, onMounted} from 'vue'

/**
 * Runs `fn` with the element once it is mounted. What is added to `scope` is
 * unsubscribed from when the component goes.
 */
export function useIO<T extends MaybeElement>(
	$element: MaybeElementRef<T>,
	fn: (
		$element: NonNullable<UnRefElementReturn<T>>,
		scope: Subscription
	) => void
) {
	const scope = new Subscription()

	onMounted(() => {
		const $el = unrefElement($element)
		if ($el) fn($el, scope)
	})

	onBeforeUnmount(() => scope.unsubscribe())
}
