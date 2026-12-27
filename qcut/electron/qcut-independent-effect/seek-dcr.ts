import { camcorderDetail, camcorderEdge } from "./camcorder-detail.js";
import { layerGraph } from "./layer-composition.js";
import type { LayerSession } from "./layer-session.js";
import { camcorderLowPass } from "./seek-camcorder.js";
import { fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

export function dcrControls({
	width,
	height,
	values,
}: Pick<LayerSession, "width" | "height" | "values">) {
	const [shift = 0.5, filter, intensity, sticker = 1] = values;
	const reduction = Math.max(1, Math.max(width, height) / 1024);
	const zoom =
		intensity === undefined
			? 0.65
			: 0.5 + 0.8 * Math.sqrt(Math.max(0, 1 - intensity));
	const extent = ({ length }: { length: number }) =>
		Math.max(1, Math.trunc((length / reduction) * zoom));
	return {
		target: {
			width: extent({ length: width }),
			height: extent({ length: height }),
		},
		shift: shift + 0.5,
		intensity: intensity ?? 1,
		filter: filter ?? 1,
		sticker,
		line: filter === undefined ? 0.1 : 0.3 * filter,
		edge: filter === undefined ? 1.5 : filter,
		alpha: intensity === undefined ? 0 : intensity ** 0.2,
		direction: [-2 * (intensity ?? 1) ** 32, 0],
		blur: intensity === undefined ? 0.5 : intensity * 0.5,
		step: intensity ?? 0.5,
		sharpness: intensity === undefined ? 3.9 : intensity * 13,
	};
}

export function dcrGraph({
	width,
	height,
	values,
	shaders,
}: Pick<LayerSession, "width" | "height" | "values"> & { shaders: Buffer[] }) {
	if (shaders.length !== 16) throw new Error("Incomplete DCR camera material.");
	const graph = layerGraph({ width, height });
	const controls = dcrControls({ width, height, values });
	const [scan, smooth, recover, finish, offset, blend] = shaders;
	const [edge, blur, grade, labels, edgeVertex, blurVertex] = shaders.slice(10);
	const size = { baseTexWidth: width, baseTexHeight: height };
	const input = graph.stage({
		source: fragment({ bytes: scan }).replace(
			"texture2D(inputImageTextureLast, uv0)",
			"(qClock.x>.5?srcColor:(qClock.y>.5?vec4(0.):texture(inputImageTextureLast,uv0)))"
		),
		inputs: { inputImageTexture: 0 },
		history: { inputImageTextureLast: { cache: 0, age: 1 } },
		uniforms: {
			...size,
			u_BandW: 0.7,
			u_OffsetX: 40,
			u_Filter: 0,
			u_Scale: controls.shift,
			u_Intensity: controls.intensity,
		},
	});
	const detail = camcorderDetail({
		graph,
		layer: input,
		target: controls.target,
		blur: smooth,
		finish,
		sharpness: 1.5,
		recover: ({ original, softened }) =>
			graph.stage({
				source: fragment({ bytes: recover }).replace(
					"gl_FragColor = edge;",
					"pixel=max(vec4(0.),edge)+texture(blurTexture,vUv);"
				),
				inputs: { inputTexture: original, blurTexture: softened },
				uniforms: { edgeIntensity: 1 },
			}),
	});
	const shifted = graph.stage({
		...controls.target,
		source: fragment({ bytes: offset }),
		inputs: { inputImageTexture: detail },
		uniforms: { ...size, direction: controls.direction },
	});
	const mixed = graph.stage({
		source: fragment({ bytes: blend }),
		inputs: { inputImageTexture: shifted, inputImageTexture3: input },
		uniforms: { u_Alpha: controls.alpha },
	});
	const baseTex = camcorderLowPass({
		graph,
		width,
		height,
		layer: mixed,
		materials: shaders.slice(6, 10),
		blur: controls.blur,
		step: controls.step,
		sharpness: controls.sharpness,
	});
	const edgeTex = camcorderEdge({
		graph,
		layer: baseTex,
		edge,
		blur,
		edgeVertex,
		blurVertex,
	});
	const filtered = graph.stage({
		source: fragment({ bytes: grade }),
		inputs: { baseTex, edgeTex, filterTexture: -1 },
		uniforms: {
			u_AlbedoColor1: [0.01176471, 0.53725493, 1, 1],
			u_AlbedoColor2: [0.41568631, 0, 0.98823529, 1],
			colOffset: 0.5,
			filterIns: controls.filter,
			edgeInt: controls.edge,
		},
	});
	graph.stage({
		source: fragment({ bytes: labels }),
		inputs: {
			inputImageTexture: filtered,
			inputImageTexture1: 0,
			LeftDownTexture: -4,
			LeftUpTexture: -2,
			RightUpTexture: -3,
		},
		uniforms: {
			...size,
			smallWidth: 0.06,
			scale: 1,
			LDoffset: [94.1, 32],
			LUoffset: [34.8, -32],
			RUoffset: [34, 31.8],
			alpha: controls.sticker,
			lineSize: 0.008,
			u_AlbedoColor1: [0.038271, 0.537763774, 0.176278397, 1],
			lineAlpha: controls.line,
		},
	});
	compositeLastLayer({ graph });
	return graph;
}
