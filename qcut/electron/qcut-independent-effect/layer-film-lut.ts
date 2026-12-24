import type { LayerGraph, FrameTime } from "./layer-composition.js";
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
	amount: number | ((frame: FrameTime) => number);
}) {
	const source = fragment({
		bytes,
		replace: typeof amount === "number" ? {} : { uniAlpha: "qClock.x" },
	});
	const taps = /texture2D\((_p0|filterTex), (_t[45]|_229|_232)\)/g;
	const pair = Array.from(
		source.matchAll(taps),
		([, table, uv]) => table + "." + uv
	).join(",");
	if (pair !== "_p0._t4,_p0._t5" && pair !== "filterTex._229,filterTex._232")
		throw new Error("Unexpected film lookup table.");
	return graph.stage({
		source: source.replaceAll(taps, "texture($1,vec2($2.x,1.-$2.y))"),
		inputs: { inputImageTexture: layer, inputImageTexture2: table },
		uniforms: typeof amount === "number" ? { uniAlpha: amount } : {},
		clock: typeof amount === "number" ? undefined : (f) => [amount(f)],
	});
}
