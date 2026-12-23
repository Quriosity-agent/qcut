import {
	layerGraph,
	colorToAlpha,
	type LayerGraph,
} from "./layer-composition.js";
import {
	openLayerSession,
	imageIndex,
	type LayerSession,
} from "./layer-session.js";
import { LAYER_SCENE_PRESETS } from "./layer-scene-presets.js";
import { SUMMER_LAYOUTS, BLOSSOM_LAYOUTS } from "./layer-scene-layouts.js";
import { closestLayout, trackValue } from "./layer-keys.js";
import { remap } from "./plate.js";

export type SceneKind = (typeof LAYER_SCENE_PRESETS)[number]["kind"];

export function vinylPose({ time }: { time: number }) {
	const intro = trackValue({
		time,
		keys: [{ start: 0, end: 1, from: 0, to: 360 }],
	});
	const angle = trackValue({
		time,
		keys: [{ start: 1, end: 2.96, from: 360, to: 60 }],
	});
	const scale = trackValue({
		time,
		keys: [
			{ start: 0, end: 1, from: 0.1, to: 0.5 },
			{ start: 1, end: 2.96, from: 0.5, to: 5 },
		],
	});
	return { intro, angle, scale };
}

function vinyl({ graph }: { graph: LayerGraph }) {
	const image = graph.place({
		layer: 0,
		fit: "fill",
		pose: ({ time }) => ({ angle: vinylPose({ time }).intro }),
	});
	const mask = graph.place({
		layer: -1,
		fit: "fill",
		pose: ({ time }) => vinylPose({ time }),
	});
	const disc = graph.place({
		layer: -2,
		fit: "fill",
		pose: ({ time }) => {
			const { intro, angle, scale } = vinylPose({ time });
			return { angle: time < 1 ? intro : angle, scale };
		},
	});
	const scene = graph.blend({
		background: 0,
		foreground: image,
		mask: { layer: mask, mode: "alpha" },
	});
	graph.blend({ background: scene, foreground: disc });
}
export function blossomOpacity({
	time,
	level = 1,
}: {
	time: number;
	level?: number;
}) {
	if (time >= 2.96) return 0;
	const alpha =
		time < 0.4
			? remap({ progress: time / 0.4 })
			: 1 - remap({ progress: (time - 2.6) / (2.96 - 2.6) });
	return Math.max(0, alpha + level - 1);
}

export function openLayerScene({
	kind,
	...session
}: LayerSession & { kind: SceneKind }) {
	const {
		width,
		height,
		values: [speed, amount, secondary],
		profile,
	} = session;
	const graph = layerGraph({ width, height });
	const aspect = width / height;
	switch (kind) {
		case "vinyl-opening":
			vinyl({ graph });
			return openLayerSession({
				...session,
				graph,
				timing: { speed, duration: 2.96 },
				premultiply: { name: "*", rounding: "byte" },
			});
		case "summer-frame": {
			const poses = closestLayout({ layouts: SUMMER_LAYOUTS, aspect });
			let background = graph.place({
				layer: -1,
				pose: { opacity: secondary ?? 1 },
			});
			for (const [j, pose] of poses.entries()) {
				const sticker = graph.place({
					layer: -2 - j,
					pose,
					fit: "fit",
					edge: pose.clamp ? "clamp" : "empty",
				});
				background = graph.blend({ background, foreground: sticker });
			}
			const frame = graph.place({
				layer: background,
				fit: "fill",
				pose: { scale: (amount ?? 0.5) * 2 },
			});
			graph.blend({ background: 0, foreground: frame });
			return openLayerSession({
				...session,
				graph,
				timing: { speed },
				images: ({ time }) => {
					const index = imageIndex({
						time,
						span: 3,
						fps: 30,
						frames: 30,
						loop: true,
					});
					return [0, ...poses.map(() => index)];
				},
			});
		}
		case "blossom-duet": {
			const poses = closestLayout({ layouts: BLOSSOM_LAYOUTS, aspect });
			let background = 0;
			for (const [j, pose] of poses.entries()) {
				const layer = graph.place({ layer: -1 - j, pose, fit: "fill" });
				const foreground = colorToAlpha({ graph, layer });
				const level = j === 0 ? secondary : amount;
				background = graph.blend({
					background,
					foreground,
					opacity: ({ time }) => blossomOpacity({ time, level }),
				});
			}
			return openLayerSession({
				...session,
				graph,
				timing: { speed, primeOnce: true },
				clips: profile.clips?.map((clip, j) => ({
					...clip,
					keyDuration: j === 0 ? 3.04 : 3,
				})),
			});
		}
	}
}
