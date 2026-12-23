import { openMaterialSession } from "./lumi-session.js";
import { hasAcceleratedLumiRenderer } from "./lumi-host.js";
import type { EffectSession } from "./session.js";
import { createSignal, type SignalKind } from "./signal.js";
import { analogShader, analogVertex } from "./signal-analog.js";
import {
	copyNeon,
	edgeBlur,
	edgeLines,
	neonLines,
	spectrumShader,
} from "./signal-shaders.js";

interface SignalSettings {
	kind: SignalKind;
	width: number;
	height: number;
	values?: readonly (number | undefined)[];
}

export function signalClock({
	kind,
	seconds,
	speed = 0.33,
}: {
	kind: SignalKind;
	seconds: number;
	speed?: number;
}) {
	if (!Number.isFinite(seconds) || seconds < 0)
		throw new RangeError("Invalid signal frame.");
	const stamp = Math.round(seconds * 1e6) / 1e6;
	if (kind === "edge-glitch") return stamp;
	const elapsed = stamp * (0.5 + 1.5 * speed);
	return kind === "ripple-rgb" ? Math.floor(elapsed / 0.05) / 40 : elapsed;
}

export function signalMaterial({
	kind,
	width,
	height,
	values = [],
}: SignalSettings) {
	const [speed = 0.33, second, third] = values;
	const common = { direct: true, screenQuad: true };
	switch (kind) {
		case "analog-70":
			return {
				...common,
				source: analogShader,
				vertex: analogVertex,
				uniforms: { frameSize: [width, height] },
			};
		case "neon-glitch":
			return {
				...common,
				source: copyNeon,
				halfResolution: true,
				singlePass: true,
				kernel: neonLines,
			};
		case "edge-glitch":
			return {
				...common,
				source: edgeLines,
				kernel: edgeBlur,
				halfResolution: true,
				radius: 2,
				uniforms: {
					speed,
					slope: [
						((second ?? 0.75) - 0.5) * 4,
						(((third ?? 0.5) - 0.5) * 4 * width) / height,
					],
				},
			};
		case "ripple-rgb":
		case "band-split": {
			const split = kind === "band-split";
			// A split without a slider event has unit chromatic displacement despite the rounded 0.67 in the UI.
			const chroma = third === undefined ? 1 : (third - 0.5) * (split ? 6 : 10);
			return {
				...common,
				source: spectrumShader({ split }),
				topDown: split,
				uniforms: {
					rate: split ? 6 : 5,
					levels: 40,
					amplitude: split ? 0.18 * (second ?? 0.5) : 0.0599 * (second ?? 1),
					chroma,
				},
			};
		}
	}
}
export async function openSignalSession({
	kind,
	width,
	height,
	values,
	signal,
}: SignalSettings & { signal: AbortSignal }): Promise<EffectSession> {
	signal.throwIfAborted();
	const accelerated = await hasAcceleratedLumiRenderer();
	signal.throwIfAborted();
	if (!accelerated) {
		// Software GL can change procedural noise after the first draw of the same frame.
		const draw = createSignal({ kind, width, height, values });
		let closed = false;
		return {
			draw(frame) {
				signal.throwIfAborted();
				if (closed) throw new Error("Signal session closed.");
				return draw(frame);
			},
			async close() {
				closed = true;
			},
		};
	}
	return openMaterialSession({
		width,
		height,
		signal,
		material: signalMaterial({ kind, width, height, values }),
		clock: ({ seconds }) => ({
			progress: signalClock({ kind, seconds, speed: values?.[0] }),
			intensity: 0,
		}),
	});
}
