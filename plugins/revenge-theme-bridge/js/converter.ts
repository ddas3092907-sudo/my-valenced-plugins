import type {
	FontVariant,
	ThemeBackground,
	ThemeColors,
} from '@valenced/themes-api/types'

/** Vendetta / Bunny / Revenge theme format (spec 2). */
export interface LegacyTheme {
	spec: 2
	name: string
	description?: string
	authors?: { name: string; id?: string }[]
	/** Semantic colors mapped to `[dark, light, midnight?]` color strings. */
	semanticColors?: Record<string, string[]>
	rawColors?: Record<string, string>
	background?: {
		url: string
		alpha?: number
		blur?: number
	}
}

/** Bunny / Revenge font pack format (spec 1). */
export interface LegacyFontPack {
	spec: 1
	name: string
	description?: string
	main: Record<string, string>
}

export interface BridgeSettings {
	/** Surface wash over background image (Valenced defaults to a heavy 0.7). */
	dimming: number
	/** Image opacity when `useThemeAlpha` is disabled. */
	backgroundOpacity: number
	/** Keep the original theme `background.alpha` instead of boosting it. */
	useThemeAlpha: boolean
	/** Opacity applied to cards, embeds, and composer pill over wallpapers. */
	cardOpacity: number
	/** Forces CHAT_BACKGROUND & PANEL_BG to #00000000 when a wallpaper is set. */
	keepChatTransparent: boolean
	/** Optionally override the theme's blur radius (-1 = use theme value). */
	blurOverride: number
	/** Auto-fill missing Discord 352+ surface, text, and icon tokens. */
	bridgeModernTokens: boolean
}

export const DefaultBridgeSettings: BridgeSettings = {
	dimming: 0.22,
	backgroundOpacity: 0.92,
	useThemeAlpha: false,
	cardOpacity: 0.85,
	keepChatTransparent: true,
	blurOverride: -1,
	bridgeModernTokens: true,
}

export const BridgePresets: Array<{
	id: string
	label: string
	description: string
	values: Partial<BridgeSettings>
}> = [
	{
		id: 'revenge-bright',
		label: 'Revenge Bright',
		description: 'Crisp, vivid wallpaper with light surfaces (great for pastel anime art)',
		values: {
			dimming: 0.14,
			backgroundOpacity: 0.96,
			useThemeAlpha: false,
			cardOpacity: 0.78,
			keepChatTransparent: true,
			blurOverride: 0,
		},
	},
	{
		id: 'revenge-balanced',
		label: 'Revenge Balanced',
		description: 'Closest all-around match to Revenge on dark & colorful themes',
		values: {
			dimming: 0.22,
			backgroundOpacity: 0.92,
			useThemeAlpha: false,
			cardOpacity: 0.85,
			keepChatTransparent: true,
			blurOverride: -1,
		},
	},
	{
		id: 'revenge-soft',
		label: 'Revenge Soft',
		description: 'Stronger contrast & gentle backdrop fade for very busy wallpapers',
		values: {
			dimming: 0.34,
			backgroundOpacity: 0.86,
			useThemeAlpha: false,
			cardOpacity: 0.9,
			keepChatTransparent: true,
			blurOverride: -1,
		},
	},
]

const FontWeights: Record<string, number> = {
	Normal: 400,
	Regular: 400,
	Medium: 500,
	Semibold: 600,
	SemiBold: 600,
	Bold: 700,
	ExtraBold: 800,
	Black: 900,
}

function clamp01(value: number): number {
	return Math.max(0, Math.min(1, value))
}

function toByteHex(value: number): string {
	return Math.round(clamp01(value) * 255)
		.toString(16)
		.padStart(2, '0')
		.toUpperCase()
}

/**
 * Normalizes any Revenge / CSS color string into Valenced `#RRGGBB` or `#RRGGBBAA`.
 * Unlike `themes.legacy`, this properly preserves `"transparent"`, `#RGB`, `#RGBA`,
 * `rgb(...)`, and `rgba(...)` instead of silently dropping them.
 */
export function normalizeThemeColor(raw: unknown): string | undefined {
	if (typeof raw !== 'string') return undefined
	const value = raw.trim()
	if (!value) return undefined

	if (value.toLowerCase() === 'transparent') {
		return '#00000000'
	}

	if (/^#[0-9a-f]{3}$/i.test(value)) {
		const [, r, g, b] = value
		return `#${r}${r}${g}${g}${b}${b}`.toUpperCase()
	}

	if (/^#[0-9a-f]{4}$/i.test(value)) {
		const [, r, g, b, a] = value
		return `#${r}${r}${g}${g}${b}${b}${a}${a}`.toUpperCase()
	}

	if (/^#[0-9a-f]{6}$/i.test(value) || /^#[0-9a-f]{8}$/i.test(value)) {
		return value.toUpperCase()
	}

	const rgbaMatch = value.match(
		/^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d*(?:\.\d+)?))?\s*\)$/i,
	)
	if (rgbaMatch) {
		const r = Math.max(0, Math.min(255, Math.round(Number(rgbaMatch[1]))))
		const g = Math.max(0, Math.min(255, Math.round(Number(rgbaMatch[2]))))
		const b = Math.max(0, Math.min(255, Math.round(Number(rgbaMatch[3]))))
		const hexRgb =
			'#' +
			r.toString(16).padStart(2, '0') +
			g.toString(16).padStart(2, '0') +
			b.toString(16).padStart(2, '0')
		if (rgbaMatch[4] !== undefined) {
			return `${hexRgb}${toByteHex(Number(rgbaMatch[4]))}`.toUpperCase()
		}
		return hexRgb.toUpperCase()
	}

	return undefined
}

/** Applies alpha (0–1) to a `#RRGGBB` / `#RRGGBBAA` color without overwriting lower alpha. */
function withSurfaceAlpha(color: string | undefined, alpha: number): string | undefined {
	if (!color) return undefined
	const normalized = normalizeThemeColor(color)
	if (!normalized) return undefined
	const base = normalized.slice(0, 7)
	const existingAlpha =
		normalized.length === 9 ? parseInt(normalized.slice(7, 9), 16) / 255 : 1
	// Keep explicitly transparent colors transparent.
	if (existingAlpha === 0) return '#00000000'
	const nextAlpha = Math.min(existingAlpha, clamp01(alpha))
	return nextAlpha >= 0.999 ? base : `${base}${toByteHex(nextAlpha)}`
}

/** Picks the first valid normalized color among candidate semantic keys. */
function pick(map: Record<string, string>, keys: string[]): string | undefined {
	for (const key of keys) {
		const val = map[key]
		if (val) return val
	}
	return undefined
}

/** Sets a token only if it isn't already defined by the theme. */
function setIfMissing(
	map: Record<string, string>,
	key: string,
	value: string | undefined,
) {
	if (!map[key] && value) {
		map[key] = value
	}
}

/**
 * Fills modern Discord 352+ / Valenced `api.themes` semantic tokens from
 * legacy Revenge `spec:2` keys so headers, floating composer bars, attachment
 * cards, text, and icons stay fully themed instead of falling back to grey.
 */
function enrichSemanticBase(
	map: Record<string, string>,
	hasBackground: boolean,
	settings: BridgeSettings,
) {
	if (!settings.bridgeModernTokens) return

	const primary = pick(map, [
		'BACKGROUND_BASE_LOWER',
		'BACKGROUND_PRIMARY',
		'BG_BASE_PRIMARY',
		'BACKGROUND_MOBILE_PRIMARY',
		'CHAT_BACKGROUND',
	])
	const secondary = pick(map, [
		'BACKGROUND_BASE_LOW',
		'BACKGROUND_SECONDARY',
		'BG_BASE_SECONDARY',
		'BACKGROUND_MOBILE_SECONDARY',
		'HOME_BACKGROUND',
		'BACKGROUND_SECONDARY_ALT',
	])
	const lowest = pick(map, [
		'BACKGROUND_BASE_LOWEST',
		'BACKGROUND_SECONDARY_ALT',
		'BACKGROUND_FLOATING',
		'BACKGROUND_SECONDARY',
		'BG_BASE_SECONDARY',
	])
	const surface = pick(map, [
		'CARD_PRIMARY_BG',
		'BACKGROUND_TERTIARY',
		'EMBED_BACKGROUND',
		'CHANNELTEXTAREA_BACKGROUND',
		'BACKGROUND_ACCENT',
	])
	const surfaceHigh = pick(map, [
		'CARD_SECONDARY_BG',
		'BACKGROUND_MODIFIER_ACCENT',
		'BACKGROUND_TERTIARY',
		'CARD_PRIMARY_BG',
	])
	const surfaceHighest = pick(map, [
		'BACKGROUND_MODIFIER_SELECTED',
		'BACKGROUND_TERTIARY',
		'CARD_SECONDARY_BG',
		'CARD_PRIMARY_BG',
	])
	const textPrimary = pick(map, [
		'TEXT_NORMAL',
		'TEXT_DEFAULT',
		'HEADER_PRIMARY',
		'CHANNELS_DEFAULT',
		'INTERACTIVE_ACTIVE',
	])
	const textStrong = pick(map, [
		'HEADER_PRIMARY',
		'INTERACTIVE_ACTIVE',
		'TEXT_STRONG',
		'TEXT_NORMAL',
	])
	const textMuted = pick(map, [
		'TEXT_MUTED',
		'INTERACTIVE_MUTED',
		'HEADER_SECONDARY',
		'CHANNEL_TEXT_AREA_PLACEHOLDER',
	])
	const accent = pick(map, [
		'CHANNEL_ICON',
		'TEXT_LINK',
		'BACKGROUND_ACCENT',
		'INTERACTIVE_NORMAL',
		'MENTION_FOREGROUND',
	])

	// Core Discord 352+ surface tokens read directly by Valenced api.themes
	setIfMissing(map, 'BACKGROUND_BASE_LOWER', primary)
	setIfMissing(map, 'BACKGROUND_BASE_LOW', secondary)
	setIfMissing(map, 'BACKGROUND_BASE_LOWEST', lowest)
	setIfMissing(map, 'CHANNEL_BACKGROUND_DEFAULT', secondary ?? primary)
	setIfMissing(map, 'MOBILE_FLOATINGBAR_BACKGROUND', secondary ?? primary)
	setIfMissing(
		map,
		'MOBILE_FLOATINGBAR_BACKGROUND_HIGHER',
		surface ?? secondary ?? primary,
	)
	setIfMissing(map, 'BACKGROUND_SURFACE_HIGH', surface ?? secondary)
	setIfMissing(map, 'BACKGROUND_SURFACE_HIGHER', surfaceHigh ?? surface)
	setIfMissing(map, 'BACKGROUND_SURFACE_HIGHEST', surfaceHighest ?? surfaceHigh)
	setIfMissing(map, 'BACKGROUND_SCRIM', map.BG_BACKDROP ?? '#00000099')
	setIfMissing(
		map,
		'BACKGROUND_FEEDBACK_MENTIONED',
		map.BACKGROUND_MENTIONED ?? map.MENTION_BACKGROUND,
	)

	// Text & icon parity (stops composer icons, headers & labels reverting grey)
	setIfMissing(map, 'TEXT_NORMAL', textPrimary)
	setIfMissing(map, 'TEXT_DEFAULT', textPrimary)
	setIfMissing(map, 'TEXT_STRONG', textStrong)
	setIfMissing(map, 'TEXT_MUTED', textMuted)
	setIfMissing(map, 'TEXT_LINK', accent)
	setIfMissing(map, 'TEXT_BRAND', accent)
	setIfMissing(map, 'ICON_PRIMARY', textStrong)
	setIfMissing(map, 'ICON_STRONG', textStrong)
	setIfMissing(map, 'ICON_SECONDARY', accent ?? textPrimary)
	setIfMissing(map, 'ICON_DEFAULT', accent ?? textPrimary)
	setIfMissing(map, 'ICON_MUTED', textMuted)
	setIfMissing(map, 'INTERACTIVE_ICON_ACTIVE', textStrong)
	setIfMissing(map, 'INTERACTIVE_ICON_DEFAULT', accent ?? textPrimary)
	setIfMissing(map, 'HEADER_PRIMARY', textStrong)
	setIfMissing(map, 'HEADER_SECONDARY', textMuted)

	// Wallpaper transparency + cohesive translucent cards/composer
	if (hasBackground) {
		setIfMissing(map, 'PANEL_BG', '#00000000')
		if (settings.keepChatTransparent) {
			map.CHAT_BACKGROUND = '#00000000'
			map.PANEL_BG = '#00000000'
		}

		const cardKeys = [
			'CHANNELTEXTAREA_BACKGROUND',
			'CARD_PRIMARY_BG',
			'CARD_SECONDARY_BG',
			'EMBED_BACKGROUND',
			'BACKGROUND_SURFACE_HIGH',
			'BACKGROUND_SURFACE_HIGHER',
		]
		for (const key of cardKeys) {
			const fallback = key === 'CHANNELTEXTAREA_BACKGROUND' ? surface ?? secondary : surface
			const tinted = withSurfaceAlpha(map[key] ?? fallback, settings.cardOpacity)
			if (tinted) map[key] = tinted
		}
	}
}

export function parseLegacyTheme(json: unknown): LegacyTheme {
	const theme = json as Partial<LegacyTheme> | null
	if (typeof theme !== 'object' || !theme) {
		throw new Error('Theme JSON is not an object.')
	}
	if (theme.spec !== 2) {
		throw new Error(`Unsupported theme spec: ${String(theme.spec)} (expected 2).`)
	}
	if (typeof theme.name !== 'string' || !theme.name.trim()) {
		throw new Error('Theme has no name.')
	}
	return theme as LegacyTheme
}

export function parseLegacyFontPack(json: unknown): LegacyFontPack {
	const pack = json as Partial<LegacyFontPack> | null
	if (typeof pack !== 'object' || !pack) {
		throw new Error('Font pack JSON is not an object.')
	}
	if (pack.spec !== 1) {
		throw new Error(`Unsupported font pack spec: ${String(pack.spec)} (expected 1).`)
	}
	if (typeof pack.name !== 'string' || !pack.name.trim()) {
		throw new Error('Font pack has no name.')
	}
	if (typeof pack.main !== 'object' || !pack.main) {
		throw new Error('Font pack has no font files.')
	}
	return pack as LegacyFontPack
}

export function convertLegacyThemeColors(
	theme: LegacyTheme,
	settings: BridgeSettings,
): ThemeColors {
	const dark: Record<string, string> = {}
	const darker: Record<string, string> = {}
	const light: Record<string, string> = {}
	const midnight: Record<string, string> = {}

	for (const [name, values] of Object.entries(theme.semanticColors ?? {})) {
		if (!Array.isArray(values)) continue
		const d = normalizeThemeColor(values[0])
		const l = normalizeThemeColor(values[1])
		const m = normalizeThemeColor(values[2]) ?? d
		if (d) {
			dark[name] = d
			darker[name] = d
		}
		if (l) light[name] = l
		if (m) midnight[name] = m
	}

	const raw: Record<string, string> = {}
	for (const [name, value] of Object.entries(theme.rawColors ?? {})) {
		const normalized = normalizeThemeColor(value)
		if (normalized) raw[name] = normalized
	}

	const hasBackground = Boolean(
		typeof theme.background?.url === 'string' &&
			/^https?:\/\//i.test(theme.background.url),
	)

	enrichSemanticBase(dark, hasBackground, settings)
	enrichSemanticBase(darker, hasBackground, settings)
	enrichSemanticBase(midnight, hasBackground, settings)
	if (Object.keys(light).length > 0) {
		enrichSemanticBase(light, hasBackground, settings)
	}

	return {
		semantic: {
			dark,
			darker,
			midnight,
			...(Object.keys(light).length > 0 ? { light } : {}),
		},
		raw,
	}
}

export function convertLegacyThemeBackground(
	theme: LegacyTheme,
	settings: BridgeSettings,
): ThemeBackground | undefined {
	const bg = theme.background
	if (typeof bg?.url !== 'string' || !/^https?:\/\//i.test(bg.url)) {
		return undefined
	}

	const opacity = settings.useThemeAlpha
		? typeof bg.alpha === 'number'
			? clamp01(bg.alpha)
			: 1
		: clamp01(settings.backgroundOpacity)

	const blur =
		settings.blurOverride >= 0
			? settings.blurOverride
			: typeof bg.blur === 'number'
				? Math.max(0, bg.blur)
				: 0

	return {
		path: bg.url,
		opacity,
		blur,
		dimming: clamp01(settings.dimming),
	}
}

export function legacyFontFamilies(
	files: Record<string, string>,
): Record<string, FontVariant[]> {
	const families: Record<string, FontVariant[]> = {}
	for (const [name, path] of Object.entries(files)) {
		const italic = name.endsWith('Italic') && name !== 'Italic'
		const family = italic ? name.slice(0, -'Italic'.length) : name
		const style = family.slice(family.lastIndexOf('-') + 1)
		const variant: FontVariant = {
			path,
			weight: FontWeights[style] ?? 400,
			italic,
		}
		;(families[family] ??= []).push(variant)
	}
	return families
}

export function fontFileExtensionOf(url: string) {
	return /\.otf(?:$|[?#])/i.test(url) ? '.otf' : '.ttf'
}
