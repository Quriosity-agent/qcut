import { type LayerGraph, type FrameTime } from "./layer-composition.js";
import { pairedShaders, planeGeometry } from "./layer-vertex.js";

export function bendSurface({
	graph,
	screen,
	fragment,
	vertex,
	plane,
	layer,
	axis,
	style,
	amount,
}: {
	graph: LayerGraph;
	screen: number[];
	fragment: Buffer;
	vertex: Buffer;
	plane: Buffer;
	layer: number;
	axis: 0 | 1;
	style: 3 | 11 | 12;
	amount: number | ((frame: FrameTime) => number);
}) {
	// Some styles deform the vertices and leave the fragment coordinates unchanged.
	return graph.stage({
		...pairedShaders({
			fragment,
			vertex,
			mesh: true,
			replace: typeof amount === "number" ? undefined : { u_bend: "qClock.x" },
		}),
		geometry: planeGeometry({ bytes: plane }),
		inputs: { u_inputTex: layer },
		uniforms: {
			u_ScreenParams: screen,
			u_axisVert: axis,
			u_axisFrag: axis,
			u_warpStyleVert: style,
			u_warpStyleFrag: style,
			...(typeof amount === "number" ? { u_bend: amount } : {}),
		},
		clock: typeof amount === "number" ? undefined : (f) => [amount(f)],
	});
}
