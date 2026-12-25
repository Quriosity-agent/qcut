import { createSweep } from "./sweep.js";
import { createTravel } from "./travel.js";
import { createPulse } from "./pulse.js";
import { createLens } from "./lens.js";
import { createSignal } from "./signal.js";
import { createChannel } from "./channel.js";
import { createTemporal } from "./temporal.js";
import { createProjector } from "./projector.js";
import { createFocus } from "./focus.js";
import { createDirectionalBlur } from "./directional-blur.js";
import { createVignette } from "./vignette.js";
import { renderFade } from "./fade.js";
import type {
	JianyingEffectAdjustValue,
	JianyingEffectDefinition,
} from "../jianying-effect/jianying-effect-contract.js";
import { createMosaic } from "./mosaic.js";
import { renderCurtain } from "./curtain.js";
import { renderShutter } from "./shutter.js";
import { renderEdgeEffect } from "./edge.js";
import { renderColorEffect } from "./color.js";
import { createWarp } from "./warps.js";
import { createMotion } from "./motion.js";
import { effectControls, independentEffectProfile } from "./profiles.js";

function mirror({
	input,
	width,
	height,
}: {
	input: Uint8Array;
	width: number;
	height: number;
}) {
	const output = new Uint8Array(input);
	const pixels = new Uint32Array(output.buffer);
	for (let y = 0; y < height; y++)
		pixels.subarray(y * width, (y + 1) * width).reverse();
	return output;
}

function barThickness({
	width,
	height,
	amount,
}: {
	width: number;
	height: number;
	amount: number;
}) {
	const ratio = Math.fround(height / width);
	let fraction = 5 / 18;
	if (ratio > Math.fround(1.55556)) fraction = 9 / 32;
	else if (ratio > Math.fround(1.11111)) fraction = 23 / 80;
	return Math.round(height * fraction * amount);
}

export function resolveEffectSettings({
	definition,
	width,
	height,
	adjustValues = [],
}: {
	definition: Pick<JianyingEffectDefinition, "effectId" | "packageHash">;
	width: number;
	height: number;
	adjustValues?: JianyingEffectAdjustValue[];
}) {
	if (
		![width, height].every(
			(n) => Number.isInteger(n) && n >= 1 && n <= 16384
		) ||
		width * height > 4096 * 4096
	)
		throw new Error("Invalid independent effect dimensions.");
	const profile = independentEffectProfile(definition);
	const controls = effectControls({ profile });
	const supplied = new Map<string, number>();
	for (const { key, value } of adjustValues) {
		const control = controls.find((item) => item.key === key);
		if (
			!control ||
			supplied.has(key) ||
			!Number.isFinite(value) ||
			value < control.minimum ||
			value > control.maximum
		)
			throw new Error(`Invalid adjustment for ${profile.name}`);
		supplied.set(key, value);
	}
	// A missing clock override can differ from the rounded slider default.
	const value = supplied.get(profile.slider);
	const amount = value ?? profile.defaultValue;
	const secondaryValue = controls[1]
		? supplied.get(controls[1].key)
		: undefined;
	const values = controls.map(({ key }) => supplied.get(key));
	return { profile, amount, value, secondaryValue, values };
}
export function createIndependentEffectFrame({
	definition,
	width,
	height,
	adjustValues = [],
	frameRate = 24,
	vignette,
	ramp,
}: {
	definition: Pick<JianyingEffectDefinition, "effectId" | "packageHash">;
	width: number;
	height: number;
	adjustValues?: JianyingEffectAdjustValue[];
	frameRate?: number;
	ramp?: Uint8Array;
	vignette?: Omit<Parameters<typeof createVignette>[0], "width" | "height">;
}) {
	const { profile, amount, value, secondaryValue, values } =
		resolveEffectSettings({
			definition,
			width,
			height,
			adjustValues,
		});
	if (
		profile.family === "face-prop" ||
		profile.family === "portrait-effect" ||
		profile.family === "template" ||
		profile.family === "lumi" ||
		profile.family === "magnifier" ||
		profile.family === "seek" ||
		profile.family === "plate" ||
		profile.family === "sequence"
	)
		throw new Error("This effect requires streaming effect rendering.");
	if (profile.family !== "base") {
		const options = {
			width,
			height,
			value,
			secondaryValue,
		};
		const renderTimed = (() => {
			switch (profile.family) {
				case "lens":
					return createLens({ kind: profile.kind, width, height, values });
				case "travel":
					return createTravel({ kind: profile.kind, width, height, values });
				case "pulse":
					return createPulse({ kind: profile.kind, width, height, values });
				case "sweep":
					return createSweep({ kind: profile.kind, width, height, values });
				case "signal":
					return createSignal({
						width,
						height,
						values,
						frameRate,
						kind: profile.kind,
					});
				case "channel":
					return createChannel({
						width,
						height,
						frameRate,
						values,
						kind: profile.kind,
					});
				case "blur":
					return createDirectionalBlur({ ...options, kind: profile.kind });
				case "focus":
					return createFocus({ ...options, kind: profile.kind });
				case "projector":
					return createProjector(options);
				case "temporal":
					return createTemporal({ ...options, kind: profile.kind });
			}
		})();
		if (renderTimed) {
			return ({
				duration = (profile.defaultDurationMs ?? 3000) / 1000,
				input,
				seconds = 0,
			}: {
				input: Uint8Array;
				seconds?: number;
				duration?: number;
			}) => {
				if (
					input.length !== width * height * 4 ||
					!Number.isFinite(seconds) ||
					seconds < 0
				)
					throw new Error("Invalid timed effect frame.");
				return renderTimed({ input, seconds, duration });
			};
		}
		const draw =
			profile.family === "warp"
				? createWarp({ ...options, kind: profile.kind })
				: profile.family === "motion"
					? createMotion({ ...options, kind: profile.kind })
					: undefined;
		if (
			profile.family === "color" &&
			profile.kind !== "chromatic-offset" &&
			ramp?.length !== 4096
		)
			throw new Error("Missing or invalid color ramp.");
		return ({
			input,
			seconds = 0,
			duration = (profile.defaultDurationMs ?? 3000) / 1000,
		}: {
			input: Uint8Array;
			seconds?: number;
			duration?: number;
		}) => {
			if (input.byteLength !== width * height * 4)
				throw new Error("Unexpected RGBA frame size.");
			if (!Number.isFinite(seconds) || seconds < 0)
				throw new RangeError("Invalid effect time.");
			const frame = { width, height, input, seconds };
			if (draw)
				return draw({ input, seconds, output: new Uint8Array(input.length) });
			switch (profile.family) {
				case "curtain":
					return renderCurtain({ ...frame, kind: profile.kind, value });
				case "shutter":
					return renderShutter({ ...frame, kind: profile.kind, duration });
				case "edge":
					return renderEdgeEffect({ ...frame, kind: profile.kind, value });
				case "color":
					return renderColorEffect({
						...frame,
						kind: profile.kind,
						value,
						secondValue: secondaryValue,
						ramp,
					});
				default:
					throw new Error("Missing independent effect renderer.");
			}
		};
	}
	if (profile.kind === "vignette") {
		if (!vignette) throw new Error("Missing vignette texture.");
		const draw = createVignette({ ...vignette, width, height });
		return ({
			input,
		}: {
			input: Uint8Array;
			seconds?: number;
			duration?: number;
		}) => draw({ input, amount });
	}
	const dimensions = { width, height, amount };
	const mosaic =
		profile.kind === "mosaic" ? createMosaic(dimensions) : undefined;
	const barBytes = barThickness(dimensions) * width * 4;
	return ({
		input,
		seconds = 0,
		duration = 3,
	}: {
		input: Uint8Array;
		seconds?: number;
		duration?: number;
	}) => {
		if (input.byteLength !== width * height * 4)
			throw new Error("Unexpected RGBA frame size.");
		if (profile.slider === "effects_adjust_speed") {
			const frame = renderFade({
				variant: profile.kind,
				seconds,
				duration,
				width,
				height,
				input,
				speed: value,
			});
			return new Uint8Array(frame.buffer, frame.byteOffset, frame.byteLength);
		}
		if (mosaic) return mosaic({ input });
		if (profile.kind === "mirror") return mirror({ input, width, height });
		const output = new Uint8Array(input);
		for (let i = 0; i < barBytes; i += 4) {
			const bottom = output.length - barBytes + i;
			for (let c = 0; c < 3; c++) {
				output[i + c] = 0;
				output[bottom + c] = 0;
			}
		}
		return output;
	};
}
