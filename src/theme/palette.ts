import Color from 'colorjs.io'

import {generateRadixScale, type RadixScale} from './radix'
import type {ColorMode} from './types'

/**
 * The hue palette: the eight accents of a base16 scheme, base08 to base0F, in
 * that order. It is the single source of truth for the UI's semantic colors
 * (error/warning/success/…), for what is told apart by hue, and for the code
 * editor's syntax highlighting. These are the defaults, seeded from Radix's
 * canonical step-9 hues so the scale generator reproduces clean, mutually
 * distinct families; a base16 scheme gives its own (see `skinOfBase16`).
 */
export const PALETTE = {
	red: '#e5484d', // base08
	orange: '#f76b15', // base09
	yellow: '#ffc53d', // base0A (amber)
	green: '#46a758', // base0B (grass)
	cyan: '#00a2c7', // base0C
	blue: '#3e63dd', // base0D
	purple: '#8e4ec6', // base0E
	brown: '#ad7f58', // base0F
} as const

export type PaletteHue = keyof typeof PALETTE

export type Palette = Readonly<Record<PaletteHue, string>>

/** Which hue of the palette each accent of a base16 scheme is. */
export const BASE16_HUES = {
	base08: 'red',
	base09: 'orange',
	base0A: 'yellow',
	base0B: 'green',
	base0C: 'cyan',
	base0D: 'blue',
	base0E: 'purple',
	base0F: 'brown',
} as const satisfies Record<string, PaletteHue>

const BASE16_KEYS = [
	'base00', 'base01', 'base02', 'base03', 'base04', 'base05', 'base06', 'base07',
	'base08', 'base09', 'base0A', 'base0B', 'base0C', 'base0D', 'base0E', 'base0F',
] as const

type Base16Key = (typeof BASE16_KEYS)[number]

/** A base16 scheme: eight tones from the background to the brightest text, and eight accents. */
export type Base16Scheme = Readonly<Record<Base16Key, string>> & {
	readonly scheme?: string
	readonly author?: string
}

/**
 * A base16 scheme out of what was read from a file of one, whose colors are written with or
 * without `#` and in either case. Null if it is not one: a color missing, or not a color.
 */
export function parseBase16(input: unknown): Base16Scheme | null {
	if (typeof input !== 'object' || input === null) return null
	const given = input as Record<string, unknown>
	// Newer files have the colors under `palette`, and the name as `name`.
	const colors = (typeof given.palette === 'object' && given.palette !== null ? given.palette : given) as Record<string, unknown>
	const scheme: Record<string, string> = {}
	for (const key of BASE16_KEYS) {
		const value = colors[key] ?? colors[key.toLowerCase()]
		if (typeof value !== 'string') return null
		const hex = value.trim().replace(/^#/, '').toLowerCase()
		if (!/^[0-9a-f]{6}$/.test(hex)) return null
		scheme[key] = `#${hex}`
	}
	const name = given.scheme ?? given.name
	return {
		...(scheme as Record<Base16Key, string>),
		...(typeof name === 'string' ? {scheme: name} : {}),
		...(typeof given.author === 'string' ? {author: given.author} : {}),
	}
}

/** What a skin is generated from: the seeds the UI's scales grow out of, and the hues. */
export interface SkinSeeds {
	colorMode: ColorMode
	background: string
	gray: string
	accent: string
	palette: Palette
	/**
	 * The hues are a scheme's, to be shown as they are: as text they are not made
	 * lighter or darker to read better, and none leans toward the accent.
	 */
	exactHues?: boolean
	/** The editor's text and comments, where a scheme says them itself. */
	foreground?: string
	comment?: string
	/**
	 * The twelve steps from the background to the text, and each as the text's color
	 * over the background, where a scheme has its own tones for them: they are then
	 * what the surfaces, the fields, the borders and the text are, as they are.
	 */
	grayScale?: Scale12
	grayScaleAlpha?: Scale12
}

/** The twelve steps of a scale. */
export type Scale12 = [string, string, string, string, string, string, string, string, string, string, string, string]

// Where each of the twelve steps of a gray scale is among a scheme's tones, base00
// to base05, by what the step is for: 1–2 backgrounds, 3–6 fields and what is
// pressed, 7–9 borders and what is faint, 10–12 text, quietest first. The steps
// for fields stay near base01: in many schemes base02 is already far from it.
const TONE_OF_STEP = [0, 0.5, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5, 3, 4, 5]

// How much of the text's color is over the background at each step, for borders
// and what else is drawn on top of anything.
const ALPHA_OF_STEP = [0.02, 0.04, 0.08, 0.12, 0.16, 0.2, 0.27, 0.36, 0.5, 0.6, 0.8, 0.95]

/** The gray scale of a skin out of a base16 scheme's own tones, with no gray made up for it. */
export function grayScaleOfBase16(scheme: Base16Scheme): {scale: Scale12; alpha: Scale12} {
	const tones = [scheme.base00, scheme.base01, scheme.base02, scheme.base03, scheme.base04, scheme.base05]
	const scale = TONE_OF_STEP.map(at => {
		const from = Math.min(Math.floor(at), tones.length - 2)
		return toHex(new Color(Color.mix(tones[from]!, tones[from + 1]!, at - from, {space: 'oklch'})))
	}) as Scale12
	const text = new Color(scheme.base05).to('srgb')
	const alpha = ALPHA_OF_STEP.map(a => {
		const over = text.clone()
		over.alpha = a
		return over.toString({format: 'hex', collapse: false})
	}) as Scale12
	return {scale, alpha}
}

/**
 * The seeds of a skin out of a base16 scheme: its background and whether that is dark, a gray
 * out of the middle of its tones, its blue as the accent, as it is in most that are made from
 * one, and its eight accents as the palette, each as it is.
 */
export function skinOfBase16(scheme: Base16Scheme): SkinSeeds {
	const lightness = (hex: string) => new Color(hex).to('oklch').coords[0]
	const gray = grayScaleOfBase16(scheme)
	return {
		exactHues: true,
		grayScale: gray.scale,
		grayScaleAlpha: gray.alpha,
		colorMode: lightness(scheme.base00) < lightness(scheme.base05) ? 'dark' : 'light',
		background: scheme.base00,
		gray: scheme.base04,
		accent: scheme.base0D,
		palette: Object.fromEntries(
			Object.entries(BASE16_HUES).map(([key, hue]) => [hue, scheme[key as Base16Key]])
		) as Record<PaletteHue, string>,
		foreground: scheme.base05,
		comment: scheme.base03,
	}
}

// --- Accent nudge (applied to the editor syntax only) ------------------------
// Pull a hue slightly toward the accent so the theme feels cohesive, without
// letting it leave its canonical band. The ±MAX_DEG clamp is what guarantees
// recognizability even when the accent sits on the opposite side of the wheel.
const NUDGE_T = 0.3 // fraction of the way toward the accent hue
const NUDGE_MAX_DEG = 24 // hard cap on the hue shift from the canonical seed
const CHROMA_MIX = 0.5 // pull vibrancy toward the accent's chroma
const CHROMA_FLOOR = 0.5 // never drop below this fraction of the seed's chroma

// --- Semantic colors -----------------------------------------------------------
// Radix's vividness and Material's harmony. Each color keeps the palette's own
// lightness and chroma, so amber stays bright and red stays saturated, and only its
// hue reacts to the accent, in OKLCH, within a narrow band so it keeps its meaning:
// - Harmonize: lean slightly toward the accent (Material's "harmonize").
// - Separate: if that leaves it too close to the accent, move away, so an error
//   doesn't read as the primary color.
// A grey accent has no hue to react to; it fades out by the accent's chroma.
const HARMONY_RATIO = 0.15 // fraction of the hue distance to lean
const HARMONY_MAX_DEG = 8 // however far apart the two are
const SEPARATION_DEG = 24 // the closest a semantic hue gets to the accent's
const SEMANTIC_MAX_SHIFT_DEG = 20 // hard cap from the palette hue, so red stays red
const ACCENT_CHROMA_FULL = 0.05 // the accent's hue counts fully from this chroma
const MIN_CONTRAST = 4.5 // these are read as text, too

/** Signed shortest distance from hue `a` to hue `b`, in degrees. */
function hueDelta(a: number, b: number) {
	return ((b - a + 540) % 360) - 180
}

/** A palette hue as it reacts to the accent. */
export function semanticHue(seedHue: number, accentHue: number, accentChroma: number) {
	if (Number.isNaN(accentHue) || accentHue === null) return seedHue
	const weight = Math.min(accentChroma / ACCENT_CHROMA_FULL, 1)

	const toAccent = hueDelta(seedHue, accentHue)
	const lean = clamp(toAccent * HARMONY_RATIO, -HARMONY_MAX_DEG, HARMONY_MAX_DEG)

	// What's left between them after leaning, and how much further to get clear.
	const apart = Math.abs(toAccent - lean)
	const away = toAccent === 0 ? 1 : -Math.sign(toAccent)
	const shift = apart < SEPARATION_DEG ? lean + away * (SEPARATION_DEG - apart) : lean

	const capped = clamp(shift * weight, -SEMANTIC_MAX_SHIFT_DEG, SEMANTIC_MAX_SHIFT_DEG)
	return ((seedHue + capped) % 360 + 360) % 360
}

// Lean a seed hue toward the accent hue along the shorter arc, bounded so it
// can't leave its canonical band. Returns the seed hue unchanged when either is
// achromatic.
function nudgedHue(seedHue: number, accentHue: number): number {
	if (Number.isNaN(seedHue) || Number.isNaN(accentHue)) return seedHue
	const delta = ((accentHue - seedHue + 540) % 360) - 180
	const shifted = clamp(
		seedHue + delta * NUDGE_T,
		seedHue - NUDGE_MAX_DEG,
		seedHue + NUDGE_MAX_DEG
	)
	return ((shifted % 360) + 360) % 360
}

// Full hue + chroma nudge of a seed (lightness stays). Used to build the themed
// palette the editor syntax draws from.
function nudgeTowardAccent(seedHex: string, accentHex: string): string {
	const seed = new Color(seedHex).to('oklch')
	const accent = new Color(accentHex).to('oklch')

	const [sl, sc, sh] = seed.coords
	const ac = accent.coords[1]
	const ah = accent.coords[2]

	if (Number.isNaN(sh) || Number.isNaN(ah)) return seedHex

	// Track the accent's vibrancy, but keep a floor so a muted accent can't wash
	// the hue out entirely.
	const chroma = Math.max(sc + (ac - sc) * CHROMA_MIX, sc * CHROMA_FLOOR)

	return new Color('oklch', [sl, chroma, nudgedHue(sh, ah)])
		.to('srgb')
		.toString({format: 'hex'})
}

function clamp(n: number, min: number, max: number) {
	return Math.max(min, Math.min(max, n))
}

// Step role within a Radix scale used by the editor theme.
const TEXT = 10 // step 11 — readable token text on the background

export interface SemanticColors {
	colorError: string
	colorErrorSoft: string
	/** Text and icons on a colorError fill. */
	colorOnError: string
	colorWarning: string
	colorWarningSoft: string
	/** Text and icons on a colorWarning fill (yellow is light, so dark text). */
	colorOnWarning: string
	colorSuccess: string
	colorSuccessSoft: string
	/**
	 * Recording indicator: the canonical red, at its own full intensity.
	 */
	colorRec: string
	colorInfo: string
	colorInfoSoft: string
	/** Back-compat alias used by older call sites; == success. */
	colorAffirmative: string
}

function toHex(color: Color) {
	return color.to('srgb').toGamut({space: 'srgb'}).toString({format: 'hex', collapse: false})
}

function semanticColor(seedHex: string, accentHex: string, background: string): string {
	const [seedL, seedC, seedH] = new Color(seedHex).to('oklch').coords
	const [, accentC, accentH] = new Color(accentHex).to('oklch').coords
	const hue = semanticHue(seedH, accentH, accentC)

	// Readable on the background: move the lightness away from it only as far as
	// that takes. The blue lifts on dark; the amber drops on white.
	const step = new Color(background).to('oklch').coords[0] < 0.5 ? 0.01 : -0.01
	let lightness = seedL
	let hex = toHex(new Color('oklch', [lightness, seedC, hue]))
	while (
		new Color(hex).contrast(new Color(background), 'WCAG21') < MIN_CONTRAST &&
		lightness > 0.2 &&
		lightness < 0.95
	) {
		lightness += step
		hex = toHex(new Color('oklch', [lightness, seedC, hue]))
	}
	return hex
}

/** A soft tinted background: the color blended toward the background. */
function softTint(background: string, color: string): string {
	return new Color(Color.mix(background, color, 0.15, {space: 'oklch'}))
		.to('srgb')
		.toString({format: 'hex'})
}

// Step roles within a Radix scale, for what is told apart by hue.
const SUBTLE = 2 // step 3 — a tinted background
const MUTED = 6 // step 7 — a border, or a fill that stays quiet
const SOLID = 8 // step 9 — the hue itself, as a fill

type HueName = Capitalize<PaletteHue>

/**
 * Each hue in four tones: as text on the background, as a tinted background behind
 * something (`Subtle`), as a border or a quiet fill (`Muted`), and as the fill
 * itself (`Solid`).
 */
export type HueColors = {
	[K in `colorHue${HueName}${'' | 'Subtle' | 'Muted' | 'Solid'}`]: string
}

/**
 * Each hue, for what is told apart by color and is neither right nor wrong, as a
 * kind of value is. Not nudged toward the accent, so that each stays what it is.
 */
export function buildHueColors({
	appearance,
	background,
	palette = PALETTE,
	exact = false,
}: {
	appearance: ColorMode
	background: string
	palette?: Palette
	/** As text and as a fill, each hue is the palette's own color, as a scheme has it. */
	exact?: boolean
}): HueColors {
	const scales = paletteScales(palette, appearance, background)
	const colors: Record<string, string> = {}
	for (const hue of Object.keys(PALETTE) as PaletteHue[]) {
		const name = `colorHue${hue[0]!.toUpperCase()}${hue.slice(1)}`
		const {scale} = scales[hue]
		colors[name] = exact ? palette[hue] : scale[TEXT]!
		colors[`${name}Subtle`] = scale[SUBTLE]!
		colors[`${name}Muted`] = scale[MUTED]!
		colors[`${name}Solid`] = exact ? palette[hue] : scale[SOLID]!
	}
	return colors as HueColors
}

export function buildSemanticColors({
	background,
	accent,
	palette = PALETTE,
	exact = false,
}: {
	background: string
	accent: string
	palette?: Palette
	/** Each is the palette's own color, as a scheme has it, whatever the accent is. */
	exact?: boolean
}): SemanticColors {
	const color = (seed: string) => (exact ? seed : semanticColor(seed, accent, background))

	const error = color(palette.red)
	const warning = color(palette.yellow)
	const success = color(palette.green)
	const info = color(palette.blue)

	return {
		colorError: error,
		colorErrorSoft: softTint(background, error),
		colorOnError: '#ffffff',
		colorWarning: warning,
		colorWarningSoft: softTint(background, warning),
		colorOnWarning: '#1a1a1a',
		colorSuccess: success,
		colorSuccessSoft: softTint(background, success),
		colorRec: palette.red, // canonical, never accent-nudged
		colorInfo: info,
		colorInfoSoft: softTint(background, info),
		colorAffirmative: success,
	}
}

/**
 * The themed palette (hue + chroma nudged) fit to full 12-step scales — used by
 * the editor syntax theme, which needs readable text steps per token.
 */
export function nudgePalette(accent: string): Record<PaletteHue, string> {
	return Object.fromEntries(
		Object.entries(PALETTE).map(([name, seed]) => [
			name,
			nudgeTowardAccent(seed, accent),
		])
	) as Record<PaletteHue, string>
}

export function paletteScales(
	palette: Palette,
	appearance: ColorMode,
	background: string
): Record<PaletteHue, RadixScale> {
	return Object.fromEntries(
		Object.entries(palette).map(([name, seed]) => [
			name,
			generateRadixScale({appearance, background, seed}),
		])
	) as Record<PaletteHue, RadixScale>
}

// --- Monaco editor theme ----------------------------------------------------

export interface MonacoThemeData {
	base: 'vs' | 'vs-dark'
	inherit: boolean
	rules: {token: string; foreground?: string; fontStyle?: string}[]
	colors: Record<string, string>
}

// colorjs.io collapses #112233 → #123 and #111111 → #111, but Monaco's theme
// parser rejects 3/4-digit hex (in both `colors` and token `rules`) — it wants
// the full 6/8-digit form. Expand back before handing colors to Monaco.
function toFullHex(hex: string): string {
	const h = hex.replace('#', '')
	const full =
		h.length === 3 || h.length === 4
			? h
					.split('')
					.map(c => c + c)
					.join('')
			: h
	return '#' + full
}

const noHash = (hex: string) => toFullHex(hex).slice(1)

export function buildMonacoTheme({
	appearance,
	background,
	accent,
	foreground,
	comment,
	cursor,
	selection,
	palette = PALETTE,
	exact = false,
}: {
	appearance: ColorMode
	background: string
	/** The hues, which are the default ones unless a scheme gave its own. */
	palette?: Palette
	/** Each token is the palette's own color, as a scheme has it, and not a tone made of it. */
	exact?: boolean
	/** UI accent — the palette is nudged toward it, like the semantic colors. */
	accent: string
	/** Editor default text (typically gray step 12). */
	foreground: string
	/** Comments / line numbers (typically gray step 10–11). */
	comment: string
	/** Caret color (the UI accent). */
	cursor: string
	/** Selection highlight (the soft accent). */
	selection: string
}): MonacoThemeData {
	// Syntax keeps the palette's own hues: nudged toward a strong accent, an orange
	// on its way round to blue turns into a red, which reads as something wrong.
	void accent
	const s = paletteScales(palette, appearance, background)
	const of = (hue: PaletteHue) => noHash(exact ? palette[hue] : s[hue].scale[TEXT])

	const red = of('red')
	const orange = of('orange')
	const yellow = of('yellow')
	const green = of('green')
	const cyan = of('cyan')
	const blue = of('blue')
	const purple = of('purple')
	const brown = of('brown')

	const fg = noHash(foreground)
	const muted = noHash(comment)

	return {
		base: appearance === 'dark' ? 'vs-dark' : 'vs',
		inherit: false,
		// base16's styling conventions: base08 variables and tags, base09 numbers
		// and constants, base0A types, base0B strings, base0C escapes and regular
		// expressions, base0D functions, base0E keywords. One departure: `true`,
		// `false` and the like take base0F rather than base09, so that a boolean
		// is told from a number by its color wherever a kind of value has one.
		rules: [
			{token: '', foreground: fg},
			{token: 'comment', foreground: muted, fontStyle: 'italic'},
			{token: 'keyword', foreground: purple},
			{token: 'storage', foreground: purple},
			{token: 'string', foreground: green},
			{token: 'string.escape', foreground: cyan},
			{token: 'regexp', foreground: cyan},
			{token: 'number', foreground: orange},
			{token: 'constant', foreground: orange},
			{token: 'constant.language', foreground: brown},
			{token: 'type', foreground: yellow},
			{token: 'type.identifier', foreground: yellow},
			{token: 'attribute.name', foreground: yellow},
			{token: 'function', foreground: blue},
			{token: 'variable', foreground: red},
			{token: 'variable.predefined', foreground: red},
			{token: 'tag', foreground: red},
			{token: 'delimiter', foreground: fg},
			{token: 'operator', foreground: fg},
			{token: 'invalid', foreground: red},
		],
		colors: {
			'editor.background': toFullHex(background),
			'editor.foreground': toFullHex(foreground),
			'editorCursor.foreground': toFullHex(cursor),
			'editor.selectionBackground': toFullHex(selection),
			'editorLineNumber.foreground': toFullHex(comment),
			'editor.lineHighlightBackground': '#00000000',
		},
	}
}
