import type { ClipPin } from "./layer-video.js";
import { layerLayout } from "./layer-layout.js";
import { layerAnimation } from "./layer-animation.js";
import { layerElapsed, layerSpeed } from "./layer-session.js";
import { sequenceCrop } from "./layer-sequence-crop.js";
import { primedClipFrame } from "./clip-clock.js";
import { temperatureMatrix } from "./plate-temperature.js";
import type { LayerGraph } from "./layer-composition.js";
import { portraitCutout } from "./portrait-cutout.js";
import { fragment } from "./seek-graph.js";

function backgroundPlate({ aspect }: { aspect: string }) {
	switch (aspect) {
		case "9_16":
		case "5.8":
			return 1;
		case "2_1":
		case "2.35_1":
			return 2;
		default:
			return 0;
	}
}

export function pinkBackground({
	graph,
	width,
	height,
	frameRate,
	values,
	script,
	shaders,
	clips,
	read,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	frameRate: number;
	values: readonly (number | undefined)[];
	script: Buffer;
	shaders: readonly Buffer[];
	clips: readonly ClipPin[];
	read: ReturnType<typeof layerAnimation>;
}) {
	const { placement } = layerLayout({
		animation: script,
		width,
		height,
		graph,
	});
	const { pose, name, edge } = placement({ id: 1915 });
	const plate = backgroundPlate({ aspect: name });
	const clip = clips[plate];
	if (!clip) throw new Error("Missing portrait background.");
	const [rate, intensity = 0.5, color = 0.5] = values;
	const speed = layerSpeed({ speed: rate });
	const opacity = read({ name: "LumiLayer_1915-trs-blend#opacity#number" });
	const footage = read({
		name: "LumiAnimSeqLoadAndCrop_1915-effect0#seqTime#number",
	});
	const cycle = 3;
	const offset = ({ seconds }: { seconds: number }) =>
		layerElapsed({ seconds, speed });
	const requestedFrame = ({ elapsed }: { elapsed: number }) =>
		Math.round(footage({ time: elapsed % cycle }) * clip.fps);
	const background = sequenceCrop({
		graph,
		width,
		height,
		input: -2,
		bytes: shaders[2],
		dimension: plate === 2 ? 799 : clip.width,
		sourceHeight: clip.height,
		edgeType: edge === "empty" ? 3 : 0,
		pose,
	});
	const [u_redVec3, u_greenVec3, u_blueVec3] = temperatureMatrix({
		temperature: 0.254 + 2 * color - 1,
		tint: 0.5,
	});
	const tinted = graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: { u_inputTexture: background },
		uniforms: { u_redVec3, u_greenVec3, u_blueVec3 },
	});
	const backdrop = graph.blend({
		background: 0,
		foreground: tinted,
		mode: "screen",
		opacity: ({ seconds }) =>
			Math.max(
				0,
				Math.min(
					1,
					opacity({ time: offset({ seconds }) % cycle }) / 100 +
						2 * intensity -
						1
				)
			),
	});
	const foreground = portraitCutout({
		graph,
		width,
		height,
		bytes: shaders[0],
		feather: 1,
	});
	graph.blend({ background: backdrop, foreground });
	return {
		...graph,
		activeClips: [clip],
		indices: ({ seconds }: { seconds: number }) => {
			const current = offset({ seconds });
			// Full-length plates wrap without re-priming. Shorter clips hold their last sample and restart the decoder.
			if (clip.frames === clip.fps * cycle && current >= cycle) {
				return {
					clips: [requestedFrame({ elapsed: current }) % clip.frames],
					streams: [],
				};
			}
			const frame = primedClipFrame({
				frameRate,
				seconds,
				period: cycle / speed,
				position: ({ time }) => {
					const elapsed = offset({ seconds: time });
					return {
						lap: Math.floor(elapsed / cycle),
						offset: Math.min(clip.frames - 1, requestedFrame({ elapsed })),
					};
				},
			});
			return { clips: [frame], streams: [] };
		},
	};
}
