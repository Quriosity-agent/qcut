import { dvDetail } from "./dv-passes.js";
import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

export function tapeLines({
	graph,
	width,
	height,
	shaders,
	clock,
	blur,
	step,
	sharpness,
	amount,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	shaders: readonly Buffer[];
	clock: ({ seconds }: { seconds: number }) => readonly number[];
	blur: number;
	step: number;
	sharpness: number;
	amount?: number;
}) {
	const [line, vertical, blurX, blurY] = shaders;
	const dimensions = { inputWidth: width, inputHeight: height };
	const soft = {
		...dimensions,
		blurSize: blur,
	};
	const h = graph.stage({
		clockSize: true,
		clock,
		source: fragment({ bytes: line, replace: { myTime: "qClock.x" } }),
		inputs: { inputImageTexture: 0 },
		uniforms: {
			...soft,
			line0: 0.004,
			line1: 0.003,
			line2: 0.005,
			line3: 0.003,
			line4: 0.005,
			u_AlbedoColor1: [0.70269388, 0.333337903, 0.7470783, 0.594453216],
			u_AlbedoColor2: [0.446471006, 0.860457003, 0.346404105, 0.441828012],
		},
	});
	const v = graph.stage({
		clockSize: true,
		clock,
		source: fragment({ bytes: vertical }),
		inputs: { inputImageTexture: h },
		uniforms: soft,
	});
	const [horizontal, finish] = dvDetail({
		width,
		height,
		x: blurX,
		y: blurY,
		input: v,
		step,
		sharpness,
	});
	graph.stage(horizontal);
	if (amount !== undefined) {
		finish.inputs.oriTexture = 0;
		finish.uniforms.u_Alpha = amount;
	}
	return graph.stage(finish);
}
