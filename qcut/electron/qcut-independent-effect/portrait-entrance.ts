import type { PORTRAIT_ENTRANCES } from "./portrait-entrance-presets.js";
import type { StrokeOptions } from "./contour-sprites.js";
import { containerFrame, primedClipFrame } from "./clip-clock.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { sequenceCrop } from "./layer-sequence-crop.js";
import { layerElapsed, layerSpeed } from "./layer-session.js";
import { expandPolygon, polygonMask } from "./matte-polygon.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

interface EntranceOptions extends StrokeOptions {
	profile: (typeof PORTRAIT_ENTRANCES)[number];
	script: Buffer;
	frameRate: number;
}

export function entranceTracks({
	profile,
	script,
	values,
	frameRate,
}: Pick<EntranceOptions, "profile" | "script" | "values" | "frameRate">) {
	const {
		fps,
		strips: [strip],
	} = profile.streams[0];
	const clip = profile.clips[0];
	const track = layerAnimation({ animation: script });
	const video = track({
		name: "LumiAnimSeqLoadAndCrop_33-effect0#seqTime#number",
	});
	const sequence = track({
		name: "LumiAnimSeqLoadAndCrop_59-effect0#seqTime#number",
	});
	const speed = layerSpeed({ speed: values[0] });
	const phase = ({ seconds }: { seconds: number }) =>
		layerElapsed({ seconds, speed }) % 3;
	return {
		phase,
		indices: ({ seconds }: { seconds: number }) => {
			const time = phase({ seconds });
			const index = Math.floor(
				Math.fround(sequence({ time }) + 0.5 / fps) * fps
			);
			const frame = primedClipFrame({
				seconds,
				period: 3 / speed,
				frameRate,
				position: ({ time: stamp }) => {
					const elapsed = layerElapsed({ seconds: stamp, speed });
					return {
						lap: Math.floor(elapsed / 3),
						offset: containerFrame({
							...clip,
							seconds: video({ time: elapsed % 3 }),
						}),
					};
				},
			});
			return { streams: [index % strip.frames], clips: [frame] };
		},
	};
}

export function entranceGraph(options: EntranceOptions) {
	const { width, height, maskWidth, maskHeight, values, shaders } = options;
	if (
		shaders.length !== 5 ||
		values.some((value) => value !== undefined && !(value >= 0 && value <= 1))
	)
		throw new RangeError("Invalid entrance material.");
	const graph = layerGraph({ width, height });
	const { indices } = entranceTracks(options);
	const reduced = {
		width: Math.max(1, Math.floor(width * 0.7)),
		height: Math.max(1, Math.floor(height * 0.7)),
	};
	const data = polygonMask({ ...reduced, maskWidth, maskHeight });
	const [, range = 0.5, color = 0.25] = values;
	const amount = (range * 200) / 101;
	let active = false;
	const outline = graph.during({
		visible: () => active && amount >= 0.001,
		render: () => {
			const mask = graph.stage({
				...reduced,
				inputs: { packedMask: -2 },
				source: layerShader({ body: expandPolygon }),
				uniforms: {},
			});
			function dilate({
				input,
				bytes,
				size,
			}: {
				input: number;
				bytes: Buffer;
				size: { width: number; height: number };
			}) {
				return graph.stage({
					...size,
					inputs: { u_inputImageTexture: input },
					source: fragment({ bytes }),
					uniforms: { u_ScreenParams: screenParams(size), u_blurSize: amount },
				});
			}
			const first = dilate({
				input: mask,
				bytes: shaders[1],
				size: { width, height },
			});
			return dilate({ input: first, bytes: shaders[2], size: reduced });
		},
	});
	const actor = graph.stage({
		source:
			fragment({ bytes: shaders[3] }).replace(
				"void main()",
				"void colorOutline()"
			) +
			"\nvoid main(){ colorOutline(); pixel.rgb=min(vec3(1.),pixel.rgb)*pixel.a; }",
		inputs: {
			u_lineMaskTex: outline,
			u_oriTex: 0,
			u_skinTex: -1,
			u_tempResultTex: 0,
			u_maskTex: 0,
		},
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			u_lineOpacity: 1,
			u_hasLine: 1,
			u_lineSize: amount,
			u_isTex: 0,
			u_backOpacity: 0,
			u_maskOpacity: 0,
			u_maskColor: [1, 1, 1, 1],
			u_lineColor: [4 * color, 4 * color, 4 * color * (61 / 255), 1],
		},
	});
	const crop = {
		graph,
		width,
		height,
		bytes: shaders[0],
		edgeType: 3,
		pose: { x: 0.5, y: 0.5, pivotX: 0.5, pivotY: 0.5, scale: 1 },
	};
	const backdrop = sequenceCrop({
		...crop,
		input: -4,
		dimension: options.profile.clips[0].width,
		sourceHeight: options.profile.clips[0].height,
	});
	const portrait = graph.blend({ background: backdrop, foreground: actor });
	const decals = sequenceCrop({
		...crop,
		input: -3,
		dimension: options.profile.streams[0].strips[0].width,
	});
	graph.blend({ background: portrait, foreground: decals });
	let previous: Uint8Array | undefined;
	return {
		...graph,
		indices,
		data,
		update({ bytes }: { bytes: Uint8Array }) {
			active = data.update({ mask: previous ?? bytes });
			previous ??= new Uint8Array(bytes.length);
			previous.set(bytes);
		},
	};
}
