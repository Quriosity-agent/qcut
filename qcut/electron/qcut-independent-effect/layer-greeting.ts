import { layerAnimation } from "./layer-animation.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { LAYER_GREETING_PRESETS } from "./layer-greeting-presets.js";
import { layerLayout } from "./layer-layout.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";

export type GreetingKind = (typeof LAYER_GREETING_PRESETS)[number]["kind"];
export function isGreeting(kind: string): kind is GreetingKind {
	return LAYER_GREETING_PRESETS.some((p) => p.kind === kind);
}
export function vinylSettings({
	name,
	values,
}: {
	name: string;
	values: LayerSession["values"];
}) {
	const [, filter = 0.5, zoom = 0.5, horizontal = 0.5, vertical = 0.5] = values;
	const tall = name === "5.8";
	const portrait = tall || name === "9_16" || name === "3_4";
	return {
		icon: tall ? 2 : portrait ? 1 : 0,
		title: portrait ? 4 : 3,
		light: 5,
		opacity: Math.min(1, Math.max(0, 0.42 + (filter - 0.5) * 2)),
		pose: {
			scale: zoom * 1.342,
			x: (730 + (horizontal - 0.5) * 4000) / 1920,
			y: 1 - (604 + (vertical - 0.5) * 2000) / 1080,
		},
	};
}

// The outer overlay ends at 3 s even when its nested composition runs at 29.97 fps.
export function borderOpacity({ time }: Pick<FrameTime, "time">) {
	return time < 3 ? 1 : 0;
}

export function openGreeting({
	kind,
	...session
}: LayerSession & { kind: GreetingKind }) {
	const { data, width, height, values } = session;
	const graph = layerGraph({ width, height });
	const layout = layerLayout({
		animation: data.animation,
		width,
		height,
		graph,
	});
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	if (kind === "hand-lens") {
		const channel = layerAnimation(data);
		const [horizontal = 0.5, vertical = 0.5] = values;
		const [bulge] = materialStages(session);
		const strength = channel({
			name: "LumiBulge_1293-effect0#bulge_height#number",
		});
		const { name, fit, edge } = layout.placement({ id: 1295 });
		const key = "LumiAnimSeqLoadAndCrop_1295-effect0#";
		const position = key + "position_" + name + "#vector";
		const x = channel({ name: position }),
			y = channel({ name: position, axis: 1 });
		const scale = channel({ name: key + "scale_" + name + "#number" });
		const curved = graph.stage({
			source: fragment({ bytes: bulge, replace: { bulge_height: "qClock.x" } }),
			inputs: { mainTex: 0 },
			uniforms: {
				u_ScreenParams: screen,
				bulge_radius: [1, 1.62],
				bulge_center: [0.04, 0],
				cone_radius: 0,
				pinning: 0.27,
			},
			clock: (f) => [strength(f)],
		});
		const background = graph.place({
			layer: curved,
			pose: {
				x: 362 / 720,
				scaleX: 1.01508484781477,
				scaleY: 1.01014976899995,
			},
		});
		const lens = graph.place({
			layer: -1,
			fit,
			edge,
			pose: (f: FrameTime) => ({
				x: x(f) * 2 * horizontal,
				y: 1 + (y(f) - 1) * 2 * vertical,
				scale: scale(f),
			}),
		});
		const result = graph.blend({ background, foreground: lens });
		graph.stage(sourceOverStage({ layer: result }));
		// All 90 lens frames have identical bytes. The placement tracks supply the motion.
		return openLayerSession({
			...session,
			graph,
			timing: { duration: Infinity },
			images: () => [0],
		});
	}
	const [speed] = values;
	const context = { session, layout, graph, speed };
	switch (kind) {
		case "spring-bubbles":
			return openSpring(context);
		case "fortune-border":
		case "lion-border":
			return openBorder({ ...context, lion: kind === "lion-border" });
		case "vinyl-memory":
			return openVinyl({ ...context, screen });
	}
}
interface GreetingPlan {
	session: LayerSession;
	layout: ReturnType<typeof layerLayout>;
	graph: ReturnType<typeof layerGraph>;
	speed?: number;
}
function openSpring({ session, graph, layout, speed }: GreetingPlan) {
	const channel = layerAnimation(session.data);
	let background = 0;
	for (const [id, layer] of [
		[38, -1],
		[41, -2],
		[44, -3],
		[150, -4],
		[1967, -4],
		[1969, -4],
		[99, -10],
		[102, -5],
		[146, -4],
		[1971, -4],
		[142, -6],
		[104, -7],
		[106, -8],
		[108, -9],
	]) {
		const { name, fit, edge, pose } = layout.placement({ id });
		const key = "LumiAnimSeqLoadAndCrop_" + id + "-effect0#";
		const position = key + "position_" + name + "#vector";
		const bubble = layer === -4;
		const x = bubble ? channel({ name: position }) : null;
		const y = bubble ? channel({ name: position, axis: 1 }) : null;
		const spin =
			bubble || (layer <= -5 && id !== 99)
				? channel({ name: key + "globalRotation#number" })
				: null;
		const foreground = graph.place({
			layer,
			fit,
			edge,
			pose: (frame) => ({
				...pose,
				x: x?.(frame) ?? pose.x,
				y: y?.(frame) ?? pose.y,
				angle: pose.angle + (spin?.(frame) ?? 0),
			}),
		});
		background = graph.blend({ background, foreground });
	}
	graph.stage(sourceOverStage({ layer: background }));
	return openLayerSession({
		...session,
		graph,
		timing: { speed },
		premultiply: { name: "*", rounding: "byte" },
	});
}
function openBorder({
	session,
	graph,
	layout,
	speed,
	lion,
}: GreetingPlan & { lion: boolean }) {
	const channel = layerAnimation(session.data);
	const size = session.values[1] ?? 0.5;
	const outer = lion ? 936 : 163;
	const aspects = ["1_1", "3_4", "4_3", "9_16", "16_9"];
	const index = aspects.indexOf(layout.placement({ id: outer }).name);
	if (index < 0) throw new Error("Missing border layout.");
	const [frame, first, second, sprite, baseWidth, baseHeight] = lion
		? [
				[1875, 2069, 2072, 1881, 888, 888],
				[1893, 2081, 2083, 1898, 666, 888],
				[1901, 2087, 2089, 1907, 888, 710],
				[1909, 2093, 2095, 1915, 720, 1280],
				[1883, 2075, 2078, 1891, 888, 500],
			][index]
		: [
				[100, 106, 108, 112, 888, 888],
				[125, 131, 128, 134, 666, 888],
				[136, 142, 139, 145, 888, 726],
				[147, 150, 153, 156, 500, 888],
				[114, 120, 117, 123, 888, 500],
			][index];
	const move = ({
		id,
		layer,
		scaled = false,
	}: {
		id: number;
		layer: number;
		scaled?: boolean;
	}) => {
		const key = "LumiLayer_" + id + "-trs-blend#";
		const x = channel({ name: key + "position#vector" }),
			y = channel({ name: key + "position#vector", axis: 1 });
		const zoom = scaled ? channel({ name: key + "scale#vector" }) : null;
		return graph.place({
			layer: layout.place({ id, layer }),
			pose: (f) => {
				return {
					x: x(f) / baseWidth,
					y: 1 - y(f) / baseHeight,
					scale: (zoom?.(f) ?? 100) / 100,
				};
			},
		});
	};
	const frameLayer = layout.place({ id: frame, layer: -index - 1 });
	let content: number;
	if (lion) {
		const left = layout.place({ id: first, layer: -7 });
		const right = layout.place({ id: second, layer: -7 });
		const crackers = graph.blend({ background: right, foreground: left });
		const feet = move({ id: [1878, 1896, 1904, 1912, 1886][index], layer: -6 });
		const head = move({ id: sprite, layer: -8 });
		const figure = graph.blend({ background: head, foreground: feet });
		const base = graph.blend({ background: figure, foreground: crackers });
		content = graph.blend({ background: base, foreground: frameLayer });
	} else {
		const a = move({ id: first, layer: -6, scaled: true });
		const b = move({ id: second, layer: -7 });
		const coins = graph.blend({
			background: graph.blend({ background: frameLayer, foreground: a }),
			foreground: b,
		});
		content = graph.blend({
			background: coins,
			foreground: layout.place({ id: sprite, layer: -8 }),
		});
	}
	const foreground = layout.place({
		id: outer,
		layer: content,
		scale: size * 2,
	});
	graph.stage(
		sourceOverStage({
			layer: graph.blend({ background: 0, foreground, opacity: borderOpacity }),
		})
	);
	return openLayerSession({
		...session,
		graph,
		premultiply: { name: "*", rounding: "byte" },
		timing: {
			speed,
			initialSpeed: lion ? 1.31 : 1,
			duration: lion ? 3.003003003003 : 3,
		},
	});
}
function openVinyl({
	session,
	graph,
	layout,
	speed,
	screen,
}: GreetingPlan & { screen: number[] }) {
	const { width, height, values } = session;
	const settings = vinylSettings({
		name: layout.placement({ id: 8465 }).name,
		values,
	});
	const [round] = materialStages(session);
	const factor = Math.min(width, height) / 512;
	const rounded = graph.stage({
		source: fragment({ bytes: round }).replace(
			"#define v_p vUv",
			"#define v_p (vUv*u_ScreenParams.xy)"
		),
		inputs: { u_inputTexture: 0 },
		uniforms: {
			u_ScreenParams: screen,
			u_radius: 20 * factor,
			u_fade0: -2 * factor - 0.1,
			u_fade1: 0,
		},
	});
	const clip = graph.place({ layer: rounded, pose: settings.pose });

	const streams = session.profile.streams;
	if (!streams || streams.length !== 6)
		throw new Error("Missing record player sequences.");
	const selected = [
		streams[settings.icon],
		streams[settings.title],
		streams[settings.light],
	];
	const icon = layout.place({ id: 8465, layer: -1 });
	const title = layout.place({ id: 8474, layer: -2 });
	const light = layout.place({ id: 8470, layer: -3 });
	const notes = graph.blend({
		background: clip,
		foreground: icon,
		mode: "screen",
	});
	const disc = graph.blend({
		background: notes,
		foreground: title,
		mode: "screen",
	});
	const result = graph.place({
		layer: light,
		pose: { scale: 1.022, opacity: settings.opacity },
		over: { background: disc, mode: "screen" },
	});
	graph.stage(sourceOverStage({ layer: result }));
	return openLayerSession({
		...session,
		profile: { ...session.profile, streams: selected },
		graph,
		timing: { speed },
	});
}
