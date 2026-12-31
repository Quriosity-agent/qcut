import { parseTunnelClock, parseTweenClock } from "./tunnel-clock.js";
import { encodeLayoutDraws } from "./layout-draws.js";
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

// The transition UUID survives proxy regeneration, trimming and changing export FPS.
export function cameraLayoutForCut({
	id,
	presetId,
}: {
	id: string;
	presetId: string;
}) {
	const preset = INDEPENDENT_TRANSITIONS.find(
		(entry) => entry.nativeId === presetId
	);
	if (!preset || !scatterPresets.has(preset.id) || !id) return {};
	let hash = 2166136261;
	for (let index = 0; index < id.length; index++) {
		hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
	}
	return { layoutSeed: hash >>> 0 };
}

export function bindCameraLayout({
	preset,
	layoutSeed,
	tunnelClock,
	tweenClock,
	layoutDraws,
}: {
	preset: IndependentPreset;
	layoutSeed?: number;
	tunnelClock?: string;
	tweenClock?: string;
	layoutDraws?: readonly number[];
}): IndependentPreset {
	let id = preset.id;
	if (tweenClock !== undefined) {
		if (tunnelClock !== undefined)
			throw new Error("Use only one of --tween-clock and --tunnel-clock.");
		const tracks = clockTracks.get(id);
		if (!tracks)
			throw new Error("This transition does not support --tween-clock.");
		const clock = parseTweenClock({ value: tweenClock, tracks });
		id = id === "camera-tunnel" ? `${id}@${clock}` : `${id}@t${clock}`;
	}
	if (layoutDraws !== undefined) {
		if (layoutSeed !== undefined || tunnelClock !== undefined)
			throw new Error(
				"--layout-draws cannot be combined with --seed or --tunnel-clock."
			);
		if (!scatterPresets.has(preset.id))
			throw new Error("This transition does not support --layout-draws.");
		const token = encodeLayoutDraws({ draws: layoutDraws });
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
	if (!scatterPresets.has(preset.id))
		throw new Error("This transition does not support a camera layout seed.");
	requireLayoutSeed({ value: layoutSeed });
	// Keep the public catalog ID unchanged. The host accepts one token per cut.
	return { ...preset, id: `${id}@${layoutSeed}` };
}
