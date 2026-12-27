import { faceCardTracker } from "./face-card.js";
import type { FacePropSample } from "./face-prop-transform.js";
import type { FrameTime, LayerGraph } from "./layer-composition.js";
import type { layerAnimation } from "./layer-animation.js";
import { layerLayout } from "./layer-layout.js";
import { roughEdge } from "./layer-rough-edge.js";
import { sequenceCrop } from "./layer-sequence-crop.js";
import { portraitCutout } from "./portrait-cutout.js";
import { fragment } from "./seek-graph.js";
import type { PORTRAIT_MARKS } from "./portrait-mark-presets.js";

interface HeartLayers {
	graph: LayerGraph;
	width: number;
	height: number;
	script: Buffer;
	shaders: readonly Buffer[];
	streams: (typeof PORTRAIT_MARKS)[0]["streams"];
	time: (frame: Pick<FrameTime, "seconds">) => number;
	read: ReturnType<typeof layerAnimation>;
	readFace?: () => FacePropSample | null;
}

export function heartLayers({
	graph,
	width,
	height,
	script,
	shaders,
	streams,
	time,
	read,
	readFace,
}: HeartLayers) {
	const track = faceCardTracker({
		width,
		height,
		anchor: "bridge",
		values: [],
	});
	const { placement } = layerLayout({
		animation: script,
		width,
		height,
		graph,
	});
	const ids = [115, 117, 63, 504];
	const slots = [0, 0, 1, 2];
	const channels = ids.map((id, j) => {
		const index = slots[j];
		const { pose } = placement({ id });
		const {
			fps,
			strips: [{ frames, width: dimension }],
		} = streams[index];
		const key = "LumiAnimSeqLoadAndCrop_" + id + "-effect0#";
		const stamp = read({ name: key + "seqTime#number" });
		const strength =
			index === 0 ? undefined : read({ name: key + "globalOpacity#number" });
		const start = j % 2 === 1 ? 1.5 : 0;
		return {
			index: ({ t }: { t: number }) => {
				const frame = Math.floor(
					Math.fround(stamp({ time: t }) + 0.5 / fps) * fps
				);
				return index === 0 ? frame % frames : Math.min(frames - 1, frame);
			},
			layer: () =>
				sequenceCrop({
					graph,
					width,
					height,
					bytes: shaders[0],
					input: -2 - index,
					edgeType: 3,
					dimension,
					pose,
					opacity: (f) => {
						const t = time(f);
						if (t < start || t >= start + frames / fps) return 0;
						return strength ? strength({ time: t }) : 1;
					},
				}),
		};
	});
	function indices({ seconds }: { seconds: number }) {
		if (!Number.isFinite(seconds) || seconds < 0)
			throw new RangeError("Invalid portrait time.");
		const t = time({ seconds });
		return {
			clips: [],
			streams: [
				channels[t < 1.5 ? 0 : 1].index({ t }),
				channels[2].index({ t }),
				channels[3].index({ t }),
			],
		};
	}
	const arrow = graph.blend({
		background: channels[0].layer(),
		foreground: channels[1].layer(),
	});
	const subject = portraitCutout({
		graph,
		width,
		height,
		bytes: shaders[1],
		threshold: 0.1,
		feather: 0.28691983122363,
		maskAlpha: true,
	});
	const opacity = read({ name: "LumiFill_76-effect1#opacity#number" });
	const fill = graph.stage({
		source: fragment({ bytes: shaders[2], replace: { u_Opacity: "qClock.x" } }),
		inputs: { u_InputTexture: subject },
		uniforms: {
			u_Color: [1, 8 / 255, 8 / 255],
			u_Alpha: 1,
			u_Reverse: 0,
			u_blendMode: 0,
		},
		clock: (f) => [opacity({ time: time(f) })],
	});
	const outline = roughEdge({
		graph,
		width,
		height,
		input: fill,
		shaders: [shaders[4], shaders[3], shaders[5]],
		blurSize: 19,
		offset: 0.29,
		smooth: 0.35,
		contrast: 1,
		subImpact: 0.6,
		subScale: 56,
	});
	const sticker = graph.place({
		layer: arrow,
		over: { background: 0 },
		pose: () => track({ sample: readFace?.() ?? null }),
	});
	const player = graph.blend({
		background: sticker,
		foreground: outline,
		offset: [-1 / 540, 1 / 540],
		// The two bar textures both include the cut. The released base slot then contains the unshifted sticker.
		opacity: (f) => (time(f) === 1.5 ? 0 : 1),
	});
	const bars = graph.blend({
		background: channels[2].layer(),
		foreground: channels[3].layer(),
	});
	const panel = graph.blend({ background: player, foreground: bars });
	// The same arrow is drawn in face space and over the finished panel.
	graph.blend({ background: panel, foreground: arrow });
	return { ...graph, indices };
}
