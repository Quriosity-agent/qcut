import { adjustCameraGlow } from "./camera-adjust-glow.js";
import { layerGraph } from "./layer-composition.js";
import { liquidMotion, type LiquidSettings } from "./portrait-liquid-motion.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function liquidGraph(
	options: LiquidSettings & {
		width: number;
		height: number;
		shaders: readonly Buffer[];
	}
) {
	const { width, height, shaders, values } = options;
	if (shaders.length !== 11)
		throw new Error("Invalid portrait liquid material.");
	const [noise, cut, light, horizontal, vertical, blend, transform] = shaders;
	const [strength = 1, , spread, luminance, size] = values;
	const graph = layerGraph({ width, height });
	const motion = liquidMotion(options);
	const reduced = ({ divisor }: { divisor: number }) => ({
		width: Math.max(1, Math.floor(width / divisor)),
		height: Math.max(1, Math.floor(height / divisor)),
	});
	const half = reduced({ divisor: 2 });
	const u_ScreenParams = screenParams(options);
	const surface = graph.stage({
		...half,
		source: fragment({
			bytes: noise,
			replace: { uTime: "qClock.x", u_RadiusX: "qClock.y" },
		}),
		inputs: {},
		uniforms: {
			u_ScreenParams: screenParams(half),
			u_Size: [0.35, size === undefined ? 0.07 : 0.045 * (1 + size)],
			u_Gravity: 0.6,
			u_RadiusY: 0.9,
			u_Number: 170,
			u_Pow: 0.5,
		},
		clock: (f) => motion(f).noise,
	});
	const person = graph.stage({
		source: fragment({ bytes: cut }),
		inputs: { u_InputTex: 0, u_MaskTex: -1 },
		uniforms: {},
	});
	const reflect = ({
		input,
		roughness,
		initial,
	}: {
		input: number;
		roughness: number;
		initial: number;
	}) =>
		graph.stage({
			source: fragment({
				bytes: light,
				replace: { u_LightPosition: "qClock.xy", u_LightHeight: "qClock.z" },
			}),
			inputs: { u_MaskTex: surface, u_InputTex: input },
			uniforms: {
				u_ScreenParams,
				u_Specular: 0.1,
				u_Strength: 1.25,
				u_LightIntensity: luminance === undefined ? initial : luminance * 3,
				u_Roughness: roughness,
				u_Ambient: 1,
				u_Metal: 1,
			},
			clock: (f) => motion(f).lamp,
		});
	const dark = reflect({ input: person, roughness: 0.025, initial: 1.79 });
	const soften = ({ matte }: { matte: boolean }) => {
		let input = person;
		for (const [bytes, angle] of [
			[horizontal, 0],
			[vertical, 90],
		] as const) {
			const target =
				matte && angle === 90 ? reduced({ divisor: 4 }) : { width, height };
			input = graph.stage({
				...target,
				source: fragment({ bytes, replace: { u_Strength: "qClock.x" } }),
				inputs: { u_InputTex: input },
				uniforms: {
					u_ScreenParams: screenParams(target),
					u_Angle: angle,
					u_Steps: matte ? 4 : 2.2,
				},
				clock: (f) => [matte ? 8 : motion(f).blur],
			});
		}
		return input;
	};
	const feather = soften({ matte: true });
	const subject = soften({ matte: false });
	const bright = reflect({ input: 0, roughness: 0.07, initial: 2.5 });
	const merged = graph.stage({
		source: fragment({
			bytes: blend,
			replace: {
				u_Center: "qClock.xy",
				u_BlackZoom: "qClock.z",
				u_WhiteZoom: "qClock.w",
				u_MattingZoom2: "qExtra.x",
				u_MattingAlpha: "qExtra.y",
			},
		}),
		inputs: {
			u_BlackMercury: dark,
			u_WhiteMercuryMask: feather,
			u_WhiteMercury: bright,
			u_InputTex: 0,
			u_BgMask: -1,
			u_BlurMatting: subject,
		},
		uniforms: {
			u_ScreenParams,
			u_ROffset: [spread === undefined ? 9.5 : 20.5 * spread, 0],
			u_GOffset: [0, 0],
			u_BOffset: [-36 * (spread ?? 0.5), 0],
			u_MattingZoom1:
				size === undefined ? 0.767 : (1 - size) / 0.85 + size / 1.8,
			u_BlackAlpha: 0.67,
			u_LiquidIntensity: strength,
		},
		clock: (f) => motion(f).blend,
	});
	const layer = graph.stage({
		source: fragment({
			bytes: transform,
			replace: {
				u_Position: "qClock.xy",
				u_Angle: "qClock.z",
				u_Scale: "qClock.ww",
			},
		}),
		inputs: { u_InputTex: merged },
		uniforms: { u_ScreenParams, u_Anchor: [0, 0] },
		clock: (f) => motion(f).transform,
	});
	adjustCameraGlow({
		graph,
		width,
		height,
		layer,
		materials: shaders.slice(7),
		radius: 55.15,
		highlight: [1, 1, 1],
		whiteRamp: true,
		threshold: (f) => motion(f).threshold,
		brightness: (f) => motion(f).power,
	});
	return graph;
}
