import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

export function filmLut({
	graph,
	bytes,
	layer,
	table,
	amount,
}: {
	graph: LayerGraph;
	bytes: Buffer;
	layer: number;
	table: number;
	amount: number;
}) {
	const source = fragment({ bytes });
	const taps = /texture2D\(_p0, (_t[45])\)/g;
	if (source.match(taps)?.length !== 2)
		throw new Error("Unexpected film lookup table.");
	return graph.stage({
		source: source.replaceAll(taps, "texture(_p0,vec2($1.x,1.-$1.y))"),
		inputs: { inputImageTexture: layer, inputImageTexture2: table },
		uniforms: { uniAlpha: amount },
	});
}
