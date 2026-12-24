import { yawTriangles } from "./layer-yaw-edges.js";
import { layerAnimation } from "./layer-animation.js";
import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import { layerLayout } from "./layer-layout.js";
import {
	orbitBindings,
	roundedEdges,
	orbitLens,
	orbitSource,
	orbitTransform,
} from "./layer-orbit.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { LAYER_HEAPED_PRESETS } from "./layer-heaped-presets.js";
export type HeapedKind = (typeof LAYER_HEAPED_PRESETS)[number]["kind"];
export function isHeaped(kind: string): kind is HeapedKind {
	return LAYER_HEAPED_PRESETS.some((p) => p.kind === kind);
}
export function stackClock({
	x,
	y,
	z,
	scale,
	yaw,
	aspect,
	depth,
}: {
	x: number;
	y: number;
	z: number;
	scale: number;
	yaw: number;
	aspect: number;
	depth: number;
}) {
	const [size, , c, ns] = orbitTransform({ angle: yaw, scale });
	return [
		(Math.fround(x) / 270 - 1) * aspect,
		1 - Math.fround(y) / 270,
		-Math.fround(depth) - Math.fround((Math.fround(z) * aspect) / 270),
		size,
		c * aspect,
		-ns * aspect,
		ns,
		c,
	];
}
export function stackScale({ size }: { size?: number }) {
	return size === undefined ? 1 : 0.8 + 0.3 * size;
}
export function photoStack({
	width,
	height,
	animation,
	values: [, size],
	stages: [bytes],
}: Pick<LayerSession, "width" | "height" | "values"> & {
	animation?: Buffer | null;
	stages: readonly Buffer[];
}) {
	const graph = layerGraph({ width, height }),
		track = layerAnimation({ animation });
	const lens = orbitLens({ width, height, fovX: 39.5977527100237 });
	const layout = layerLayout({ width, height, animation, graph });
	const source = roundedEdges({
		source: orbitSource({ bytes, translated: true, yaw: true }),
		spatial: true,
	});
	const amount = stackScale({ size });
	function place({ layer, id }: { layer: number; id: number }) {
		return layout.place({ id, layer, scale: amount });
	}
	function cut({ id, texture }: { id: number; texture: number }) {
		const mask = place({ id, layer: texture });
		return graph.stage({
			source: layerShader({
				body: "uniform sampler2D frame,mask;void main(){pixel=texture(frame,vUv)*texture(mask,vUv).a;}",
			}),
			inputs: { frame: 0, mask },
			uniforms: {},
		});
	}
	function card({
		id,
		layer,
		base,
	}: {
		id: number;
		layer: number;
		base?: number;
	}) {
		const blend = Number(base !== undefined);
		const stem = "LumiLayer_" + id + "-trs" + (blend ? "-blend" : "") + "#";
		const pos = stem + "position#vector";
		const x = track({ name: pos }),
			y = track({ name: pos, axis: 1 }),
			z = track({ name: pos, axis: 2 });
		const angle = track({ name: stem + "orientation#vector", axis: 1 });
		const scale =
			id === 1117 ? () => 100 : track({ name: stem + "scale#vector" });
		return graph.stage({
			source,
			...orbitBindings({ lens, layer, base, alpha: 1 }),
			samples: [
				{
					name: "qCorners",
					width: 3,
					count: 6,
					sample: (f: FrameTime) =>
						yawTriangles({
							pose: stackClock({
								x: x(f),
								y: y(f),
								z: z(f),
								scale: scale(f),
								yaw: angle(f),
								...lens,
							}),
						}),
				},
			],
		});
	}
	// The extra solid in front has zero projected area.
	const tall = cut({ id: 146, texture: -1 });
	const wide = cut({ id: 169, texture: -2 });
	const small = cut({ id: 41, texture: -3 });
	const back = card({ id: 1189, layer: place({ id: 1171, layer: wide }) });
	const right = card({
		id: 1165,
		layer: place({ id: 1148, layer: wide }),
		base: back,
	});
	const middle = card({
		id: 1141,
		layer: place({ id: 1125, layer: tall }),
		base: right,
	});
	const upper = card({
		id: 1213,
		layer: place({ id: 1198, layer: tall }),
		base: middle,
	});
	const left = card({
		id: 1237,
		layer: place({ id: 1223, layer: tall }),
		base: upper,
	});
	const hero = card({
		id: 1117,
		layer: place({ id: 1104, layer: small }),
		base: left,
	});
	const lower = card({
		id: 1261,
		layer: place({ id: 1249, layer: small }),
		base: hero,
	});
	const front = card({
		id: 1285,
		layer: place({ id: 1274, layer: small }),
		base: lower,
	});
	graph.stage(sourceOverStage({ layer: front }));
	return graph;
}
export function openHeaped(session: LayerSession & { kind: HeapedKind }) {
	const graph = photoStack({
		...session,
		stages: materialStages(session),
		animation: session.data.animation,
	});
	return openLayerSession({
		...session,
		graph,
		timing: { speed: session.values[0], duration: 89 / 30 },
	});
}
