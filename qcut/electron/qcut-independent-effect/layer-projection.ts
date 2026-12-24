import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { orbitLens, orbitSource, orbitTransform } from "./layer-orbit.js";

interface PlanePose {
	x?: number;
	y?: number;
	scaleX: number;
	scaleY?: number;
	angle?: number;
	opacity?: number;
}
export function projectionClock({
	aspect,
	pose: { x = 0, y = 0, scaleX, scaleY = scaleX, angle = 0, opacity = 1 },
}: {
	aspect: number;
	pose: PlanePose;
}) {
	const [, , c, s] = orbitTransform({ angle, scale: 100 });
	const f = Math.fround;
	const ax = f(f(scaleX) * f(aspect));
	return [x * aspect, y, f(scaleY) * c, f(scaleY) * s, ax * c, ax * s, opacity];
}

export function projectionLayers({
	graph,
	width,
	height,
	bytes,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	bytes: Buffer;
}) {
	const lens = orbitLens({ width, height });
	const program = orbitSource({
		bytes,
		translated: true,
		animateOpacity: true,
	});
	const lookup = /texture2D\(u_sourceTexture,(\w+)\)/g;
	if (!program.match(lookup))
		throw new Error("Invalid projected texture lookup.");
	const source = program.replace(
		lookup,
		"texture(u_sourceTexture,vec2($1.x,qExtra.w>0.5?1.-$1.y:$1.y))"
	);
	return function project({
		layer,
		base,
		mask,
		blendMode = 0,
		matteMode = 0,
		pose,
	}: {
		layer: number;
		base?: number;
		mask?: number;
		blendMode?: number;
		matteMode?: number;
		pose: PlanePose | ((frame: FrameTime) => PlanePose);
	}) {
		const blend = Number(base !== undefined);
		const matte = Number(mask !== undefined);
		return graph.stage({
			source,
			inputs: {
				u_sourceTexture: layer,
				u_baseTexure: base ?? 0,
				u_maskTexture: mask ?? 0,
			},
			uniforms: {
				...lens,
				u_mirrorEdge: 0,
				u_hasTrs: 1,
				u_hasBlend: blend,
				u_hasMatte: matte,
				u_layerType: 0,
				u_hasSourceTexture: 1,
				u_hasBaseTexture: blend,
				u_layerOpacity: blend,
				u_matteMode: matteMode,
				u_enableMatte: matte,
				u_blendMode: blendMode,
			},
			clock: (frame) => [
				...projectionClock({
					aspect: lens.aspect,
					pose: typeof pose === "function" ? pose(frame) : pose,
				}),
				Number(layer < 0),
			],
		});
	};
}
