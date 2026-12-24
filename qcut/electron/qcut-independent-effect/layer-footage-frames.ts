import { layerShader } from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import { shadowPass } from "./layer-shadow.js";
import type { LayerSession } from "./layer-session.js";
import type { FootagePlan } from "./layer-footage.js";
import { fragment } from "./seek-graph.js";

export function shutter({
	graph,
	layout,
	session,
	stages: [x, y, edge],
}: FootagePlan) {
	const {
		width,
		height,
		data,
		values: [speed],
	} = session;
	const size = {
		width: Math.max(1, Math.floor(width / 10)),
		height: Math.max(1, Math.floor(height / 10)),
	};
	let blur = 0;
	for (const bytes of [x, y]) {
		blur = graph.stage({
			...size,
			source: fragment({ bytes }),
			inputs: { inputImageTexture: blur },
			uniforms: {
				u_ScreenParams: [
					size.width,
					size.height,
					1 + 1 / size.width,
					1 + 1 / size.height,
				],
				blurSize: 86,
			},
		});
	}
	const card = graph.stage({
		source: fragment({ bytes: edge }),
		inputs: { inputImageTexture: 0, blurImageTexture: blur },
		uniforms: {
			u_Cycle: 100,
			u_Offset: [0, 0],
			u_Scale: [0.5, 0.5],
			u_Rotate: 0,
			u_Complexity: 3,
			u_Evolution: 0,
			u_SubImpact: 0.5,
			u_SubScale: 50,
			u_SubRotate: 0,
			u_SubOffset: [0, 0],
			u_Brightness: 0,
			u_Contrast: -1,
			blurSize: 86,
			edgeOffset: 0.73,
			edgeSmooth: 1,
		},
	});
	const channel = layerAnimation(data);
	let background = 0;
	for (const [index, id] of [1144, 1127, 1128].entries()) {
		const prefix = "LumiLayer_" + id + "-trs-blend#";
		const [dx, dy, scale, parentX] = [
			"position",
			"position",
			"scale",
			"p0_position",
		].map((name, i) =>
			channel({ name: prefix + name + "#vector", axis: i === 1 ? 1 : 0 })
		);
		background = graph.place({
			layer: card,
			pose: (f) => ({
				x: (dx(f) + parentX(f) - 50) / 1080,
				y: 1 - (dy(f) + 1010) / 1080,
				pivotX: 0,
				pivotY: 0,
				scale: scale(f) / 100,
				opacity: Number(f.time >= index + 1 / 6),
			}),
			over: { background },
		});
	}
	graph.blend({ background, foreground: layout.place({ id: 759, layer: -1 }) });
	// Rounding to 89/30 moves all three shutters to the other side of a Bezier midpoint after 30 loops.
	return { timing: { speed, duration: 2.96666666666667 } };
}
export function meadow({ graph, session, layout }: FootagePlan) {
	const {
		profile: { clips = [] },
		values: [speed, size = 0.5],
	} = session;
	const { place, placement } = layout;
	const name = placement({ id: 2062 }).name;
	const format = frameIndex({ name });
	const scale = 2 * size;
	const border = graph.place({
		layer: place({ id: 2062, layer: -4 }),
		pose: { scale },
		over: { background: 0 },
	});
	// The intensity slider targets a disconnected video. Only the staff and note layers reach the output.
	const score = graph.place({
		layer: place({ id: 2042, layer: -6 }),
		pose: { scale },
		over: { background: border, mode: "screen" },
	});
	let ornament = graph.blend({
		background: place({ id: 1949, layer: -5 }),
		foreground: place({ id: 2936, layer: -5 }),
	});
	for (const [left, right, layer] of [
		[2806, 2840, -2],
		[2808, 2841, -3],
		[2809, 2842, -3],
		[2811, 2843, -1],
	]) {
		ornament = graph.blend({
			background: ornament,
			foreground: place({ id: left, layer }),
		});
		ornament = graph.place({
			layer: place({ id: right, layer }),
			pose: { scaleX: -1 },
			over: { background: ornament },
		});
	}
	graph.place({
		layer: ornament,
		pose: { scale },
		over: { background: score },
	});
	const portrait = ["9_16", "5.8", "3_4"].includes(name);
	return {
		...selectImages({ session, indices: [0, 1, 2, 3 + format] }),
		timing: { speed, primeOnce: true },
		clips: [clips[portrait ? 0 : 1]],
	};
}

const layouts = [
	"1_1",
	"16_9",
	"1.85_1",
	"2_1",
	"2.35_1",
	"3_4",
	"4_3",
	"5.8",
	"9_16",
];
function frameIndex({ name }: { name: string }) {
	const index = layouts.indexOf(name);
	if (index < 0) throw new Error("Unsupported footage aspect.");
	return index;
}
function selectImages({
	session,
	indices,
}: {
	session: LayerSession;
	indices: number[];
}) {
	const { profile, data } = session;
	if (indices.some((i) => !profile.textures[i] || !data.textures[i]))
		throw new Error("Missing footage texture.");
	return {
		premultiply: { name: "*", rounding: "byte" as const },
		profile: { ...profile, textures: indices.map((i) => profile.textures[i]) },
		data: { ...data, textures: indices.map((i) => data.textures[i]) },
	};
}
export function pearl({ graph, session, layout, stages }: FootagePlan) {
	const {
		values: [speed, size = 0.5],
		width,
		height,
		data,
	} = session;
	const { place, placement } = layout;
	const name = placement({ id: 4283 }).name;
	const format = frameIndex({ name });
	const scale = 2 * size;

	const border = shadowPass({
		graph,
		width,
		height,
		layer: place({ id: 4283, layer: -6 }),
		mask: -1,
		materials: stages,
		angle: 417,
		distance: 0,
		opacity: 0.29,
		radius: 48,
		color: [43 / 255, 43 / 255, 43 / 255, 1],
	});
	const mask = place({ id: 4293, layer: -7 });
	const image = graph.place({ layer: 0, pose: { scale: 0.86 } });
	const cut = graph.stage({
		source: layerShader({
			body: "uniform sampler2D img,mask;void main(){pixel=texture(img,vUv)*texture(mask,vUv).a;}",
		}),
		inputs: { img: image, mask },
		uniforms: {},
	});
	let frame = graph.blend({ background: cut, foreground: border });
	for (const [id, layer] of [
		[4295, -2],
		[4298, -8],
		[4300, -9],
		[4302, -3],
		[4304, -4],
	]) {
		frame = graph.blend({
			background: frame,
			foreground: place({ id, layer }),
		});
	}
	const background = graph.place({
		layer: frame,
		pose: { scale },
		over: { background: place({ id: 3368, layer: -5 }) },
	});
	let flash = place({ id: 4479, layer: -10 });
	for (const id of [4480, 4481, 4482]) {
		flash = graph.blend({
			background: flash,
			foreground: place({ id, layer: -10 }),
			mode: "screen",
		});
	}
	const opacity = layerAnimation(data)({
		name: "LumiLayer_4495-trs-blend#opacity#number",
	});
	graph.place({
		layer: flash,
		pose: (f) => ({ scale, opacity: opacity(f) / 100 }),
		over: { background, mode: "screen" },
	});
	return {
		...selectImages({
			session,
			indices: [0, 1, 2, 3, 4, 5 + format, 14 + format],
		}),
		timing: { speed, loopStart: 0.04 },
	};
}
