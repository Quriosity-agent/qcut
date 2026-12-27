import { resampleBlur } from "./layer-blur.js";
import { camcorderDetail, camcorderTarget } from "./camcorder-detail.js";
import {
	layerGraph,
	layerShader,
	type LayerGraph,
} from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { esFragment, fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";
import { tapeLines } from "./tape-lines.js";
import { vhsClock } from "./vhs-clock.js";
import { vhsLight } from "./vhs-light.js";

interface Settings {
	width: number;
	height: number;
	frameRate: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
}

interface Pass extends Pick<Settings, "width" | "height" | "shaders"> {
	graph: LayerGraph;
	at: ReturnType<typeof vhsClock>;
	amount: number;
}

export function tapeDropout({
	width,
	height,
}: Pick<Settings, "width" | "height">) {
	const ratio = width / height;
	if (ratio > 14 / 9 || ratio <= 21 / 32) return -4;
	if (ratio > 7 / 6 || ratio <= 7 / 8) return -3;
	return -2;
}

function tracking({
	graph,
	width,
	height,
	shaders,
	at,
	amount,
	distortion,
}: Pass & { distortion: number }) {
	const detail = tapeLines({
		graph,
		width,
		height,
		shaders,
		amount,
		blur: 0.48,
		step: 0.9,
		sharpness: 3.6,
		clock: ({ seconds }) => {
			const frame = at({ seconds });
			return [frame.time, 0, 0, 0, 0, 0, frame.width, frame.height];
		},
	});
	const sprite =
		width > height ? "vec2(1.-vUv.y,vUv.x)" : "vec2(vUv.x,1.-vUv.y)";
	return graph.stage({
		source: fragment({
			bytes: shaders[4],
			replace: { u_Alpha: "qClock.x" },
		}).replace("#define fTexCoord vUv", "#define fTexCoord " + sprite),
		inputs: {
			_MainTex: tapeDropout({ width, height }),
			u_InputTex: detail,
			u_GlitchTex: -7,
		},
		uniforms: {
			u_Amount: [-36, 12],
			u_Strength: distortion,
			u_TextureAlpha: amount,
		},
		clock: ({ seconds }) => [at({ seconds }).alpha],
	});
}

function vhsNoise({
	graph,
	width,
	height,
	shaders,
	at,
	amount,
	layer,
}: Pass & { layer: number }) {
	const [noise, split, blur, sharp] = shaders.slice(5);
	const color = graph.stage({
		source: fragment({ bytes: noise, replace: { iTime: "qClock.x" } }),
		inputs: { inputImageTexture: layer },
		uniforms: { rgins: 1 },
		clock: ({ seconds }) => [at({ seconds }).noiseTime],
	});
	// The red offset samples a half-size color plane while noise is still full size.
	const { size: half, reduced: plane } = resampleBlur({
		graph,
		layer,
		width,
		height,
		scale: 0.5,
	});
	const chromatic = graph.stage({
		...half,
		source: fragment({ bytes: split }),
		inputs: { inputImageTexture: plane, noiseTex: color },
		uniforms: {
			u_ScreenParams: screenParams(half),
			x_difSize: 1,
			y_difSize: 1,
			blendMode: 22,
			noiseIns: 0.25,
		},
	});
	const low = graph.stage({
		...half,
		source: fragment({ bytes: blur }),
		inputs: { inputImageTexture: chromatic },
		uniforms: { inputWidth: width, inputHeight: height },
	});
	const signal = graph.stage({
		source: fragment({ bytes: sharp }),
		inputs: { inputImageTexture1: chromatic, inputImageTexture2: low },
		uniforms: { strength: 3.5, inputScale: 1 },
	});
	return graph.stage({
		source: layerShader({
			body: `
uniform sampler2D clean,signal;
uniform float amount;
void main(){pixel=mix(texture(clean,vUv),texture(signal,vUv),amount);}
`,
		}),
		inputs: { clean: layer, signal },
		uniforms: { amount },
	});
}

export function vhsCameraGraph({
	width,
	height,
	values,
	shaders,
	frameRate,
}: Settings) {
	if (shaders.length !== 22) throw new Error("Incomplete VHS material.");
	const [
		luminance = 1,
		amount = 1,
		distortion = 1,
		filter = 1,
		rotate = 0.5,
		speed = 1,
	] = values;
	const graph = layerGraph({ width, height });
	const at = vhsClock({ width, height, speed, frameRate });
	const plan = { graph, width, height, shaders, amount, at };
	const video = tracking({ ...plan, distortion });
	const grain = vhsNoise({ ...plan, layer: video });
	const target = camcorderTarget({ width, height });
	const detail = camcorderDetail({
		graph,
		layer: grain,
		target,
		blur: shaders[9],
		detailBlur: shaders[10],
		finish: shaders[11],
		sharpness: 2.5,
		inputs: { oriTexture: grain },
		uniforms: { u_Alpha: amount },
	});
	const light = vhsLight({
		graph,
		width,
		height,
		layer: detail,
		shaders: shaders.slice(12, 21),
		luminance,
		rotate,
	});
	graph.stage({
		source: esFragment({ bytes: shaders[21] }).replace(
			"out vec4 fragColor;",
			"#define fragColor pixel"
		),
		inputs: { ganTexture: -1, VIDEO: light, u_albedo: -5, u_albedo1: -6 },
		uniforms: { uniAlpha: filter },
	});
	compositeLastLayer({ graph });
	return {
		...graph,
		indices: ({ seconds }: { seconds: number }) => [at({ seconds }).index],
	};
}
