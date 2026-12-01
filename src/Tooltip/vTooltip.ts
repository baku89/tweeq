import type {IconSequence} from 'bndr-js'
import type {Directive} from 'vue'

import type {Placement} from '../Popover/types'
import {
	clearTooltipAnchor,
	closeTooltip,
	hideTooltip,
	setTooltipAnchor,
	showTooltip,
	type TooltipActions,
	type TooltipContent,
	updateTooltip,
} from './tooltip'

// `v-tooltip="'text'"`, `v-tooltip="{content, html}"`, or the structured
// `v-tooltip="{title, description}"` (bold title + muted description — use this
// instead of an em-dash "Title — subtext" string).
//
// `shortcut` shows the keys that do the same, beside the text, as a menu does.
//
// `actions` (with `html` content) makes parts of the tooltip clickable: an
// element with `data-tooltip-action="name"` runs `actions.name` on click, and
// the tooltip stays open while the pointer is over it.
//
// `placement` picks the side it opens on (default `top`) — e.g. `right` for a
// column of icons, where a tooltip above would cover the neighbouring one.
export type TooltipValue =
	| string
	| {
			content?: string
			html?: boolean
			title?: string
			description?: string
			/** An icon before the title. */
			icon?: string
			shortcut?: IconSequence
			actions?: TooltipActions
			placement?: Placement
	  }
	| undefined
	| null

function parse(value: TooltipValue): TooltipContent {
	if (typeof value === 'string') {
		return {
			content: value,
			html: false,
			title: '',
			description: '',
			icon: '',
			shortcut: null,
			actions: null,
			placement: 'top',
		}
	}
	const actions = value?.actions
	return {
		content: value?.content ?? '',
		html: value?.html ?? false,
		title: value?.title ?? '',
		description: value?.description ?? '',
		icon: value?.icon ?? '',
		shortcut: value?.shortcut ?? null,
		actions: actions && Object.keys(actions).length > 0 ? actions : null,
		placement: value?.placement ?? 'top',
	}
}

// Whether a parsed payload carries anything renderable.
function isEmpty(c: TooltipContent) {
	return !c.content && !c.title && !c.description
}

interface Record {
	value: TooltipValue
	enter: (event: Event) => void
	leave: () => void
	/** Along a shape, it goes with the pointer to the place on the shape nearest it. */
	move: (event: Event) => void
	/** What the tooltip is anchored to: the element, or what stands in for it. */
	anchor: HTMLElement
	/** What stands in for the element, once it has needed one. */
	proxy: HTMLElement | null
}

const records = new WeakMap<HTMLElement, Record>()

// CSS anchor positioning goes by where an element is laid out, and knows nothing
// of a transform on it or on what it is in (a canvas that pans and zooms), nor of
// a shape inside an `<svg>`, which is no box to anchor to. Either would have the
// tooltip open away from what it is of.
function needsProxy(el: Element): boolean {
	if (el instanceof SVGElement && !(el instanceof SVGSVGElement)) return true
	for (let at: Element | null = el; at !== null; at = at.parentElement) {
		const {transform, translate, scale, rotate} = getComputedStyle(at)
		if (transform !== 'none' || translate !== 'none' || scale !== 'none' || rotate !== 'none') return true
	}
	return false
}

// An element that stands where another is seen to be, for a tooltip to anchor to.
// A shape in an `<svg>` may be long and thin, as a wire is, so the tooltip opens
// at the pointer on it rather than at the middle of its box.
function placeProxy(record: Record, el: Element, event: Event): HTMLElement {
	const proxy = (record.proxy ??= document.body.appendChild(document.createElement('div')))
	const box = el.getBoundingClientRect()
	const atPointer = el instanceof SVGElement && event instanceof MouseEvent
	// On the shape itself, where the pointer is nearest it: not off to the side of a line as far as
	// the pointer is, which is within reach of it and not on it.
	const [x, y] =
		atPointer && el instanceof SVGGeometryElement
			? nearestOn(el, event.clientX, event.clientY)
			: atPointer
				? [event.clientX, event.clientY]
				: [0, 0]
	const [left, top, width, height] = atPointer
		? [x, y - 4, 0, 8]
		: [box.left, box.top, box.width, box.height]
	Object.assign(proxy.style, {
		position: 'fixed',
		left: `${left}px`,
		top: `${top}px`,
		width: `${width}px`,
		height: `${height}px`,
		pointerEvents: 'none',
	})
	return proxy
}

/** How many places along a shape are tried first, for the one nearest a point. */
const NEAREST_SAMPLES = 48

/** The place on a shape, on screen, that is nearest a point on screen. */
function nearestOn(el: SVGGeometryElement, x: number, y: number): [number, number] {
	const onScreen = el.getScreenCTM()
	const total = el.getTotalLength()
	if (onScreen === null || !(total > 0)) return [x, y]
	const at = (length: number): [number, number] => {
		const {x: px, y: py} = el.getPointAtLength(length)
		return [
			onScreen.a * px + onScreen.c * py + onScreen.e,
			onScreen.b * px + onScreen.d * py + onScreen.f,
		]
	}
	const away = (length: number): number => {
		const [px, py] = at(length)
		return Math.hypot(px - x, py - y)
	}
	// The nearest of places spread along it, and then nearer and nearer either side of that.
	let best = 0
	let least = Infinity
	for (let i = 0; i <= NEAREST_SAMPLES; i++) {
		const length = (total * i) / NEAREST_SAMPLES
		const distance = away(length)
		if (distance < least) [best, least] = [length, distance]
	}
	for (let step = total / NEAREST_SAMPLES / 2; step > 0.25; step /= 2) {
		for (const length of [Math.max(0, best - step), Math.min(total, best + step)]) {
			const distance = away(length)
			if (distance < least) [best, least] = [length, distance]
		}
	}
	return at(best)
}

export const vTooltip: Directive<HTMLElement, TooltipValue> = {
	mounted(el, binding) {
		const record: Record = {
			value: binding.value,
			anchor: el,
			proxy: null,
			enter: event => {
				const content = parse(record.value)
				if (isEmpty(content)) return
				record.anchor = needsProxy(el) ? placeProxy(record, el, event) : el
				// Register the anchor now, before the show delay, so CSS anchor()
				// is resolved by the time the tooltip appears (no first-frame flash
				// at the viewport corner). It stays put until another element takes
				// over, so the popover remains anchored while it closes.
				setTooltipAnchor(record.anchor)
				showTooltip(record.anchor, content)
			},
			leave: () => hideTooltip(record.anchor),
			move: event => {
				if (record.proxy !== null && record.anchor === record.proxy && el instanceof SVGGeometryElement) {
					placeProxy(record, el, event)
				}
			},
		}
		el.addEventListener('mouseenter', record.enter)
		el.addEventListener('mouseleave', record.leave)
		el.addEventListener('mousemove', record.move)
		el.addEventListener('focus', record.enter)
		el.addEventListener('blur', record.leave)
		records.set(el, record)
	},
	updated(el, binding) {
		const record = records.get(el)
		if (!record) return
		record.value = binding.value
		updateTooltip(record.anchor, parse(binding.value))
	},
	unmounted(el) {
		const record = records.get(el)
		if (record) {
			el.removeEventListener('mouseenter', record.enter)
			el.removeEventListener('mouseleave', record.leave)
			el.removeEventListener('mousemove', record.move)
			el.removeEventListener('focus', record.enter)
			el.removeEventListener('blur', record.leave)
			records.delete(el)
			clearTooltipAnchor(record.anchor)
			closeTooltip(record.anchor)
			record.proxy?.remove()
		}
		clearTooltipAnchor(el)
		closeTooltip(el)
	},
}
