import {defineStore} from 'pinia'

import {useAppConfigStore} from '../stores/appConfig'
import {type TimeFormat} from './types'

export const useInputTimeContext = defineStore('tq.inputTime', () => {
	// Persisted app-wide so the choice survives reloads. Defaults to plain frame
	// numbers; toggle to SMPTE timecode from the input itself.
	const config = useAppConfigStore().group('inputTime')
	const format = config.ref<TimeFormat>('format', 'frames')

	return {format}
})

/**
 * The whole number of frames a second is counted by on a timecode: 30 for 29.97, 24 for 23.976,
 * and the rate itself where it is a whole number.
 */
export function nominalRate(frameRate: number): number {
	return Math.max(1, Math.ceil(frameRate - 1e-9))
}

/**
 * Whether a timecode at this rate can leave out names to stay near the clock: a rate of
 * television counted by thirties, as 29.97 and 59.94 are.
 */
export function dropsFrames(frameRate: number): boolean {
	const counted = nominalRate(frameRate)
	return counted % 30 === 0 && Math.abs(frameRate - (counted * 1000) / 1001) < 0.006
}

/** How many names a drop frame timecode leaves out of each minute but every tenth. */
const droppedIn = (counted: number): number => counted / 15

export function formatTimecode(frames: number, frameRate: number, dropFrame = false) {
	let sign = ''

	if (frames < 0) {
		sign = '-'
		frames = -frames
	}

	const fps = nominalRate(frameRate)
	const drops = dropFrame && dropsFrames(frameRate)

	if (drops) {
		const dropped = droppedIn(fps)
		const inMinute = fps * 60 - dropped
		const inTen = fps * 600 - dropped * 9
		const [tens, within] = [Math.floor(frames / inTen), frames % inTen]
		// The first minute of each ten has all of its names
		frames +=
			dropped * 9 * tens +
			(within >= fps * 60 ? dropped * (1 + Math.floor((within - fps * 60) / inMinute)) : 0)
	}

	const h = Math.floor(frames / (fps * 3600))
	const m = Math.floor((frames % (fps * 3600)) / (fps * 60))
	const s = Math.floor((frames % (fps * 60)) / fps)
	const f = frames % fps
	const last = (drops ? ';' : ':') + pad(f)

	if (h > 0) {
		return sign + [h, pad(m), pad(s)].join(':') + last
	} else {
		return sign + [pad(m), pad(s)].join(':') + last
	}

	function pad(n: number) {
		return n.toString().padStart(2, '0')
	}
}

export function replaceTimecodeWithFrames(
	expr: string,
	frameRate: number
): string {
	// Timecode, with `;` before the frames for one that drops them
	expr = expr.replaceAll(/([0-9+\-.]+:)*[0-9+\-.]+[:;][0-9+\-.]+/gi, (match: string) => {
		return parseTimecode(match, frameRate)?.toString() ?? '0'
	})

	// Frames
	expr = expr.replaceAll(/[0-9+\-.]+f(rames?)?/gi, (match: string) => {
		return parseTimecode(match, frameRate)?.toString() ?? '0'
	})

	// Seconds
	expr = expr.replaceAll(/[0-9+\-.]+s(ec(ond)?s?)?/gi, (match: string) => {
		return parseTimecode(match, frameRate)?.toString() ?? '0'
	})

	// Minutes
	expr = expr.replaceAll(/[0-9+\-.]+m(in(ute)?s?)?/gi, (match: string) => {
		return parseTimecode(match, frameRate)?.toString() ?? '0'
	})

	// Hours
	expr = expr.replaceAll(/[0-9+\-.]+h((ou)?r)?s?/gi, (match: string) => {
		return parseTimecode(match, frameRate)?.toString() ?? '0'
	})

	return expr
}

export function parseTimecode(timecode: string, frameRate: number) {
	timecode = timecode.trim().toLowerCase()

	let sign = 1
	if (timecode.startsWith('-')) {
		sign = -1
		timecode = timecode.slice(1)
	}

	if (/[:;]/.test(timecode)) {
		const fps = nominalRate(frameRate)
		const drops = timecode.includes(';') && dropsFrames(frameRate)
		const digits = timecode.split(/[:;]/).map(Number).reverse()

		let frames = 0

		for (let i = 0; i < digits.length; i++) {
			const multiplier = i === 0 ? 1 : i === 1 ? fps : fps * Math.pow(60, i - 1)
			frames += digits[i]! * multiplier
		}

		if (drops) {
			// The names left out of the minutes gone by are of no frames
			const minutes = (digits[2] ?? 0) + (digits[3] ?? 0) * 60
			frames -= droppedIn(fps) * (minutes - Math.floor(minutes / 10))
		}

		return sign * frames
	}

	// Matches with "s", "sec", "secs", "second", "seconds"
	if (/[0-9+\-.]s(ec(ond)?s?)?$/.test(timecode)) {
		const seconds = parseFloat(timecode)
		return isNaN(seconds) ? null : sign * Math.round(seconds * frameRate)
	}

	// Matches with "m", "min", "mins", "minute", "minutes"
	if (/[0-9+\-.]m(in(ute)?s?)?$/.test(timecode)) {
		const minutes = parseFloat(timecode)
		return isNaN(minutes) ? null : sign * Math.round(minutes * frameRate * 60)
	}

	// Matches with "h", "hr", "hrs", "hour", "hours"
	if (/[0-9+\-.]h((ou)?r)?s?$/.test(timecode)) {
		const hours = parseFloat(timecode)
		return isNaN(hours) ? null : sign * Math.round(hours * frameRate * 3600)
	}

	const frames = parseInt(timecode)

	return isNaN(frames) ? null : sign * frames
}
