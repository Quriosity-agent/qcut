import { sourceOverStage } from "./source-composite.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { LAYER_FESTIVAL_PRESETS } from "./layer-festival-presets.js";
import { layerLayout } from "./layer-layout.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";

export type FestivalKind = (typeof LAYER_FESTIVAL_PRESETS)[number]["kind"];
export function isFestivalLayer(kind: string): kind is FestivalKind {
	return LAYER_FESTIVAL_PRESETS.some((p) => p.kind === kind);
}

export function brightnessUniform({ level }: { level: number }) {
	if (level <= 0) return level;
	return level <= 0.7 ? 0.3 * level : 0.6333 * level - 0.2333;
}

export function festivalControls({
	kind,
	values,
}: Pick<LayerSession, "values"> & { kind: FestivalKind }) {
	const [speed, a, b, c, d] = values;
	if (kind === "summer-palms")
		return {
			speed,
			scale: 1,
			offset: ((a ?? 0.5) - 0.5) * 500,
			intensity: b ?? 1,
			background: c ?? 1,
		};
	return {
		speed,
		scale: 1 + ((b ?? 0.5) - 0.5) * 0.6,
		offset: ((c ?? 0.5) - 0.5) * 400,
		intensity: a ?? 1,
		background: d ?? 1,
	};
}

export function openFestivalLayer({
	kind,
	...session
}: LayerSession & { kind: FestivalKind }) {
	const { width, height, data, profile } = session;
	const graph = layerGraph({ width, height });
	const { place, placement } = layerLayout({
		width,
		height,
		animation: data.animation,
		graph,
	});
	const channel = layerAnimation(data);
	const [unmult, brightness] = materialStages(session);
	const summer = kind === "summer-palms";
	const { speed, offset, scale, intensity, background } = festivalControls({
		kind,
		values: session.values,
	});
	function overlay({
		id,
		layer,
		base,
		axis,
		level,
		position = 540,
	}: {
		id: number;
		layer: number;
		base: number;
		axis?: 0 | 1;
		level?: number;
		position?: number;
	}) {
		const key = "LumiLayer_" + id + "-trs-blend#";
		const shift =
			axis === undefined
				? undefined
				: channel({ name: key + "position#vector", axis });
		const fade = summer ? undefined : channel({ name: key + "opacity#number" });
		const title = level !== undefined;
		const plate = place({ id, layer });
		const keyed =
			title || id === 12747
				? graph.stage({
						source: fragment({ bytes: unmult }),
						inputs: { u_inputTex: plate },
						uniforms: { u_unmult: 1 },
					})
				: plate;
		const foreground = title
			? graph.stage({
					source: fragment({ bytes: brightness }),
					inputs: { u_inputTexture: keyed },
					uniforms: { u_intensity: brightnessUniform({ level }) },
				})
			: keyed;
		return graph.place({
			layer: foreground,
			over: { background: base },
			pose: (frame: FrameTime) => {
				const x = axis === 0 ? (shift?.(frame) ?? 960) : 960;
				const y = axis === 1 ? (shift?.(frame) ?? position) : position;
				// The opacity slider adds a percentage-point offset after the authored fade.
				const opacity = Math.max(
					0,
					(fade?.(frame) ?? 100) / 100 + (title ? intensity : background) - 1
				);
				return {
					x: x / 1920,
					y: 1 - (y + (title ? offset : 0)) / 1080,
					scale: title ? scale : 1,
					opacity,
				};
			},
		});
	}
	if (summer) {
		const portrait = ["9_16", "3_4", "5.8"].includes(
			placement({ id: 11882 }).name
		);
		const beach = overlay({
			base: 0,
			id: 11882,
			layer: portrait ? -2 : -1,
			axis: 1,
		});
		const right = overlay({ base: beach, id: 12957, layer: -3, axis: 0 });
		const left = overlay({ base: right, id: 12955, layer: -4, axis: 0 });
		overlay({ base: left, id: 15288, layer: -5, level: 0.8 });
	} else {
		const grass = overlay({ base: 0, id: 11885, layer: -1, axis: 1 });
		const title = overlay({
			base: grass,
			id: 11881,
			layer: -2,
			level: 0.2,
			position: 306,
		});
		overlay({ base: title, id: 12747, layer: -3 });
	}
	graph.stage(sourceOverStage({ layer: graph.passes.length }));
	return openLayerSession({
		...session,
		graph,
		premultiply: { name: "*", rounding: "byte" },
		timing: { speed, primeOnce: true },
		clips: profile.clips?.map((clip) => ({
			...clip,
			keyDuration: summer ? 3.04 : 3,
		})),
	});
}
