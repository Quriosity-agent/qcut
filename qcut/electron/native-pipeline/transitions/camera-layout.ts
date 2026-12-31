import { parseTunnelClock } from "./tunnel-clock.js";
import { requireLayoutSeed } from "./camera-seed.js";
import {
	INDEPENDENT_TRANSITIONS,
	type IndependentPreset,
} from "./independent-presets.js";

const scatterPresets = new Set([
	"camera-screen-spin",
	"camera-space-collage",
	"camera-tile-rise",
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
}: {
	preset: IndependentPreset;
	layoutSeed?: number;
	tunnelClock?: string;
}): IndependentPreset {
	if (tunnelClock !== undefined) {
		if (preset.id !== "camera-tunnel" || layoutSeed !== undefined)
			throw new Error("--tunnel-clock requires camera-tunnel without --seed.");
		const clock = parseTunnelClock({ value: tunnelClock });
		return { ...preset, id: `${preset.id}@${clock}` };
	}
	if (layoutSeed === undefined) return preset;
	if (!scatterPresets.has(preset.id))
		throw new Error("This transition does not support a camera layout seed.");
	requireLayoutSeed({ value: layoutSeed });
	// Keep the public catalog ID unchanged. The host accepts one token per cut.
	return { ...preset, id: `${preset.id}@${layoutSeed}` };
}
