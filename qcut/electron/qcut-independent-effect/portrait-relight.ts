import { seekSeconds } from "./effect-clock.js";
import { blurSize, referenceSize } from "./layer-blur.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { lightingKeys } from "./lighting-glow.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

interface RelightPlan {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	script: Buffer;
}

export function relightMotion({
	script,
	speed,
	angle,
	size,
}: {
	script: Buffer;
	speed: number;
	angle: number;
	size: number;
}) {
	const key = lightingKeys({ script });
	const x = key({ name: "ADBE_Position_2_1" });
	const scale = key({ name: "ADBE_Scale_2_2" });
	const rotation = key({ name: "ADBE_Rotate_Z_2_3" });
	const dark = key({ name: "ADBE_Opacity_4_5" });
	const flash = key({ name: "ADBE_IE_db589a16da76979db22003c-0003_1_0" });
	const duration = 3 / (0.5 + Math.fround(speed) * 1.666667);
	const line = 2.178 * ((1 - size) * 0.5 + 0.2) * 293 * 2.8;
	let rate = 0;
	return ({ seconds }: { seconds: number }) => {
		if (!Number.isFinite(seconds) || seconds < 0)
			throw new RangeError("Invalid relight time.");
		const progress = (seekSeconds({ seconds }) % duration) / duration;
		const stamp = { time: progress * 87 };
		const position = x(stamp);
		const turn = rotation(stamp) * 3;
		// The return stroke retains the last horizontal gain measured left of center.
		if (position <= 540) rate = (540 - position) / 540;
		const theta = 6.28 * (0.5 - (angle + turn) / 360);
		// Plate selection uses a 90-frame loop even though the exported AE keys end at 87.
		const frame = Math.floor(progress * 90);
		const strobe = [4, 6, 40].indexOf(frame) + 1;
		return {
			light: [rate, 0.6 * Math.cos(theta), 0.6 * Math.sin(theta), 0.2],
			line: [
				angle - turn,
				line / scale(stamp),
				(position / 540 - 1) * 0.5,
				dark(stamp) / 100,
				flash(stamp),
				strobe,
			],
		};
	};
}

function lineTexture({
	graph,
	width,
	height,
	shaders,
	color,
	blur,
}: Pick<RelightPlan, "width" | "height" | "shaders"> & {
	graph: LayerGraph;
	color: number;
	blur: number;
}) {
	const reference = referenceSize({ width, height });
	const dx = (0.001 * reference) / width;
	const dy = (0.001 * reference) / height;
	const half = blurSize({ width, height, scale: 0.5 });
	const reduced = blurSize({ width, height, scale: 0.4 });
	const sharpX = graph.stage({
		source: fragment({ bytes: shaders[6] }),
		inputs: { u_inputTexture: -7 },
		uniforms: { u_sampleX: 0, u_sigmaX: 0, u_dx: dx, u_borderType: 0 },
	});
	const sharpY = graph.stage({
		...half,
		source: fragment({ bytes: shaders[7] }),
		inputs: { u_inputTexture: -7, u_blurMidTexture: sharpX },
		uniforms: {
			u_sampleY: 0,
			u_sigmaY: 0,
			u_dy: dy,
			u_strength: 0,
			u_borderType: 0,
		},
	});
	const split = graph.stage({
		source: fragment({ bytes: shaders[8] }),
		inputs: { u_inputTexture: sharpY },
		uniforms: { u_offsetX: color <= 0.1 ? color * 0.6 : 0, u_offsetY: 0 },
	});
	const gamma = {
		u_gamma: 2.2,
		u_blurAlpha: 1,
		u_inverseGammaCorrection: 1,
		u_borderType: 0,
	};
	const samples = blur * 30;
	const horizontal = graph.stage({
		...half,
		source: fragment({ bytes: shaders[9] }),
		inputs: { u_inputTexture: split },
		uniforms: {
			...gamma,
			u_sampleX: samples,
			u_stepX: dx * 6,
			u_sigmaX: (dx * 6 * samples) / 2.5,
		},
	});
	return graph.stage({
		...reduced,
		source: fragment({ bytes: shaders[10] }),
		inputs: { u_inputTexture: horizontal },
		uniforms: {
			...gamma,
			u_sampleY: samples,
			u_stepY: dy * 6,
			u_sigmaY: (dy * 6 * samples) / 2.5,
		},
	});
}

export function portraitRelightGraph({
	width,
	height,
	values,
	script,
	shaders,
}: RelightPlan) {
	if (shaders.length !== 12)
		throw new Error("Incomplete portrait relighting material.");
	const [
		intensity = 0.5,
		speed = 0.3,
		size = 0.25,
		rotate = 0,
		color = 0.1,
		filter = 0.5,
		blur = 0.3,
	] = values;
	const hue = Math.max(0, color - 0.1) * 1.111;
	const at = relightMotion({ script, speed, angle: rotate * 360, size });
	let state = at({ seconds: 0 });
	const graph = layerGraph({ width, height });
	let eroded = -1;
	for (const [i, bytes] of shaders.slice(0, 4).entries()) {
		eroded = graph.stage({
			...blurSize({ width, height, scale: i % 2 ? 0.4 : 0.5 }),
			source: fragment({ bytes }),
			inputs: { maskTexture: eroded },
			uniforms: { u_ScreenParams: [width, height], lineSize: 12.8 },
		});
	}
	// The updater selects one directional light, overriding the serialized point preset.
	const light = graph.stage({
		source: fragment({
			bytes: shaders[4],
			replace: { xy_rate: "qClock.x" },
		})
			.replaceAll("u_Light_lightDir[0]", "qClock.yzw")
			.replace(/(u_Light_\w+)\[(?:20|0)\]/g, "$1"),
		inputs: {
			maskTexture_erode: eroded,
			normalTexture: -1,
			inputTexture: 0,
			colorTex: -3,
		},
		uniforms: {
			uv_reverse_open: 1,
			iResolution: [width, height],
			color_bar: hue,
			u_luminance: 0.5,
			NUM_LIGHTS: 1,
			u_Light_lightType: 0,
			u_Light_lightMask: 0.2,
			u_Light_lightColor: [0.3, 0, 1, 1],
			u_Light_diffuseIntensity: intensity / 3,
			u_Light_specularIntensity: intensity / 1.5,
			u_Light_uRoughness: 0.64,
			u_Light_lightDecay: 1,
		},
		clock: ({ seconds }) => {
			state = at({ seconds });
			return state.light;
		},
	});
	const scene = graph.stage({
		source: fragment({ bytes: shaders[5] }),
		inputs: {
			inputTexture1: 0,
			inputTexture2: light,
			matting_sam: -2,
			maskTexture: -1,
			filterTexture: -4,
			filterTexture1: -5,
			filterTexture2: -6,
		},
		uniforms: {
			uv_reverse_open: 1,
			albedo_Intensity: 1 - filter,
			albedo_Color: [1, 1, 1],
			albedo_Rate: 1,
			portrait_protect: 0,
		},
	});
	const line = lineTexture({ graph, width, height, shaders, color, blur });
	const source = fragment({
		bytes: shaders[11],
		replace: {
			u_angle: "qClock.x",
			u_lineScale: "qClock.y",
			u_uvOffset: "qClock.z",
			black_op: "qClock.w",
			u_Intensity: "qExtra.x",
		},
	})
		.replace("#define fTexCoord vUv", "#define fTexCoord vec2(vUv.x,1.-vUv.y)")
		.replace(
			"uniform sampler2D _MainTex2;",
			"uniform sampler2D _MainTex2,strobe1,strobe2,strobe3;"
		)
		.replace(
			"lightRefraction(_MainTex2, fTexCoord, inputColor2)",
			"(qExtra.y==1.?lightRefraction(strobe1,fTexCoord,inputColor2):qExtra.y==2.?lightRefraction(strobe2,fTexCoord,inputColor2):qExtra.y==3.?lightRefraction(strobe3,fTexCoord,inputColor2):lightRefraction(_MainTex2,fTexCoord,inputColor2))"
		);
	graph.stage({
		source,
		inputs: {
			_MainTex: line,
			u_inputTexture: scene,
			u_inputTexture2: 0,
			u_colorTexture: -3,
			_MainTex2: -5,
			strobe1: -8,
			strobe2: -9,
			strobe3: -10,
		},
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			u_minAlpha2: intensity * 0.85,
			u_colorV: hue,
			u_luminance: 0.5,
			u_blackRange: 0.481,
			u_blackSmoothRange: 0.501,
		},
		clock: () => state.line,
	});
	return graph;
}
