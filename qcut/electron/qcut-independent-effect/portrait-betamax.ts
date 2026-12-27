import { hostTimestamp, seekSeconds } from "./effect-clock.js";
import {
	layerGraph,
	layerShader,
	type LayerGraph,
} from "./layer-composition.js";
import { keyedPlateFrame, type ClipPin } from "./layer-video.js";
import { withFeedback } from "./portrait-feedback.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

interface Size {
	width: number;
	height: number;
}
interface Camera extends Size {
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	clip: Pick<ClipPin, "fps" | "frames">;
}

export function betamaxControls({
	width,
	height,
	values,
}: Pick<Camera, "width" | "height" | "values">) {
	const [filter = 1, blur, sharpness, distortion = 1, texture = 1, size = 0] =
		values;
	const amount = Math.fround(blur ?? 0.5);
	const detail = Math.min(width, height) / 1080;
	const reduce = Math.max(width, height) > 500 && Math.min(width, height) > 340;
	function camera({ x, y }: { x: number; y: number }) {
		// Both the relative texture extent and the resize multiply round to float.
		function scaled({ length, target }: { length: number; target: number }) {
			const ratio = Math.fround(
				Math.max(0.01, 1 - (1 - target / length) * amount)
			);
			return Math.max(1, Math.trunc(Math.fround(length * ratio)));
		}
		return {
			width: scaled({ length: width, target: x }),
			height: scaled({ length: height, target: y }),
		};
	}
	return {
		luma: reduce ? camera({ x: 500, y: 500 }) : { width, height },
		chroma: reduce ? camera({ x: 20, y: 480 }) : { width, height },
		target: camera({ x: 330, y: 330 }),
		grade: {
			filterIntensity: filter,
			textureIntensity: texture,
			sizeIntensity: size * 2,
			distortionIntensity: distortion,
		},
		chromaRadius: 4 * amount,
		softRadius: blur === undefined ? 0.5 : amount * 0.5,
		sharpRadius: amount * 0.8,
		sharpGain: sharpness === undefined ? 0.72 : sharpness * 1.42,
		contrast: { strength: 5 * (sharpness ?? 0.5) },
		grid: {
			inputWidth: Math.trunc(width / detail),
			inputHeight: Math.trunc(height / detail),
		},
	};
}

export function betamaxCapture({
	seconds,
	time,
}: {
	seconds: number;
	time: number;
}) {
	return time === 0 || Math.floor(seekSeconds({ seconds }) / 0.033) % 2 === 0;
}
export function betamaxIndex({
	seconds,
	clip,
}: {
	seconds: number;
	clip: Camera["clip"];
}) {
	return keyedPlateFrame({
		seconds,
		sourceTime: hostTimestamp({ seconds }),
		rate: 1,
		clip,
	});
}

function betamaxSignal({
	graph,
	shaders,
	target,
}: {
	graph: LayerGraph;
	shaders: readonly Buffer[];
	target: Size;
}) {
	const [sample, rows, columns] = shaders;
	const u_ScreenParams = screenParams(target);
	const copy = fragment({ bytes: sample });
	function resample({ size, layer }: { size: Size; layer: number }) {
		return graph.stage({
			...size,
			source: copy,
			inputs: { u_albedo: layer },
			uniforms: {},
		});
	}
	const horizontal = fragment({ bytes: rows }),
		vertical = fragment({ bytes: columns });
	function soften({ layer, radius }: { layer: number; radius: number }) {
		const row = graph.stage({
			...target,
			source: horizontal,
			inputs: { u_albedo: layer },
			uniforms: { u_ScreenParams, horzR: radius },
		});
		return graph.stage({
			...target,
			source: vertical,
			inputs: { u_albedo: row },
			uniforms: { u_ScreenParams, vertR: radius },
		});
	}
	return { resample, soften, u_ScreenParams };
}

export function betamaxGraph({ width, height, shaders, values, clip }: Camera) {
	if (shaders.length !== 10) throw new Error("Incomplete betamax material.");
	const graph = layerGraph({ width, height });
	const controls = betamaxControls({ width, height, values });
	const { target } = controls;
	const [grade, sharp, wave, expand, gaussian, contrast, alpha] =
		shaders.slice(3);
	const { resample, soften, u_ScreenParams } = betamaxSignal({
		graph,
		shaders,
		target,
	});
	const field = graph.stage({
		source: layerShader({
			body: `
uniform sampler2D sourceFrame, previous;
void main(){pixel=qClock.x>.5?texture(sourceFrame,vUv):texture(previous,vUv);}
`,
		}),
		inputs: { sourceFrame: 0 },
		history: { previous: { cache: 0, age: 1 } },
		uniforms: {},
		clock: (frame) => [Number(betamaxCapture(frame))],
	});
	const lumaTex = resample({ layer: field, size: controls.luma });
	const reduced = resample({ layer: field, size: controls.chroma });
	const chromaTex = soften({ layer: reduced, radius: controls.chromaRadius });
	const clock = ({ seconds }: { seconds: number }) => [
		seekSeconds({ seconds }),
	];
	const replace = { progress: "qClock.x" };
	const graded = graph.stage({
		...target,
		source: fragment({ bytes: grade, replace }),
		inputs: {
			lumaTex,
			chromaTex,
			filterTex: -2,
			filterChromaSkinTex: -3,
			filterChromaBgTex: -4,
			skinSegTex: -1,
			_MainTex: -5,
		},
		uniforms: { ...controls.grade, u_ScreenParams },
		clock,
	});
	const oriTex = soften({ layer: graded, radius: controls.softRadius });
	const blurTex = soften({ layer: oriTex, radius: controls.sharpRadius });
	const signal = graph.stage({
		...target,
		source: fragment({ bytes: sharp }),
		inputs: { oriTex, blurTex },
		uniforms: { sharpenIntensity: controls.sharpGain },
	});
	const scan = graph.stage({
		...target,
		source: fragment({ bytes: wave, replace }),
		inputs: { u_albedo: signal },
		uniforms: { u_ScreenParams },
		clock,
	});
	const base = graph.stage({
		source: fragment({ bytes: expand }),
		inputs: { u_albedo: scan },
		uniforms: {},
	});
	const detail = graph.stage({
		source: fragment({ bytes: gaussian }),
		inputs: { inputImageTexture: base },
		uniforms: controls.grid,
	});
	const sharpened = graph.stage({
		source: fragment({ bytes: contrast }),
		inputs: { inputImageTexture1: base, inputImageTexture2: detail },
		uniforms: controls.contrast,
	});
	graph.stage({
		source: fragment({ bytes: alpha }),
		inputs: { u_InputTex: base, u_OutputTex: sharpened },
		uniforms: {},
	});
	compositeLastLayer({ graph });
	return {
		...withFeedback({
			graph,
			history: [{ source: field, depth: 1, stride: 1 }],
		}),
		indices: ({ seconds }: { seconds: number }) => [
			betamaxIndex({ seconds, clip }),
		],
	};
}
