import { type LayerGraph, type FrameTime } from "./layer-composition.js";
import { pairedShaders, planeGeometry } from "./layer-vertex.js";

export function preserveBendRadii({ vertex }: { vertex: string }) {
	// The projected radius is squared again. Rounding the intermediate square
	// root before subtracting the radius shifts the fine displacement stripes.
	const start = vertex.indexOf("vec2 _f14(");
	const end = vertex.indexOf("\n}", start);
	if (start < 0 || end < 0)
		throw new Error("Missing curved displacement surface.");
	let body = vertex.slice(start, end);
	for (const [radius, unit, axis] of [
		["param_3", "param_1", "param_2"],
		["param_7", "param_5", "param_6"],
	]) {
		const sum = "_f2(" + unit + ") + _f2(" + axis + ")";
		const square = "_f2(" + radius + ")";
		if (
			!body.includes("float " + radius + " = sqrt(" + sum + ");") ||
			!body.includes(square)
		)
			throw new Error("Invalid curved displacement radius.");
		body = body.replace(square, "(" + sum + ")");
	}
	return vertex.slice(0, start) + body + vertex.slice(end);
}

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
	const shaders = pairedShaders({
		fragment,
		vertex,
		mesh: true,
		replace: typeof amount === "number" ? undefined : { u_bend: "qClock.x" },
	});
	if (style === 12) shaders.vertex = preserveBendRadii(shaders);
	return graph.stage({
		...shaders,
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
