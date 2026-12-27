import { alphaCut } from "./layer-alpha.js";
import type { layerAnimation } from "./layer-animation.js";
import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { layerLayout, nearestAspect } from "./layer-layout.js";
import { simpleChoker } from "./layer-choker.js";
import { roughEdge } from "./layer-rough-edge.js";
import { sequenceCrop } from "./layer-sequence-crop.js";
import { layerElapsed, layerSpeed } from "./layer-session.js";
import { portraitCutout } from "./portrait-cutout.js";
import { fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

const splitStart = 1.5;
const outlineStart = 1.66666666666667;
const accentStart = 2.33333333333333;
const formats = ["1_1", "9_16", "16_9", "3_4", "4_3"];
interface Canvas {
	width: number;
	height: number;
}
export function paperCutImages<T>({
	width,
	height,
	images,
}: Canvas & { images: readonly T[] }) {
	const set = nearestAspect({ aspect: width / height, choices: formats });
	if (images.length !== formats.length * 6)
		throw new Error("Invalid paper image set.");
	const start = formats.indexOf(set) * 6;
	return images.slice(start, start + 6);
}
interface PaperPlan extends Canvas {
	graph: LayerGraph;
	script: Buffer;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	read: ReturnType<typeof layerAnimation>;
}
function paperBorder({ graph, width, height, shaders }: PaperPlan) {
	const input = portraitCutout({
		graph,
		width,
		height,
		bytes: shaders[1],
		threshold: 0.1,
		feather: 0,
	});
	const expanded = simpleChoker({
		graph,
		width,
		height,
		input,
		shaders: shaders.slice(2, 5),
		quality: 0.1,
		amount: -14,
	});
	const paper = roughEdge({
		graph,
		width,
		height,
		input: expanded,
		shaders: shaders.slice(5, 8),
		blurSize: 20,
		offset: 0.25,
		smooth: 0.85,
		contrast: -1,
		noiseScale: 0.01,
		subImpact: 0.6,
		subScale: 56,
		cycle: 2,
	});
	return graph.stage({
		source: fragment({ bytes: shaders[8] }),
		inputs: { u_InputTexture: paper },
		uniforms: {
			u_Color: [1, 0.95893889665604, 0.30196076631546],
			u_Alpha: 1,
			u_Reverse: 0,
			u_Opacity: 1,
			u_blendMode: 0,
		},
	});
}

export function paperCutLayers(options: PaperPlan) {
	const { graph, width, height, shaders, script, values, read } = options;
	const { placement } = layerLayout({
		animation: script,
		graph,
		width,
		height,
	});
	const speed = layerSpeed({ speed: values[0] });
	const scale = (values[1] ?? 0.5) * 2;
	const time = ({ seconds }: Pick<FrameTime, "seconds">) =>
		layerElapsed({ seconds, speed }) % 2.96666666666667;
	const stamp = read({
		name: "LumiAnimSeqLoadAndCrop_819-effect0#seqTime#number",
	});
	const shift = read({ name: "LumiLayer_68-trs#position#vector" });
	const rotation = read({ name: "LumiLayer_68-trs#rotation#number" });
	function indices({ seconds }: Pick<FrameTime, "seconds">) {
		if (!Number.isFinite(seconds) || seconds < 0)
			throw new RangeError("Invalid paper time.");
		const t = stamp({ time: time({ seconds }) });
		return {
			clips: [],
			streams: [Math.min(14, Math.floor(Math.fround(t + 0.5 / 30) * 30))],
		};
	}
	function crop({ id, index }: { id: number; index: number }) {
		const { pose } = placement({ id });
		return sequenceCrop({
			graph,
			width,
			height,
			bytes: shaders[0],
			input: -2 - index,
			dimension: 512,
			edgeType: 3,
			pose: { ...pose, scale: pose.scale * (index === 6 ? 1 : scale) },
		});
	}
	const outlined = graph.during({
		visible: (f) => time(f) >= outlineStart,
		render: () => {
			const border = paperBorder(options);
			const matte = crop({ id: 819, index: 6 });
			const reveal = alphaCut({
				graph,
				layer: border,
				mask: matte,
				inverted: true,
			});
			const subject = portraitCutout({
				graph,
				width,
				height,
				bytes: shaders[1],
			});
			return graph.blend({ background: reveal, foreground: subject });
		},
	});
	function panel({
		index,
		maskId,
		whiteId,
		yellowId,
	}: {
		index: number;
		maskId: number;
		whiteId: number;
		yellowId: number;
	}) {
		const mask = crop({ index, id: maskId });
		const base = alphaCut({ graph, layer: 0, mask });
		const subject = graph.blend({
			background: base,
			foreground: outlined,
			mask: { layer: mask, mode: "alpha" },
			opacity: (f) => Number(time(f) >= outlineStart),
		});
		const white = graph.blend({
			background: subject,
			foreground: crop({ index: index + 1, id: whiteId }),
		});
		return graph.blend({
			background: white,
			foreground: crop({ index: index + 2, id: yellowId }),
			opacity: (f) => Number(time(f) >= accentStart),
		});
	}
	const second = graph.during({
		visible: (f) => time(f) >= splitStart,
		render: () => panel({ index: 3, maskId: 113, whiteId: 114, yellowId: 177 }),
	});
	const first = panel({ index: 0, maskId: 55, whiteId: 57, yellowId: 192 });
	const card = graph.place({
		layer: first,
		pose: (f) => {
			// The opening hold includes its end even at double speed.
			const elapsed = time(f);
			const t = { time: elapsed <= 0.5 ? 0 : elapsed };
			return { x: shift(t) / 540, angle: rotation(t) };
		},
	});
	graph.place({
		layer: second,
		pose: (f) => ({
			x: 283.000015258789 / 540,
			y: 1 - 277.142852783203 / 540,
			scale: 1.01610577568076,
			opacity: Number(time(f) >= splitStart),
		}),
		over: { background: card },
	});
	compositeLastLayer({ graph });
	return { ...graph, indices };
}
