import { sourceOverStage } from "./source-composite.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph } from "./layer-composition.js";
import { layerLayout } from "./layer-layout.js";
import { LAYER_LIGHT_PRESETS } from "./layer-light-presets.js";
import {
	imageIndex,
	openLayerSession,
	type LayerSession,
} from "./layer-session.js";
import { temperatureMatrix } from "./plate-temperature.js";
import { fragment, materialStages } from "./seek-graph.js";

export type LightKind = (typeof LAYER_LIGHT_PRESETS)[number]["kind"];
export function isLightLayer(kind: string): kind is LightKind {
	return LAYER_LIGHT_PRESETS.some((p) => p.kind === kind);
}

export function openLightLayer({
	kind,
	...session
}: LayerSession & { kind: LightKind }) {
	const { data, width, height, profile, values } = session;
	const graph = layerGraph({ width, height });
	const { place, placement } = layerLayout({
		animation: data.animation,
		graph,
		width,
		height,
	});
	const [balance, saturation] = materialStages(session);
	function light({
		input,
		temperature,
		tint,
	}: {
		input: number;
		temperature: number;
		tint: number;
	}) {
		const [u_redVec3, u_greenVec3, u_blueVec3] = temperatureMatrix({
			temperature,
			tint,
		});
		return graph.stage({
			source: fragment({ bytes: balance }),
			inputs: { u_inputTexture: input },
			uniforms: { u_redVec3, u_greenVec3, u_blueVec3 },
		});
	}
	switch (kind) {
		case "six-led": {
			const [speed, luminance = 0.5, color = 0.505] = values;
			const track = layerAnimation(data);
			let panel = place({ id: 9763, layer: -1 });
			for (const id of [9838, 9764, 9839, 9768, 9769]) {
				let foreground = place({
					id,
					layer: id === 9768 || id === 9769 ? -2 : -1,
				});
				if (id === 9838 || id === 9839 || id === 9769)
					foreground = graph.place({ layer: foreground, pose: { scaleX: -1 } });
				const fade =
					id === 9768 || id === 9769
						? track({ name: "LumiLayer_" + id + "-trs-blend#opacity#number" })
						: undefined;
				panel = graph.blend({
					background: panel,
					foreground,
					mode: "screen",
					opacity: fade ? (f) => fade(f) * 0.01 : 1,
				});
			}
			const foreground = light({
				input: panel,
				temperature: -0.89 * (200 * color - 100),
				tint: 0.5,
			});
			graph.blend({
				background: 0,
				foreground,
				mode: "screen",
				opacity: Math.min(1, luminance * 2),
			});
			graph.stage(sourceOverStage({ layer: graph.passes.length }));
			return openLayerSession({
				...session,
				graph,
				timing: { speed, duration: 2.96 },
				images: ({ time }) => {
					const index = imageIndex({ time, span: 3, fps: 25, frames: 75 });
					return [index, index];
				},
			});
		}
		case "summer-night": {
			const [filter = 0.5, color = 0.5] = values;
			const change = 4 * color - 2;
			const stars = graph.blend({
				background: 0,
				foreground: place({ id: 252, layer: -2 }),
			});
			const shimmer = light({
				input: place({ id: 199, layer: -3 }),
				temperature: change - 0.16,
				tint: change + 0.27,
			});
			const scene = graph.blend({
				background: stars,
				foreground: shimmer,
				mode: "screen",
			});
			const foreground = graph.place({ layer: -1, pose: { scale: 1.006 } });
			const fade = layerAnimation(data)({
				name: "LumiLayer_302-trs-blend#opacity#number",
			});
			graph.blend({
				background: scene,
				foreground,
				mode: "screen",
				opacity: (f) => fade(f) * 0.02 * filter,
			});
			const clips = profile.clips?.map((clip) => ({
				...clip,
				keyDuration: 30,
			}));
			return openLayerSession({
				...session,
				graph,
				clips,
				premultiply: { name: "mask.png", rounding: "byte" },
				timing: { duration: 2.93333333333333 },
			});
		}
		case "silk-fireworks": {
			const aspect = placement({ id: 1206 }).name;
			const offset = ["9_16", "3_4", "1_1", "4_3", "16_9"].indexOf(aspect) * 2;
			if (offset < 0) throw new Error("Unsupported fireworks layout.");
			const clips = profile.clips?.slice(offset, offset + 2);
			const silk = light({
				input: place({ id: 1206, layer: -1 }),
				temperature: 0.5,
				tint: 0.5,
			});
			const boosted = graph.stage({
				source: fragment({ bytes: saturation }),
				inputs: { u_inputTexture: place({ id: 1212, layer: -2 }) },
				uniforms: { u_intensity: 1.5 },
			});
			const glow = light({ input: boosted, temperature: 0.5, tint: 0.5 });
			const background = graph.blend({
				background: 0,
				foreground: glow,
				mode: "add",
			});
			const foreground = graph.place({ layer: silk, pose: { scale: 1.02 } });
			graph.blend({ background, foreground });
			return openLayerSession({
				...session,
				graph,
				clips,
				timing: { duration: 2.96666666666667, speed: values[0] },
			});
		}
	}
}
