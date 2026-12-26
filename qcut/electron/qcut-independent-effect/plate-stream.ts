import { checkProfiles, type EffectSelection } from "./availability.js";
import { televisionFrame, snowExposure } from "./plate-keyframes.js";
import { openPlatePair, pairedSettings } from "./plate-pair.js";
import { createPlateBackdrop } from "./plate-treatment.js";
import { selectPlateSource } from "./plate-variants.js";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { openVideoTexture } from "./video-texture.js";

import { type PlatePreset, PLATE_PRESETS } from "./plate-presets.js";
import { plateTemperature } from "./plate-temperature.js";
import {
	discZoom,
	preparePlateUnderlay,
	readPlateUnderlay,
} from "./plate-overlay.js";
import { createPlateSampler, rescalePlate } from "./plate-sampler.js";
import { createPlateClock, compositePlate, plateSpeed } from "./plate.js";
import { readEffectAsset } from "./texture-asset.js";

function readPlate({
	profile,
	signal,
}: {
	profile: PlatePreset;
	signal?: AbortSignal;
}) {
	return readEffectAsset({
		...profile,
		segments: ["AmazingFeature", "resource", "video", profile.filename],
		signal,
	});
}

export async function availablePlates(selection: EffectSelection = {}) {
	return checkProfiles({
		profiles: PLATE_PRESETS,
		selection,
		check: async ({ profile }) => {
			if (profile.underlay && !(await readPlateUnderlay({ profile }))) return;
			const options = profile.variants ?? [profile];
			const present = await Promise.all(
				options.flatMap((source) => {
					const layer = { ...profile, ...source };
					return [
						readPlate({ profile: layer }).then(Boolean),
						...(layer.behind
							? [
									readPlate({ profile: { ...layer, ...layer.behind } }).then(
										Boolean
									),
								]
							: []),
					];
				})
			);
			return present.every(Boolean) ? profile.kind : undefined;
		},
	});
}

interface PlateRequest {
	profile: PlatePreset;
	directory: string;
	signal: AbortSignal;
	width: number;
	height: number;
	value?: number;
	secondaryValue?: number;
	values?: (number | undefined)[];
	frameRate?: number;
}
export async function preparePlate(options: PlateRequest) {
	const { profile, width, height } = options;
	const selected = selectPlateSource({ profile, width, height });
	if (!selected.behind)
		return preparePlateLayer({ ...options, profile: selected });
	// Snapshot both files before starting either child so invalid assets cannot orphan a decoder.
	const background = {
		...selected,
		...selected.behind,
		blend: undefined,
		variants: undefined,
	};
	const openBehind = await preparePlateLayer({
		...options,
		profile: background,
		background: true,
	});
	const openFront = await preparePlateLayer({ ...options, profile: selected });
	const speed = plateSpeed({ profile: selected, value: options.value });
	return ({ active }: { active: AbortSignal }) =>
		openPlatePair({
			active,
			openBehind,
			openFront,
			combine:
				selected.kind === "retro-tv"
					? ({ input, behind, front, seconds }) =>
							televisionFrame({
								input,
								behind,
								front,
								time: ((Math.round(seconds * 1e6) / 1e6) * speed) % 3,
								width,
								height,
							})
					: undefined,
		});
}
async function preparePlateLayer({
	profile,
	directory,
	signal,
	width,
	height,
	value,
	secondaryValue,
	values,
	frameRate,
	background = false,
}: PlateRequest & { background?: boolean }) {
	const bytes = await readPlate({ profile, signal });
	if (!bytes) throw new Error("Missing or invalid local QCut video texture.");
	// A seekable snapshot pins the verified bytes across loops and supports trailing moov atoms.
	const filename = path.join(
		directory,
		background ? "behind.mp4" : "plate.mp4"
	);
	await writeFile(filename, bytes, { flag: "wx", signal });
	const pair = profile.behind
		? pairedSettings({ profile, secondaryValue, values, background })
		: undefined;
	const zoom = pair
		? pair.zoom
		: profile.secondarySlider === "effects_adjust_size"
			? profile.layout === "frame"
				? 2 * (secondaryValue ?? 0.5) * (profile.zoom ?? 1)
				: 1 + (secondaryValue ?? 0)
			: profile.zoom;
	const channelGain = pair
		? pair.channelGain
		: profile.extraControls?.[0]?.key === "effects_adjust_background_animation"
			? 2 * (values?.[2] ?? 0.5)
			: 1;
	const opacityOffset =
		profile.kind !== "snow-color" &&
		profile.secondarySlider === "effects_adjust_intensity"
			? (secondaryValue ?? 1) - 1
			: 0;
	const underlay = await preparePlateUnderlay({
		profile,
		signal,
		width,
		height,
	});
	const tint =
		profile.kind === "meteor"
			? plateTemperature({ color: values?.[2] ?? 0.5 })
			: undefined;
	const speed = plateSpeed({ profile, value });
	const backdrop = createPlateBackdrop({
		kind: profile.kind,
		width,
		height,
		speed,
	});
	const sample = createPlateSampler({
		...profile,
		width,
		height,
		zoom,
		channelGain,
	});
	const strength =
		profile.blend === "lighten" ? (secondaryValue ?? 0.5) * 2 : 1;
	const clock = createPlateClock({ profile, value, frameRate });
	const frameBytes = profile.textureWidth * profile.textureHeight * 1.5;
	function open({ active }: { active: AbortSignal }) {
		const { read: decode, completion: closed } = openVideoTexture({
			filename,
			active,
			count: profile.frames,
			frameBytes,
		});
		let cursor = -1;
		let cached: Uint8Array | undefined;
		async function read({ index }: { index: number }): Promise<Uint8Array> {
			active.throwIfAborted();
			if (index === cursor && cached) return cached;

			const yuv = await decode({ index });
			cursor = index;
			cached = sample({ yuv });
			tint?.({ frame: cached });
			return cached;
		}
		return {
			completion: closed,
			async draw({ input, seconds }: { input: Uint8Array; seconds: number }) {
				let hold = false;
				let source = underlay?.({ input }) ?? backdrop({ input, seconds });
				if (profile.kind === "spring-disc") {
					const time = (Math.round(seconds * 1e6) / 1e6) * speed;
					source = rescalePlate({
						bitmap: input,
						width,
						height,
						textureWidth: width,
						textureHeight: height,
						scale: discZoom({ time }),
					});
					hold = time >= (profile.cycleDuration ?? 3);
					// The disc scales the footage, leaving the original coverage plane intact.
					for (let i = 3; i < input.length; i += 4) source[i] = input[i];
				}
				const { index, opacity } = clock({ seconds });
				// A non-looping plate holds the final primed frame when its keyframes stop.
				const plate = await read({
					index: hold ? Math.max(0, profile.frames - 2) : index,
				});
				if (profile.kind === "retro-tv") return plate;
				if (profile.kind === "snow-color")
					source = snowExposure({
						input,
						time: ((Math.round(seconds * 1e6) / 1e6) * speed) % 3,
						intensity: secondaryValue,
					});
				return compositePlate({
					input: source,
					plate,
					packed: profile.packed || Boolean(profile.matte),
					blend: profile.blend,
					opacity:
						zoom === 0
							? 0
							: Math.max(0, opacity + opacityOffset) *
								Math.min(1, strength) *
								(profile.kind === "red-flag" ? 0.9 : 1),
					gain: Math.max(1, strength),
				});
			},
		};
	}
	return open;
}
