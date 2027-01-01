import type { TransitionCameraLayout } from "@qcut/editor-core";
import { requireCameraDrawCount } from "./camera-draw-count.js";
import { parseTunnelClock, parseTweenClock } from "./tunnel-clock.js";
import { encodeLayoutDraws, validateLayoutDraws } from "./layout-draws.js";
import { requireLayoutSeed } from "./camera-seed.js";
import {
	INDEPENDENT_TRANSITIONS,
	type IndependentPreset,
} from "./independent-presets.js";

const scatterPresets = new Set([
	"camera-screen-spin",
	"camera-space-collage",
	"camera-tile-rise",
	"camera-flash-fall",
]);

const clockTracks = new Map([
	["camera-tunnel", 200],
	["ring-pulse", 7],
	["stagger-pan", 6],
	["camera-flash-fall", 5],
	["camera-screen-spin", 3],
]);

function schedule({ id, value }: { id: string; value: string }) {
	const tracks = clockTracks.get(id);
	if (!tracks)
		throw new Error("This transition does not support --tween-clock.");
	return parseTweenClock({ value, tracks });
}

function checkLayout({
	id,
	layoutSeed,
	layoutDraws,
}: TransitionCameraLayout & { id: string }) {
	if (layoutDraws !== undefined && layoutSeed !== undefined)
		throw new Error(
			"--layout-draws cannot be combined with --seed or --tunnel-clock."
		);
	if (layoutDraws !== undefined && !scatterPresets.has(id))
		throw new Error("This transition does not support --layout-draws.");
	if (layoutSeed !== undefined) {
		if (!scatterPresets.has(id))
			throw new Error("This transition does not support a camera layout seed.");
		requireLayoutSeed({ value: layoutSeed });
	}
}

// Timeline manifests can supply the same registration times and draws as the CLI.
export function readCameraLayout({
	presetId,
	packageHash,
	cameraLayout,
	frames,
}: {
	presetId: string;
	packageHash?: string;
	cameraLayout: TransitionCameraLayout;
	frames?: number;
}): TransitionCameraLayout {
	const preset = INDEPENDENT_TRANSITIONS.find(
		(item) => item.nativeId === presetId
	);
	if (
		!preset ||
		preset.packageHash !== packageHash ||
		!cameraLayout ||
		typeof cameraLayout !== "object" ||
		Array.isArray(cameraLayout) ||
		Object.keys(cameraLayout).some(
			(key) => !["layoutSeed", "layoutDraws", "tweenClock"].includes(key)
		)
	)
		throw new Error("Invalid camera layout or transition package.");
	const { layoutSeed, layoutDraws, tweenClock } = cameraLayout;
	if (
		layoutSeed === undefined &&
		layoutDraws === undefined &&
		tweenClock === undefined
	)
		throw new Error("Expected a camera seed, layout draws or a tween clock.");
	checkLayout({ id: preset.id, layoutSeed, layoutDraws });
	const result: TransitionCameraLayout = {};
	if (tweenClock !== undefined)
		result.tweenClock = schedule({ id: preset.id, value: tweenClock });
	if (layoutSeed !== undefined) result.layoutSeed = layoutSeed;
	if (layoutDraws !== undefined) {
		validateLayoutDraws({ draws: layoutDraws });
		requireCameraDrawCount({
			id: preset.id,
			draws: layoutDraws,
			tweenClock: result.tweenClock,
			frames,
		});
		result.layoutDraws = [...layoutDraws];
	}
	return result;
}

// The transition UUID survives proxy regeneration, trimming and changing export FPS.
export function cameraLayoutForCut({
	id,
	presetId,
	cameraLayout,
}: {
	id: string;
	presetId: string;
	cameraLayout?: TransitionCameraLayout;
}): TransitionCameraLayout {
	const preset = INDEPENDENT_TRANSITIONS.find(
		(entry) => entry.nativeId === presetId
	);
	const { layoutSeed, layoutDraws, tweenClock } = cameraLayout ?? {};
	const explicit = {
		...(tweenClock === undefined ? {} : { tweenClock }),
		...(layoutSeed === undefined ? {} : { layoutSeed }),
		...(layoutDraws === undefined ? {} : { layoutDraws }),
	};
	if (
		!preset ||
		!scatterPresets.has(preset.id) ||
		!id ||
		layoutDraws !== undefined ||
		layoutSeed !== undefined
	)
		return explicit;
	let hash = 2166136261;
	for (let index = 0; index < id.length; index++) {
		hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
	}
	return { ...explicit, layoutSeed: hash >>> 0 };
}

export function bindCameraLayout({
	preset,
	frames,
	layoutSeed,
	tunnelClock,
	tweenClock,
	layoutDraws,
}: TransitionCameraLayout & {
	preset: IndependentPreset;
	frames?: number;
	tunnelClock?: string;
}): IndependentPreset {
	let id = preset.id;
	if (tweenClock !== undefined) {
		if (tunnelClock !== undefined)
			throw new Error("Use only one of --tween-clock and --tunnel-clock.");
		const clock = schedule({ id, value: tweenClock });
		id = id === "camera-tunnel" ? `${id}@${clock}` : `${id}@t${clock}`;
	}
	checkLayout({ id: preset.id, layoutSeed, layoutDraws });
	if (layoutDraws !== undefined) {
		if (tunnelClock !== undefined)
			throw new Error(
				"--layout-draws cannot be combined with --seed or --tunnel-clock."
			);
		const token = encodeLayoutDraws({ draws: layoutDraws });
		requireCameraDrawCount({
			id: preset.id,
			draws: layoutDraws,
			frames,
			tweenClock,
		});
		return { ...preset, id: `${id}@d${token}` };
	}
	if (tunnelClock !== undefined) {
		if (preset.id !== "camera-tunnel" || layoutSeed !== undefined)
			throw new Error("--tunnel-clock requires camera-tunnel without --seed.");
		const clock = parseTunnelClock({ value: tunnelClock });
		return { ...preset, id: `${preset.id}@${clock}` };
	}
	if (layoutSeed === undefined)
		return id === preset.id ? preset : { ...preset, id };
	// Keep the public catalog ID unchanged. The host accepts one token per cut.
	return { ...preset, id: `${id}@${layoutSeed}` };
}

export function bindTimelineCamera({
	preset,
	frames,
	settings: { layoutSeed, layoutDraws, tweenClock },
}: {
	preset: IndependentPreset | undefined;
	frames?: number;
	settings: TransitionCameraLayout;
}) {
	if (!preset) {
		if (
			layoutSeed !== undefined ||
			layoutDraws !== undefined ||
			tweenClock !== undefined
		)
			throw new Error("This transition cannot replay a camera layout.");
		return undefined;
	}
	return bindCameraLayout({
		preset,
		frames,
		layoutSeed,
		layoutDraws,
		tweenClock,
	});
}
