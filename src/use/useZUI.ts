import {Keyboard, Pointer} from '@qnu/io'
import {gate} from '@qnu/io/operators'
import {mat2d, vec2} from 'linearly'
import {map, merge, startWith, withLatestFrom} from 'rxjs'
import {type Ref} from 'vue'

import {useIO} from './useIO'

export function useZUI(
	element: Ref<HTMLElement | null>,
	onTransform: (delta: mat2d) => void
) {
	useIO(element, (element, scope) => {
		const position = Pointer.position(element, {coordinate: 'offset'})
		const scroll = Pointer.scroll(element, {
			preventDefault: true,
			stopPropagation: true,
		})
		const altPressed = Keyboard.pressed('option')

		// Keeps the events of a left press coming here, wherever it goes.
		scope.add(
			Pointer.pressed(element, {
				button: 'left',
				pointerCapture: true,
			}).subscribe()
		)

		// Pan
		const panByDrag = Pointer.drag(element, {
			button: 'middle',
			pointerCapture: true,
		}).pipe(map(dd => dd.delta))

		const panByScroll = scroll.pipe(
			gate(altPressed, {invert: true}),
			map(vec2.negate)
		)

		scope.add(
			merge(panByDrag, panByScroll)
				.pipe(map(delta => mat2d.fromTranslation(delta)))
				.subscribe(onTransform)
		)

		// Zoom, around where the pointer is
		const zoomByScroll = scroll.pipe(
			gate(altPressed),
			map(([, y]) => -y)
		)
		const zoomByPinch = Pointer.pinch(element).pipe(map(v => -2 * v))

		scope.add(
			merge(zoomByScroll, zoomByPinch)
				.pipe(
					withLatestFrom(position.pipe(startWith(vec2.zero))),
					map(([delta, origin]) =>
						mat2d.fromScaling(vec2.of(1.003 ** delta), origin)
					)
				)
				.subscribe(onTransform)
		)
	})
}
