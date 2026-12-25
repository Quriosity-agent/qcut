import { layerGraph, type FrameTime } from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { kineticGlow } from "./layer-kinetic.js";
import { fragment, materialStages } from "./seek-graph.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { compositeLastLayer } from "./source-composite.js";
import { screenParams } from "./seek-edge-pass.js";

export function rippleStrobePlan({
	width,
	height,
	data,
	values,
}: Pick<LayerSession, "width" | "height" | "data" | "values">) {
	const graph = layerGraph({ width, height });
	const stages = materialStages({ data });
	if (stages.length !== 20)
		throw new Error("Incomplete ripple strobe materials.");
	const [fit, x, y, first, blend, second, gx, gy] = stages;
	const [direction, tone] = stages.slice(18);
	const [
		intensity = 0.5,
		speed = 0.33,
		distortion = 0.5,
		luminance = 0.5,
		background = 0.5,
	] = values;
	const rate =
		speed === 0.33
			? 1 / 3
			: speed < 0.33
				? speed * 0.5 + 0.165
				: ((speed - 0.33) / 0.67) * 0.33 + 0.33;
	const weight = 2 * intensity;
	const brightness = weight * 2 * luminance;
	const channel = layerAnimation({
		...data,
		trackTable: "ae_attribute",
		subdivisions: 14,
	});
	const track = ({ name }: { name: string }) => {
		const value = channel({ name });
		return ({ time }: FrameTime) => value({ time: time * 30 });
	};
	const scale = track({ name: "ADBE_Scale_2_6" });
	const opacity = track({ name: "ADBE_Opacity_2_7" });
	const camera = graph.place({
		layer: 0,
		pose: (f) => ({
			scale: scale(f) / 100,
			opacity: (opacity(f) * background) / 50,
		}),
	});
	const screen = screenParams({ width, height });
	// The depth prepass and both glows share the narrow intermediate. The final displacement uses a quarter-resolution target.
	const w = Math.min(width, 360);
	const size = {
		width: w,
		height: Math.max(1, Math.floor((height * w) / width)),
	};
	const reduced = screenParams(size);
	const matte = graph.stage({
		source: fragment({ bytes: fit }),
		inputs: { _MainTex: -1 },
		uniforms: { u_ScreenParams: screen },
	});
	const horiz = graph.stage({
		...size,
		source: fragment({ bytes: x }),
		inputs: { inputImageTexture: matte },
		uniforms: { u_ScreenParams: reduced, blurSize: 2 },
	});
	const quarter = {
		width: Math.max(1, Math.floor(width / 4)),
		height: Math.max(1, Math.floor(height / 4)),
	};
	// Only the vertical depth pass mirrors its taps beyond the texture bounds.
	const depth = graph.stage({
		source: fragment({ bytes: y })
			.replaceAll("texture2D(inputImageTexture,", "tap(")
			.replace(
				"float normpdf",
				"vec4 tap(vec2 p){return texture(inputImageTexture,abs(mod(p-1.,2.)-1.));}\nfloat normpdf"
			),
		inputs: { inputImageTexture: horiz },
		uniforms: { u_ScreenParams: screenParams(quarter), blurSize: 2 },
		...quarter,
	});
	function wave({
		layer,
		bytes,
		strength,
	}: {
		layer: number;
		bytes: Buffer;
		strength: number;
	}) {
		return graph.stage({
			source: fragment({ bytes }),
			inputs: { inputImageTexture: layer, sdfImageTexture: depth },
			uniforms: {
				stepIns: 2,
				waveIns: strength,
				waveProgressIns: 2 * distortion * weight,
				filterIns: 0,
				u_ScreenParams: screen,
			},
		});
	}
	const mixSource = fragment({ bytes: blend });
	function mix({ base, layer }: { base: number; layer: number }) {
		return graph.stage({
			source: mixSource,
			inputs: { u_BaseTexure: base, u_SourceTexture: layer, u_InputTexure: 0 },
			uniforms: { u_NeedBlend: 1, u_BlendMode: 0 },
		});
	}
	const blended = mix({
		base: 0,
		layer: wave({ layer: camera, bytes: first, strength: 1 }),
	});
	let haze = wave({ layer: blended, bytes: second, strength: 0.5 });
	const radius = track({ name: "ADBE_IE_f27e10b94d011bf31c57ec1-0002_1_1" });
	for (const [angle, bytes] of [
		[0, gx],
		[90, gy],
	] as const)
		haze = graph.stage({
			source: fragment({ bytes, replace: { u_Sample: "qClock.x" } }),
			inputs: { u_InputTex: haze },
			uniforms: {
				u_ScreenParams: screen,
				u_Angle: angle,
				u_Steps: 1,
				u_ExpandFlag: 0,
			},
			clock: (f) => [Math.floor(Math.max(0, radius(f) * weight))],
		});
	const level = track({ name: "ADBE_IE_4b0df5c7b7f7374f12ba496-0003_1_2" });
	const under = kineticGlow({
		graph,
		...size,
		stages: stages.slice(8, 12),
		layer: haze,
		whiteRamp: true,
		sourceAlpha: true,
		targetScale: 1,
		radius: 100,
		threshold: () => 0.86,
		intensity: (f) => level(f) * brightness,
	});
	Object.assign(graph.passes[under - 4], size);
	graph.passes[under - 1].uniforms.u_colorB = [
		0.80392158, 0.73333329, 0.886274517,
	];

	const strength = track({ name: "ADBE_IE_6bef21f3d8718ceb19fdaaf-0001_1_3" });
	const lit = splitChannelGlow({
		plan: { graph, width, height },
		layer: under,
		materials: stages.slice(12, 18),
		brightness: (f) => strength(f) * brightness,
		size,
		spread: 0.398,
		threshold: 0.29,
		channels: [1, 1.2, 1.4, 1],
		color: [0.835294127, 0.745098114, 0.909803927],
		mirror: true,
	});
	const amount = track({ name: "ADBE_Motion_Blur_0002_1_5" });
	const angle = track({ name: "ADBE_Motion_Blur_0001_1_4" });
	const streak = graph.stage({
		source: fragment({
			bytes: direction,
			replace: { u_Sample: "qClock.x", u_Angle: "qClock.y" },
		}),
		inputs: { u_InputTexture: lit },
		uniforms: {
			u_ScreenParams: screen,
			u_Steps: 1,
			u_mirrorEdge: 1,
			u_ExpandFlag: 0,
		},
		clock: (f) => [Math.floor(amount(f) * weight), 90 - angle(f)],
	});
	const exposure = track({ name: "ADBE_IE_5a1ff1b7caffac514aaba44-0001_0_0" });
	const filtered = mix({ base: blended, layer: streak });
	const finish = graph.stage({
		source: fragment({ bytes: tone, replace: { u_Intensity: "qClock.x" } }),
		inputs: { u_InputTex: filtered },
		uniforms: {
			u_Alpha: 1,
			u_Offset: 0,
			u_GrayscaleCorrect: 1,
			use_linear_light: 0,
		},
		clock: (f) => [exposure(f) * brightness],
	});
	mix({ base: 0, layer: finish });
	compositeLastLayer({ graph });
	const images = ({ time }: FrameTime) => [
		Math.min(179, Math.floor(time * 60 + 1e-6)),
	];
	return { graph, images, timing: { duration: 3, initialSpeed: rate * 3 } };
}
export function openRippleStrobe(session: LayerSession) {
	return openLayerSession({ ...session, ...rippleStrobePlan(session) });
}
