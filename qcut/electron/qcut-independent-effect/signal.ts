import { createNeon, createEdgeGlitch } from "./signal-glitch.js";
import { createAnalog } from "./analog.js";
import { createSpectrum } from "./spectrum.js";
import type { SignalOptions } from "./signal-pass.js";
export type SignalKind =
	| "ripple-rgb"
	| "band-split"
	| "neon-glitch"
	| "edge-glitch"
	| "analog-70";
interface Settings extends SignalOptions {
	frameRate?: number;
	kind: SignalKind;
}
function renderer(settings: Settings) {
	switch (settings.kind) {
		case "neon-glitch":
			return createNeon(settings);
		case "edge-glitch":
			return createEdgeGlitch(settings);
		case "analog-70":
			return createAnalog(settings);
		case "ripple-rgb":
		case "band-split":
			return createSpectrum({
				...settings,
				split: settings.kind === "band-split",
			});
	}
}
export function createSignal(settings: Settings) {
	const { width, height } = settings;
	if (
		!Number.isInteger(width) ||
		!Number.isInteger(height) ||
		width < 1 ||
		height < 1
	)
		throw new RangeError("Invalid signal effect dimensions.");
	const draw = renderer(settings);
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		if (
			!Number.isFinite(seconds) ||
			seconds < 0 ||
			input.length !== width * height * 4
		)
			throw new RangeError("Invalid signal frame.");
		return draw({ input, seconds });
	};
}
