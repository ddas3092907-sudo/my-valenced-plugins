import { getAssetIdByName } from '@valenced/assets'
import Page from '@valenced/components/Page'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { ToastActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { useState } from 'react'
import { ScrollView } from 'react-native'
import {
	HiMelodyFontUrl,
	importRevengeFontPack,
	importRevengeThemeJson,
	importRevengeThemeUrl,
	removeBridgedImport,
	updateBridgeSettings,
} from '.'
import { BridgePresets, DefaultBridgeSettings } from './converter'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { BridgeStorage } from '.'
import type { BridgeSettings } from './converter'

const {
	Button,
	Card,
	IconButton,
	Slider,
	Stack,
	TableRow,
	TableRowGroup,
	TableSwitchRow,
	Text,
	TextInput,
} = Design

const TrashIcon = getAssetIdByName('TrashIcon')!

type Props = ComponentProps<
	PluginSettingsComponent<{ jsonStorage: BridgeStorage }>
>

function showErrorToast(e: unknown) {
	ToastActionCreators.open('VALENCED_REVENGE_BRIDGE_ERROR', {
		text: e instanceof Error ? e.message : String(e),
		variant: 'critical',
	})
}

function showInfoToast(text: string) {
	ToastActionCreators.open('VALENCED_REVENGE_BRIDGE_OK', {
		text,
	})
}

function SliderRow({
	icon,
	label,
	value,
	minValue,
	maxValue,
	step,
	format,
	onChange,
}: {
	icon: string
	label: string
	value: number
	minValue: number
	maxValue: number
	step: number
	format: (v: number) => string
	onChange: (v: number) => void
}) {
	return (
		<TableRow
			icon={<TableRowAssetIcon name={icon} />}
			label={label}
			trailing={
				<Text variant="body-sm/medium" color="text-muted">
					{format(value)}
				</Text>
			}
			subLabel={
				<Slider
					step={step}
					minValue={minValue}
					maxValue={maxValue}
					value={value}
					onChange={onChange}
				/>
			}
		/>
	)
}

export default function RevengeBridgeSettings({
	api: { jsonStorage: storage },
}: Props) {
	const data = storage.use()
	const settings: BridgeSettings = {
		...DefaultBridgeSettings,
		...data?.settings,
	}
	const themes = Object.entries(data?.themes ?? {})
	const fonts = Object.entries(data?.fonts ?? {})

	const [url, setUrl] = useState('')
	const [rawJson, setRawJson] = useState('')
	const [busy, setBusy] = useState(false)

	const run = async (task: () => Promise<string>) => {
		setBusy(true)
		try {
			const msg = await task()
			showInfoToast(msg)
		} catch (e) {
			showErrorToast(e)
		} finally {
			setBusy(false)
		}
	}

	const setSetting = (patch: Partial<BridgeSettings>) => {
		updateBridgeSettings(patch).catch(showErrorToast)
	}

	return (
		<Page>
			<ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
				<Stack spacing={20}>
					<Card style={{ padding: 14, gap: 4 }}>
						<Text variant="body-sm/semibold" color="text-strong">
							Universal Revenge → Valenced Fix
						</Text>
						<Text variant="body-xs/normal" color="text-muted">
							Automatically fixes dropped &quot;transparent&quot; colors, bridges
							missing Discord 352+ header/composer/card tokens, and removes
							Valenced&apos;s muddy 70% default dimming wash for any spec:2 theme.
							After tweaking sliders, re-pick your theme under Themes → Colors.
						</Text>
					</Card>

					<TableRowGroup title="Import by URL">
						<Card style={{ padding: 14, gap: 10 }}>
							<TextInput
								label="Revenge Theme or Font Pack URL"
								placeholder="https://example.com/theme.json"
								value={url}
								onChange={setUrl}
								size="md"
								isClearable
							/>
							<Stack direction="horizontal" spacing={8}>
								<Button
									grow
									disabled={busy || !url.trim()}
									text="Import Theme"
									variant="primary"
									onPress={() =>
										run(async () => {
											const name = await importRevengeThemeUrl(url)
											setUrl('')
											return `Imported "${name}" under Revenge Themes.`
										})
									}
								/>
								<Button
									grow
									disabled={busy || !url.trim()}
									text="Import Font"
									variant="secondary"
									onPress={() =>
										run(async () => {
											const name = await importRevengeFontPack(url)
											setUrl('')
											return `Installed font pack "${name}".`
										})
									}
								/>
							</Stack>
							<Button
								disabled={busy}
								text="Quick-Install Hi Melody Font"
								variant="secondary"
								onPress={() =>
									run(async () => {
										const name = await importRevengeFontPack(HiMelodyFontUrl)
										return `Installed "${name}" under Themes → Fonts.`
									})
								}
							/>
						</Card>
					</TableRowGroup>

					<TableRowGroup title="Paste Raw Theme JSON">
						<Card style={{ padding: 14, gap: 10 }}>
							<TextInput
								label="spec:2 Theme JSON"
								placeholder='{ "spec": 2, "name": "My Theme", ... }'
								value={rawJson}
								onChange={setRawJson}
								size="md"
								isClearable
							/>
							<Button
								disabled={busy || !rawJson.trim()}
								text="Import Pasted JSON"
								variant="primary"
								onPress={() =>
									run(async () => {
										const name = await importRevengeThemeJson(rawJson)
										setRawJson('')
										return `Imported "${name}" under Revenge Themes.`
									})
								}
							/>
						</Card>
					</TableRowGroup>

					<TableRowGroup title="Parity Presets">
						{BridgePresets.map(preset => (
							<TableRow
								key={preset.id}
								icon={<TableRowAssetIcon name="ImageSparkleIcon" />}
								label={preset.label}
								subLabel={preset.description}
								onPress={() => {
									setSetting(preset.values)
									showInfoToast(`Applied ${preset.label}.`)
								}}
							/>
						))}
					</TableRowGroup>

					<TableRowGroup title="Revenge Look Tuning">
						<SliderRow
							icon="EyeDropperIcon"
							label="Background Dimming Wash"
							value={settings.dimming}
							minValue={0}
							maxValue={0.7}
							step={0.02}
							format={v => `${Math.round(v * 100)}%`}
							onChange={dimming => setSetting({ dimming })}
						/>
						<TableSwitchRow
							icon={<TableRowAssetIcon name="PaintPaletteIcon" />}
							label="Use Theme Original Alpha"
							subLabel="Off boosts dim wallpapers so they match Revenge brightness."
							value={settings.useThemeAlpha}
							onValueChange={(useThemeAlpha: boolean) =>
								setSetting({ useThemeAlpha })
							}
						/>
						{!settings.useThemeAlpha && (
							<SliderRow
								icon="EyeDropperIcon"
								label="Background Opacity"
								value={settings.backgroundOpacity}
								minValue={0.2}
								maxValue={1}
								step={0.02}
								format={v => `${Math.round(v * 100)}%`}
								onChange={backgroundOpacity =>
									setSetting({ backgroundOpacity })
								}
							/>
						)}
						<SliderRow
							icon="PencilIcon"
							label="Card & Composer Opacity"
							value={settings.cardOpacity}
							minValue={0.35}
							maxValue={1}
							step={0.05}
							format={v => `${Math.round(v * 100)}%`}
							onChange={cardOpacity => setSetting({ cardOpacity })}
						/>
						<SliderRow
							icon="WrenchIcon"
							label="Blur Override"
							value={settings.blurOverride}
							minValue={-1}
							maxValue={20}
							step={1}
							format={v => (v < 0 ? 'Theme' : `${v}px`)}
							onChange={blurOverride => setSetting({ blurOverride })}
						/>
						<TableSwitchRow
							icon={<TableRowAssetIcon name="ChatIcon" />}
							label="Keep Chat Transparent"
							subLabel="Forces CHAT_BACKGROUND & PANEL_BG to #00000000 on wallpapers."
							value={settings.keepChatTransparent}
							onValueChange={(keepChatTransparent: boolean) =>
								setSetting({ keepChatTransparent })
							}
						/>
						<TableSwitchRow
							icon={<TableRowAssetIcon name="PaintPaletteIcon" />}
							label="Bridge Discord 352+ Tokens"
							subLabel="Fills header, composer bar, card, text & icon colors missing from spec:2 themes."
							value={settings.bridgeModernTokens}
							onValueChange={(bridgeModernTokens: boolean) =>
								setSetting({ bridgeModernTokens })
							}
						/>
					</TableRowGroup>

					<TableRowGroup title={`Imported Themes (${themes.length})`}>
						{themes.length === 0 ? (
							<TableRow
								label="No themes imported yet"
								subLabel="Import any Revenge / Bunny spec:2 theme URL or paste its JSON above."
								disabled
							/>
						) : (
							themes.map(([key, theme]) => (
								<TableRow
									key={key}
									label={theme.name}
									subLabel={
										theme.description ??
										(key.startsWith('local:') ? 'Pasted JSON' : key)
									}
									trailing={
										<IconButton
											icon={TrashIcon}
											variant="secondary"
											size="sm"
											onPress={() =>
												run(async () => {
													await removeBridgedImport('themes', key)
													return `Removed "${theme.name}" (restart to clear picker).`
												})
											}
										/>
									}
								/>
							))
						)}
					</TableRowGroup>

					<TableRowGroup title={`Imported Fonts (${fonts.length})`}>
						{fonts.length === 0 ? (
							<TableRow
								label="No fonts imported yet"
								subLabel="Tap Quick-Install Hi Melody Font or paste any spec:1 font URL above."
								disabled
							/>
						) : (
							fonts.map(([key, { pack }]) => (
								<TableRow
									key={key}
									label={pack.name}
									subLabel={pack.description ?? key}
									trailing={
										<IconButton
											icon={TrashIcon}
											variant="secondary"
											size="sm"
											onPress={() =>
												run(async () => {
													await removeBridgedImport('fonts', key)
													return `Removed "${pack.name}" (restart to clear picker).`
												})
											}
										/>
									}
								/>
							))
						)}
					</TableRowGroup>
				</Stack>
			</ScrollView>
		</Page>
	)
}
