/// <reference types="@valenced/themes-api" />

import { FileModule } from '@valenced/discord/native'
import { rm } from '@valenced/modules/native/fs'
import { pluginStorageDirFor } from '@valenced/plugins/constants'
import {
	convertLegacyThemeBackground,
	convertLegacyThemeColors,
	DefaultBridgeSettings,
	fontFileExtensionOf,
	legacyFontFamilies,
	parseLegacyFontPack,
	parseLegacyTheme,
} from './converter'
import * as Settings from './settings'
import type { JsonStorage } from '@valenced/json-storage'
import type { PluginManifest } from '@valenced/plugins/types'
import type { ThemesApi } from '@valenced/themes-api/types'
import type {
	BridgeSettings,
	LegacyFontPack,
	LegacyTheme,
} from './converter'

const GroupId = 'revenge-bridge'

export const HiMelodyFontUrl =
	'https://bunny-google-fonts.vercel.app/spec/Hi%20Melody'

export interface BridgeStorage {
	settings: BridgeSettings
	themes: Record<string, LegacyTheme>
	fonts: Record<string, { pack: LegacyFontPack; files: Record<string, string> }>
}

const DefaultStorage: BridgeStorage = {
	settings: DefaultBridgeSettings,
	themes: {},
	fonts: {},
}

let storage: JsonStorage<BridgeStorage>
let manifest: PluginManifest
let themesApi: ThemesApi
let currentSettings: BridgeSettings = DefaultBridgeSettings

export default plugin<{ jsonStorage: BridgeStorage }>({
	jsonStorage: {
		load: true,
		default: DefaultStorage,
	},
	async start(api) {
		storage = api.jsonStorage
		manifest = api.plugin.manifest
		themesApi = api.themes

		themesApi.registerGroup(GroupId, {
			name: 'Revenge Themes',
			description: 'Auto-fixed spec:2 themes matching Revenge look & brightness',
		})

		const data = await storage.get()
		currentSettings = { ...DefaultBridgeSettings, ...data.settings }

		for (const [key, theme] of Object.entries(data.themes ?? {})) {
			registerBridgedTheme(key, theme, currentSettings)
		}
		for (const [url, { pack, files }] of Object.entries(data.fonts ?? {})) {
			registerBridgedFontPack(url, pack, files)
		}
	},
	SettingsComponent: ({ api }) => <Settings.default api={api} />,
})

function registerBridgedTheme(
	key: string,
	theme: LegacyTheme,
	settings: BridgeSettings,
) {
	themesApi.registerTheme(GroupId, key, {
		name: theme.name,
		description:
			theme.description ?? theme.authors?.map(author => author.name).join(', '),
		getColors: () => convertLegacyThemeColors(theme, settings),
		background: convertLegacyThemeBackground(theme, settings),
	})
}

function registerBridgedFontPack(
	url: string,
	pack: LegacyFontPack,
	files: Record<string, string>,
) {
	themesApi.registerFontPack(GroupId, url, {
		name: pack.name,
		description: pack.description,
		families: legacyFontFamilies(files),
	})
}

async function fetchJson(url: string) {
	const res = await fetch(url, { cache: 'no-store' })
	if (!res.ok) throw new Error(`Request failed (${res.status}): ${url}`)
	return res.json()
}

export async function updateBridgeSettings(patch: Partial<BridgeSettings>) {
	const data = await storage.get()
	currentSettings = {
		...DefaultBridgeSettings,
		...data.settings,
		...patch,
	}
	await storage.set({ ...data, settings: currentSettings }, true)
	for (const [key, theme] of Object.entries(data.themes ?? {})) {
		registerBridgedTheme(key, theme, currentSettings)
	}
}

export async function importRevengeThemeUrl(url: string) {
	const clean = url.trim()
	const theme = parseLegacyTheme(await fetchJson(clean))
	const data = await storage.get()
	await storage.set(
		{
			...data,
			themes: { ...(data.themes ?? {}), [clean]: theme },
		},
		true,
	)
	registerBridgedTheme(clean, theme, currentSettings)
	return theme.name
}

export async function importRevengeThemeJson(rawJson: string) {
	let parsed: unknown
	try {
		parsed = JSON.parse(rawJson)
	} catch {
		throw new Error('Invalid JSON — check that you pasted the complete theme.')
	}
	const theme = parseLegacyTheme(parsed)
	const key = `local:${slugify(theme.name)}`
	const data = await storage.get()
	await storage.set(
		{
			...data,
			themes: { ...(data.themes ?? {}), [key]: theme },
		},
		true,
	)
	registerBridgedTheme(key, theme, currentSettings)
	return theme.name
}

export async function importRevengeFontPack(url: string) {
	const clean = url.trim()
	const pack = parseLegacyFontPack(await fetchJson(clean))
	const dir = fontPackDirOf(clean)
	const files: Record<string, string> = {}
	await Promise.all(
		Object.entries(pack.main).map(async ([name, fileUrl]) => {
			const path = `${dir}/${name}${fontFileExtensionOf(fileUrl)}`
			const res = await fetch(fileUrl)
			if (!res.ok) {
				throw new Error(`Font download failed (${res.status}): ${fileUrl}`)
			}
			await writeBinaryFile(path, await res.arrayBuffer())
			files[name] = path
		}),
	)
	const data = await storage.get()
	await storage.set(
		{
			...data,
			fonts: { ...(data.fonts ?? {}), [clean]: { pack, files } },
		},
		true,
	)
	registerBridgedFontPack(clean, pack, files)
	return pack.name
}

export async function removeBridgedImport(
	kind: 'themes' | 'fonts',
	key: string,
) {
	if (!storage) throw new Error(`${manifest.name} is not running`)
	const data = await storage.get()
	const { [key]: _, ...rest } = data[kind] ?? {}
	await storage.set({ ...data, [kind]: rest }, true)
	if (kind === 'fonts') await rm(fontPackDirOf(key))
}

async function writeBinaryFile(path: string, data: ArrayBuffer) {
	const { DocumentsDirPath } = FileModule.getConstants()
	if (!path.startsWith(`${DocumentsDirPath}/`)) {
		throw new Error(`Path outside documents directory: ${path}`)
	}
	await FileModule.writeFile(
		'documents',
		path.slice(DocumentsDirPath.length + 1),
		toBase64(data),
		'base64',
	)
}

function toBase64(data: ArrayBuffer) {
	const bytes = new Uint8Array(data)
	let binary = ''
	for (let i = 0; i < bytes.length; i += 0x8000) {
		binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
	}
	return btoa(binary)
}

function slugify(value: string) {
	return value
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '') || 'theme'
}

function fontPackDirOf(url: string) {
	let hash = 0
	for (let i = 0; i < url.length; i++) {
		hash = (Math.imul(hash, 31) + url.charCodeAt(i)) | 0
	}
	return `${pluginStorageDirFor(manifest.id)}/fonts/${(hash >>> 0).toString(16)}`
}
