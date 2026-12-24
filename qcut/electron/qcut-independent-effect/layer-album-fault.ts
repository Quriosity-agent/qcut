import { layerShader } from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import { layerLayout } from "./layer-layout.js";
import { blurKernel, referenceSize, resampleBlur } from "./layer-blur.js";
import { fragment } from "./seek-graph.js";
import type { AlbumPlan } from "./layer-album.js";

export function edgeFade({
	midpoint,
	aspect,
}: {
	midpoint: number;
	aspect: number;
}) {
	const limit = 0.96 - 0.7 * aspect;
	const tail = 1 - aspect;
	const factor =
		0.2 * limit <= tail
			? 1
			: 1 +
				((0.1 / Math.sqrt(aspect) - 1) * (0.2 * limit - tail)) / (limit - tail);
	const feather =
		0.5 * factor * (1 - 0.46508 * midpoint ** 5.21286 - 0.33492 * midpoint);
	const scale = -6.09 * aspect ** 0.881 + 0.86 + 5.33 * aspect;
	return [
		midpoint * (0.5 + 0.15 * midpoint) * (0.96 + 0.04 * scale),
		0.5 - 0.17 * feather * feather,
		1 / (0.38 * feather + 0.01),
	];
}
export function multipleFault(plan: AlbumPlan) {
	const { width, height, graph, stages } = plan;
	const u_ScreenParams = [width, height, 1 + 1 / width, 1 + 1 / height];
	const aspect = Math.min(width, height) / Math.max(width, height);
	const track = layerAnimation(plan);
	const place = layerLayout(plan).place;
	const point = ({ layer, axis }: { layer: string; axis: number }) =>
		track({ name: "LumiLayer_" + layer + "#position#vector", axis });
	const x = point({ layer: "27-trs", axis: 0 }),
		y = point({ layer: "27-trs", axis: 1 });
	const x2 = point({ layer: "30-trs-blend", axis: 0 }),
		y2 = point({ layer: "30-trs-blend", axis: 1 });
	const midpoint = track({ name: "LumiVignette_31-effect0#midpoint#number" });
	const amount = track({
		name: "LumiDirectionalBlurs_28-effect0#blurIntensity#number",
	});
	const scale = track({ name: "LumiLayer_28-trs-blend#scale#vector" });
	const opacity = track({ name: "LumiLayer_28-trs-blend#opacity#number" });
	const shade = graph.stage({
		source: fragment({
			bytes: stages[0],
			replace: {
				u_midpoint: "qClock.x",
				u_featherPivot: "qClock.y",
				u_featherPower: "qClock.z",
			},
		}),
		uniforms: {
			u_ScreenParams,
			u_geometricMeanSize: Math.sqrt(width * height) / aspect ** 0.25,
			u_halfDiagonalLength: Math.SQRT1_2,
			u_center: [0.5, 0.5],
			u_roundness: -0.2,
			u_color: [0, 0, 0],
			u_opacity: 0.956903969,
			u_transparent: 0,
			u_highlight: 0,
		},
		inputs: { u_inputTexture: 0 },
		clock: (f) => edgeFade({ midpoint: midpoint(f), aspect }),
	});
	const desaturated = graph.stage({
		source: fragment({ bytes: stages[1] }),
		inputs: { u_inputTexture: 0 },
		uniforms: { u_intensity: 0.34 },
	});
	function direction({ scale }: { scale: number }) {
		const reduced = resampleBlur({
			graph,
			width,
			height,
			layer: 0,
			scale,
		}).reduced;
		return graph.stage({
			source: fragment({
				bytes: stages[2],
				replace: {
					u_sample: "qClock.x",
					u_sigma: "qClock.y",
					u_stepX: "qClock.z",
				},
			}),
			inputs: { u_inputTexture: reduced },
			uniforms: {
				u_ScreenParams,
				u_stepY: 0,
				u_spaceDither: 0,
				u_borderType: 0,
				u_directionNum: 1,
				u_exposure: 1,
			},
			clock: (f) => {
				const value = amount(f);
				const { samples } = blurKernel({ amount: value, direction: true });
				return [
					samples,
					value / 3000,
					((-value / 1000 / Math.max(samples, 0.00001)) * referenceSize(plan)) /
						width,
				];
			},
		});
	}
	const fine = direction({ scale: 0.8 }),
		coarse = direction({ scale: 0.7 });
	const blurred = graph.stage({
		source: layerShader({
			body: "uniform sampler2D fineImage,coarseImage;void main(){pixel=qClock.x>0.?texture(fineImage,vUv):texture(coarseImage,vUv);}",
		}),
		inputs: { fineImage: fine, coarseImage: coarse },
		uniforms: {},
		clock: (f) => [Number(amount(f) <= 10)],
	});
	let background = graph.place({
		layer: 0,
		pose: (f) => ({
			x: x(f) / 800,
			y: 1 - y(f) / 800,
			scale: 1.25,
			opacity: Number(f.time >= 2.4),
		}),
	});
	background = graph.place({
		layer: shade,
		pose: (f) => ({
			x: 498.945374 / 800,
			scale: 1.32,
			opacity: Number(f.time >= 1.8 && f.time <= 2.4),
		}),
		over: { background },
	});
	background = graph.place({
		layer: desaturated,
		pose: (f) => ({
			x: x2(f) / 800,
			y: 1 - y2(f) / 800,
			scale: 1.5,
			opacity: Number(f.time >= 1.12 && f.time <= 1.8),
		}),
		over: { background },
	});
	background = graph.blend({
		foreground: desaturated,
		background,
		opacity: (f) => Number(f.time >= 0.76 && f.time <= 1.12),
	});
	background = graph.place({
		layer: blurred,
		pose: (f) => ({ scale: scale(f) / 100, opacity: opacity(f) / 100 }),
		over: { background },
	});
	background = graph.blend({
		background,
		foreground: place({ id: 84, layer: -1 }),
		mode: "add",
	});
	graph.blend({
		background,
		foreground: place({ id: 103, layer: -2 }),
		opacity: (f) => Number(f.time >= 1.72 && f.time <= 1.88),
	});
}
