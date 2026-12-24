import { channelWeights } from "./layer-kinetic-glow.js";
import type { LayerSession } from "./layer-session.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
} from "./seek-graph.js";
import { animated, type GraphInputs } from "./seek-imaging-stages.js";
import { sourceOverStage } from "./source-composite.js";
import {
	SEEK_BLUE_FLASH_PRESETS,
	type BlueFlashKind,
} from "./seek-lighting-animated-presets.js";

export function isBlueFlash(kind: string): kind is BlueFlashKind {
	return kind === SEEK_BLUE_FLASH_PRESETS[0].kind;
}

function gaussian({ radius, axis }: { radius: number; axis: number }) {
	const { radii, sigma } = channelWeights({
		radius: radius * axis,
		channels: [1.01, 1.2, 1.41],
	});
	return [...radii, ...sigma];
}
function glowClock({
	animation,
	width,
	values,
}: Pick<GraphInputs, "animation" | "width" | "values">) {
	const track = animated({ animation });
	const brightness = track({
		name: "ADBE_IE_6bef21f3d8718ceb19fdaaf-0001_0_0",
	});
	const threshold = track({ name: "ADBE_IE_6bef21f3d8718ceb19fdaaf-0003_0_1" });
	const spread = track({ name: "ADBE_IE_6bef21f3d8718ceb19fdaaf-0005_0_2" });
	const intensity = track({ name: "ADBE_IE_5a1ff1b7caffac514aaba44-0001_0_3" });
	const offset = track({ name: "ADBE_IE_5a1ff1b7caffac514aaba44-0002_0_4" });
	const [luminance = 0.5, speed = 0.5, range = 0.5, color = 0.5] = values;
	const gain = luminance * 2;
	const period = speed === 0 ? Infinity : 3 / (2 * speed);
	return ({ seconds }: { seconds: number }) => {
		const time = Math.round(seconds * 1e6) / 1e6;
		const point = { frame: ((time % period) / period) * 90 };
		const radius = (spread(point) / 100) * range * 2 * width;
		return [
			brightness(point) * gain * (gain > 0.8 ? 1.3 : 1),
			threshold(point),
			intensity(point) * color * 2,
			offset(point) * color * 2,
			...gaussian({ radius, axis: 1.17 }),
			...gaussian({ radius, axis: 1.12 }),
		];
	};
}
function blurPass({
	bytes,
	inputTexture,
	horizontal,
	width,
	height,
	maxRadius,
}: {
	bytes: Buffer;
	inputTexture: number;
	horizontal: boolean;
	width: number;
	height: number;
	maxRadius: number;
}): Stage {
	const source = fragment({
		bytes,
		replace: {
			ColorRadius: horizontal ? "qExtra.xyz" : "vec3(qDetail.zw,qControl.x)",
			ColorSigma: horizontal ? "vec3(qExtra.w,qDetail.xy)" : "qControl.yzw",
		},
	})
		// These two temporary texture samplers use mirrored repeat outside the frame.
		.replace(
			/texture2D\(inputTexture, (uv[12])\)/g,
			"texture2D(inputTexture,1.-abs(1.-mod($1,vec2(2.))))"
		);
	return {
		source,
		width,
		height,
		inputs: { inputTexture },
		uniforms: {
			edgeMode: 1,
			MaxRadius: maxRadius,
			u_ScreenParams: [width, height, 1 / width, 1 / height],
		},
	};
}
export function blueFlashGraph({
	width,
	height,
	values,
	animation,
	shaders,
}: GraphInputs) {
	if (shaders.length !== SEEK_BLUE_FLASH_PRESETS[0].stages.length + 1)
		throw new Error("Missing blue flash stages.");
	if (
		![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1))
	)
		throw new RangeError("Invalid blue flash effect settings.");
	const reduced = {
		width: Math.min(width, 360),
		height:
			width > 360 ? Math.max(1, Math.floor((height / width) * 360)) : height,
	};
	const [mask, hRG, vRG, hBA, vBA, blend] = shaders;
	// Each horizontal pass reads the same mask, then packs two channels into RGBA8.
	const passes: Stage[] = [
		{
			source: fragment({
				bytes: mask,
				replace: { threshold: "qClock.y" },
			}).replace(/\bsmooth\b/g, "qSmooth"),
			...reduced,
			inputs: { inputTexture: 0 },
			uniforms: {
				color: [0, 93 / 255, 1],
				glowFromAlpha: 0,
				u_Intensity: 0,
				u_Offset: 0,
				u_GrayscaleCorrect: 1.02,
				use_linear_light: 0,
			},
		},
		blurPass({
			bytes: hRG,
			inputTexture: 1,
			horizontal: true,
			maxRadius: 30,
			...reduced,
		}),
		blurPass({
			bytes: vRG,
			inputTexture: 2,
			horizontal: false,
			maxRadius: 30,
			...reduced,
		}),
		blurPass({
			bytes: hBA,
			inputTexture: 1,
			horizontal: true,
			maxRadius: 30.1,
			...reduced,
		}),
		blurPass({
			bytes: vBA,
			inputTexture: 4,
			horizontal: false,
			maxRadius: 30.1,
			...reduced,
		}),
		{
			source: fragment({
				bytes: blend,
				replace: {
					brightness: "qClock.x",
					u_Intensity: "qClock.z",
					u_Offset: "qClock.w",
				},
			}),
			inputs: {
				inputTexture: 0,
				blurTexture1: 3,
				blurTexture2: 5,
				bgTexture: -1,
			},
			uniforms: {
				GlowColor: [0, 135 / 255, 1],
				combine: 0,
				glowUnderSource: 0,
				sourceOpacity: 1,
				hasBgTex: 0,
				lightBackground: 0,
				bgBrightness: 1,
				bgTextureSize: [640, 371],
				u_GrayscaleCorrect: 1.2,
				use_linear_light: 0,
				u_ScreenParams: [width, height, 1 / width, 1 / height],
			},
		},
		sourceOverStage({ layer: 6 }),
	];
	return {
		passes,
		clock: glowClock({ animation, values, width: reduced.width }),
	};
}
export function openBlueFlash(session: LayerSession & { kind: BlueFlashKind }) {
	const graph = blueFlashGraph({
		...session,
		shaders: materialStages(session),
		animation: session.data.animation,
	});
	return openGraphSession({
		...session,
		...graph,
		clockVectors: 4,
		premultiply: { name: "*", rounding: "byte" },
	});
}
