import { fragment } from "./seek-graph.js";
import {
	layerShader,
	type FrameTime,
	type LayerGraph,
} from "./layer-composition.js";
import { topDownQuad } from "./source-composite.js";

function paperSource({
	bytes,
	flip,
	animated,
}: {
	bytes: Buffer;
	flip: boolean;
	animated: boolean;
}) {
	// The folded edge is a hard coverage test. Keep the squared length as one dot product.
	const source = fragment({
		bytes,
		replace: {
			u_inFoldPosition: "qClock.xy",
			...(animated ? { u_foldRadius: "qClock.z" } : {}),
		},
	}).replace(
		"sqrt((_p1.x * _p1.x) + (_p1.y * _p1.y))",
		"sqrt(dot(_p1.xy, _p1.xy))"
	);
	if (!flip) return source;
	const decl = /uniform\s+sampler2D\s+u_frontTex\s*;/;
	const lookup = /texture2D\(\s*u_frontTex\s*,/;
	if (!decl.test(source) || !lookup.test(source))
		throw new Error("Invalid paper front material.");
	return source
		.replace(
			decl,
			`$&
 vec4 paperFront(vec2 p){return texture(u_frontTex,vec2(p.x,1.-p.y));}
 `
		)
		.replace(lookup, "paperFront(");
}
export function turnPaper({
	graph,
	bytes,
	front,
	back,
	corner,
	radius,
	fold,
	classic = 0,
	face = 0,
}: {
	graph: LayerGraph;
	bytes: Buffer;
	front: number;
	back: number;
	corner: number[];
	radius: number | ((frame: FrameTime) => number);
	fold: (f: FrameTime) => readonly number[];
	classic?: number;
	face?: number;
}) {
	const animated = typeof radius === "function";
	const turn = graph.stage({
		vertex: topDownQuad,
		source: paperSource({ bytes, flip: front < 0, animated }),
		inputs: { u_backTex: back, u_frontTex: front },
		uniforms: {
			u_renderFace: face,
			u_inCornerPosition: corner,
			...(animated ? {} : { u_foldRadius: radius }),
			u_classicUi: classic,
		},
		clock: animated ? (f) => [...fold(f), radius(f)] : fold,
	});
	return graph.stage({
		source: layerShader({
			body: `uniform sampler2D page;
 void main(){ivec2 p=ivec2(gl_FragCoord.xy);p.y=textureSize(page,0).y-1-p.y;pixel=texelFetch(page,p,0);}`,
		}),
		inputs: { page: turn },
		uniforms: {},
	});
}
