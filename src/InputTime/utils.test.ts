import {describe, expect, it} from 'vitest'

import {parseTimecode, replaceTimecodeWithFrames} from './utils'

describe('replaceTimecodeWithFrames', () => {
	it('should replace timecode with frames', () => {
		const f = replaceTimecodeWithFrames
		expect(f('00:24 + 1:00', 24)).toBe('24 + 24')
		expect(f('{10f}', 24)).toBe('{10}')
		expect(f(' (20SEC) + 3min * 1:00 ', 24)).toBe(' (480) + 4320 * 24 ')
		expect(f('hr(1.5h)\n10s', 24)).toBe('hr(129600)\n240')
	})
})

describe('parseTimecode', () => {
	it('should parse timecode split by colon', () => {
		expect(parseTimecode('00:00:00', 24)).toBe(0)
		expect(parseTimecode('00:00:00', 30)).toBe(0)
		expect(parseTimecode('1:00', 24)).toBe(24)
		expect(parseTimecode('1:00', 30)).toBe(30)
		expect(parseTimecode('1:00:00', 60)).toBe(60 * 60)
		expect(parseTimecode('120:00', 60)).toBe(60 * 120)
	})

	it('should parse digits with unit', () => {
		expect(parseTimecode('100f', 24)).toBe(100)
		expect(parseTimecode('100F', 24)).toBe(100)
		expect(parseTimecode('100Frames', 24)).toBe(100)

		expect(parseTimecode('5s', 30)).toBe(150)
		expect(parseTimecode('5sec', 30)).toBe(150)
		expect(parseTimecode('5secs', 30)).toBe(150)
		expect(parseTimecode('5second', 30)).toBe(150)
		expect(parseTimecode('5seconds', 30)).toBe(150)

		expect(parseTimecode('10m', 30)).toBe(18000)
		expect(parseTimecode('10min', 30)).toBe(18000)
		expect(parseTimecode('10mins', 30)).toBe(18000)
		expect(parseTimecode('10minutes', 30)).toBe(18000)

		expect(parseTimecode('10h', 30)).toBe(1080000)
		expect(parseTimecode('10hr', 30)).toBe(1080000)
		expect(parseTimecode('10hrs', 30)).toBe(1080000)
		expect(parseTimecode('10hour', 30)).toBe(1080000)
		expect(parseTimecode('10hours', 30)).toBe(1080000)
	})

	it('should parse negative timecode', () => {
		expect(parseTimecode('-00:01:12', 24)).toBe(-36)

		expect(parseTimecode('-100f', 24)).toBe(-100)
		expect(parseTimecode('-100F', 24)).toBe(-100)
		expect(parseTimecode('-100Frames', 24)).toBe(-100)
	})
})

describe('a rate that is not a whole number', () => {
	it('is counted by the whole number above it', async () => {
		const {formatTimecode, nominalRate} = await import('./utils')
		expect(nominalRate(29.97)).toBe(30)
		expect(nominalRate(23.976)).toBe(24)
		expect(nominalRate(24)).toBe(24)
		expect(formatTimecode(1800, 29.97)).toBe('01:00:00')
		expect(parseTimecode('1:00:00', 29.97)).toBe(1800)
		expect(replaceTimecodeWithFrames('1:00 + 1', 30)).toBe('30 + 1')
	})

	it('leaves out names to stay near the clock, where it is asked to and can', async () => {
		const {dropsFrames, formatTimecode} = await import('./utils')
		expect(dropsFrames(29.97)).toBe(true)
		expect(dropsFrames(59.94)).toBe(true)
		expect(dropsFrames(23.976)).toBe(false)
		expect(dropsFrames(30)).toBe(false)
		expect(formatTimecode(1799, 29.97, true)).toBe('00:59;29')
		expect(formatTimecode(1800, 29.97, true)).toBe('01:00;02')
		expect(formatTimecode(17982, 29.97, true)).toBe('10:00;00')
		expect(formatTimecode(107892, 29.97, true)).toBe('1:00:00;00')
		expect(formatTimecode(1800, 30, true)).toBe('01:00:00')
		for (let frame = 0; frame < 40000; frame += 13) {
			expect(parseTimecode(formatTimecode(frame, 29.97, true), 29.97)).toBe(frame)
			expect(parseTimecode(formatTimecode(frame, 59.94, true), 59.94)).toBe(frame)
		}
		expect(replaceTimecodeWithFrames('01:00;02', 29.97)).toBe('1800')
	})
})
