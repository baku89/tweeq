import {type Base16Scheme, parseBase16} from './palette'

/**
 * A base16 scheme out of the text of its file: JSON, or the YAML they are most
 * often kept as, of which only `key: "value"` lines are read. Null if it is not one.
 */
export function parseBase16Text(text: string): Base16Scheme | null {
	const written = text.trim()
	if (written === '') return null
	try {
		return parseBase16(JSON.parse(written))
	} catch {
		// Not JSON: read it as YAML below
	}
	const found: Record<string, string> = {}
	for (const line of written.split('\n')) {
		const said = /^\s*([A-Za-z0-9_]+)\s*:\s*["']?([^"'#\n]*|#[0-9a-fA-F]{6})["']?\s*(?:#.*)?$/.exec(line)
		if (said === null) continue
		const [, key, value] = said
		if (value!.trim() !== '') found[key!] = value!.trim()
	}
	return parseBase16(found)
}

const scheme = (name: string, author: string, colors: string): Base16Scheme => {
	const hex = colors.trim().split(/\s+/)
	const keys = '0123456789ABCDEF'.split('').map(digit => `base0${digit}`)
	return parseBase16({scheme: name, author, ...Object.fromEntries(keys.map((key, i) => [key, hex[i]]))})!
}

const ACCENTS_DEFAULT = 'ab4642 dc9656 f7ca88 a1b56c 86c1b9 7cafc2 ba8baf a16946'
const ACCENTS_SOLARIZED = 'dc322f cb4b16 b58900 859900 2aa198 268bd2 6c71c4 d33682'

/** A few schemes to start from, as they are published. */
export const BASE16_SCHEMES: readonly Base16Scheme[] = [
	scheme('Default Dark', 'Chris Kempson', `181818 282828 383838 585858 b8b8b8 d8d8d8 e8e8e8 f8f8f8 ${ACCENTS_DEFAULT}`),
	scheme('Default Light', 'Chris Kempson', `f8f8f8 e8e8e8 d8d8d8 b8b8b8 585858 383838 282828 181818 ${ACCENTS_DEFAULT}`),
	scheme('One Dark', 'https://github.com/one-dark', '1e222a 353b45 3e4451 545862 565c64 abb2bf b6bdca c8ccd4 e06c75 d19a66 e5c07b 98c379 56b6c2 61afef c678dd be5046'),
	scheme('Solarized Dark', 'Ethan Schoonover', `002b36 073642 586e75 657b83 839496 93a1a1 eee8d5 fdf6e3 ${ACCENTS_SOLARIZED}`),
	scheme('Solarized Light', 'Ethan Schoonover', `fdf6e3 eee8d5 93a1a1 839496 657b83 586e75 073642 002b36 ${ACCENTS_SOLARIZED}`),
	// As published in tinted-theming/schemes (base16, spec 0.11).
	scheme('Dracula', 'clach04 (https://github.com/clach04)', '282a36 21222c 44475a 6272a4 9ea8c7 f8f8f2 f8f8f2 ffffff ff5555 ffb86c f1fa8c 50fa7b 8be9fd bd93f9 ff79c6 993333'),
	scheme('Nord', 'arcticicestudio', '2e3440 3b4252 434c5e 4c566a d8dee9 e5e9f0 eceff4 8fbcbb bf616a d08770 ebcb8b a3be8c 88c0d0 81a1c1 b48ead 5e81ac'),
	scheme('Gruvbox Dark', 'Dawid Kurek, morhetz (https://github.com/morhetz/gruvbox)', '282828 3c3836 504945 665c54 bdae93 d5c4a1 ebdbb2 fbf1c7 fb4934 fe8019 fabd2f b8bb26 8ec07c 83a598 d3869b d65d0e'),
	scheme('Gruvbox Light', 'Dawid Kurek, morhetz (https://github.com/morhetz/gruvbox)', 'fbf1c7 ebdbb2 d5c4a1 bdae93 665c54 504945 3c3836 282828 9d0006 af3a03 b57614 79740e 427b58 076678 8f3f71 d65d0e'),
	scheme('Tomorrow Night', 'Chris Kempson (http://chriskempson.com)', '1d1f21 282a2e 373b41 969896 b4b7b4 c5c8c6 e0e0e0 ffffff cc6666 de935f f0c674 b5bd68 8abeb7 81a2be b294bb a3685a'),
	scheme('Tomorrow', 'Chris Kempson (http://chriskempson.com)', 'ffffff e0e0e0 c5c8c6 b4b7b4 969896 373b41 282a2e 1d1f21 c82829 f5871f eab700 718c00 3e999f 4271ae 8959a8 a3685a'),
	scheme('Monokai', 'Wimer Hazenberg (http://www.monokai.nl)', '272822 383830 49483e 75715e a59f85 f8f8f2 f5f4f1 f9f8f5 f92672 fd971f f4bf75 a6e22e a1efe4 66d9ef ae81ff cc6633'),
	scheme('Catppuccin Mocha', 'https://github.com/catppuccin/catppuccin', '1e1e2e 181825 313244 45475a 585b70 cdd6f4 f5e0dc b4befe f38ba8 fab387 f9e2af a6e3a1 94e2d5 89b4fa cba6f7 f2cdcd'),
	scheme('Catppuccin Latte', 'https://github.com/catppuccin/catppuccin', 'eff1f5 e6e9ef ccd0da bcc0cc acb0be 4c4f69 dc8a78 7287fd d20f39 fe640b df8e1d 40a02b 179299 1e66f5 8839ef dd7878'),
	scheme('One Light', 'Daniel Pfeifer (http://github.com/purpleKarrot)', 'fafafa f0f0f1 e5e5e6 a0a1a7 696c77 383a42 202227 090a0b ca1243 d75f00 c18401 50a14f 0184bc 4078f2 a626a4 986801'),
	scheme('GitHub', 'Tinted Theming (https://github.com/tinted-theming)', 'ffffff f6f8fa d1d9e0 818b98 59636e 454c54 25292e 1f2328 cf222e 953800 9a6700 116329 1b7c83 0969da 8250df a40e26'),
	scheme('Ocean', 'Chris Kempson (http://chriskempson.com)', '2b303b 343d46 4f5b66 65737e a7adba c0c5ce dfe1e8 eff1f5 bf616a d08770 ebcb8b a3be8c 96b5b4 8fa1b3 b48ead ab7967'),
]

/** A scheme as its file would have it, in JSON, to be read or changed by hand. */
export function printBase16(scheme: Base16Scheme): string {
	return JSON.stringify(scheme, null, '\t')
}
