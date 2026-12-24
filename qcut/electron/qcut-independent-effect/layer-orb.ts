import { layerAnimation } from "./layer-animation.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { alphaCut } from "./layer-alpha.js";
import { strongSharpen } from "./layer-strong-sharpen.js";
import { radialPass } from "./layer-radial.js";
import { sourceOverStage } from "./source-composite.js";
import { materialStages } from "./seek-graph.js";
import { LAYER_ORB_PRESETS } from "./layer-orb-presets.js";
export type OrbKind = (typeof LAYER_ORB_PRESETS)[number]["kind"];
export function isOrb(kind: string): kind is OrbKind {
	return LAYER_ORB_PRESETS.some((p) => p.kind === kind);
}
export function orbScales({
	width,
	height,
	portraitScale,
}: {
	width: number;
	height: number;
	portraitScale: number;
}) {
	const aspect = width / height;
	return {
		sprite: Math.max(aspect, 1 / aspect),
		footage: Math.abs(aspect - 9 / 16) < 0.05 ? portraitScale : 1,
	};
}
export function openOrb(session: LayerSession & { kind: OrbKind }) {
	const { width, height } = session;
	const graph = layerGraph(session);
	const [speed, intensity = 0.5, color = 1] = session.values;
	const track = layerAnimation({ animation: session.data.animation });
	const [zoom, twirl, ...materials] = materialStages(session);
	const x = track({ name: "LumiLayer_905-trs#p0_position#vector" });
	const y = track({ name: "LumiLayer_905-trs#p0_position#vector", axis: 1 });
	const scale = track({ name: "LumiLayer_905-trs#p0_scale#vector" });
	const rotation = track({ name: "LumiLayer_905-trs#p0_rotation#number" });
	const circle = track({ name: "LumiLayer_905-trs#scale#vector" });
	const shine = track({ name: "LumiLayer_909-trs-blend#scale#vector" });
	const opacity = track({ name: "LumiLayer_909-trs-blend#opacity#number" });
	const vertical = track({
		name: "LumiLayer_753-trs-matte-blend#ninSixteen#number",
	});
	const push = track({ name: "LumiRadialBlur_893-effect0#amount#number" });
	const spin = track({ name: "LumiRadialBlur_795-effect0#amount#number" });
	const sharpen = track({
		name: "LuaStrongSharpen_935-effect0#strength#number",
	});
	function pose({ frame, relative }: { frame: FrameTime; relative: number }) {
		return {
			x: x(frame) / 1280,
			y: 1 - y(frame) / 1280,
			angle: rotation(frame),
			scale: (scale(frame) / 100) * relative,
		};
	}
	const ratio = orbScales({ width, height, portraitScale: 1 }).sprite;
	function sprite({
		texture,
		size,
		strength = 1,
		alpha,
	}: {
		texture: number;
		size: (f: FrameTime) => number;
		strength?: number;
		alpha?: (f: FrameTime) => number;
	}) {
		const layer = graph.place({
			layer: texture,
			fit: "fit",
			pose: { opacity: strength },
		});
		return graph.place({
			layer,
			pose: (f) => ({
				...pose({ frame: f, relative: (size(f) / 100) * ratio }),
				opacity: alpha ? alpha(f) / 100 : 1,
			}),
		});
	}
	const mask = sprite({ texture: -1, size: circle });
	const layer = graph.place({
		layer: 0,
		edge: "mirror",
		pose: (f) =>
			pose({
				frame: f,
				relative: orbScales({ width, height, portraitScale: vertical(f) })
					.footage,
			}),
	});
	const cut = alphaCut({ graph, layer, mask });
	// The colored rim extends beyond the matte. Its 1.5% overscan is applied after parent scaling.
	const tinted = graph.blend({
		background: cut,
		foreground: sprite({
			texture: -2,
			size: (f) => circle(f) * 1.015,
			strength: color,
		}),
	});
	const plan = { graph, width, height };
	const source = radialPass({
		...plan,
		layer: tinted,
		bytes: zoom,
		quality: 0.158216,
		amount: (f) => push(f) * intensity * 2,
	});
	const spinning = radialPass({
		...plan,
		layer: source,
		bytes: twirl,
		mode: 4,
		center: [0.804688, -0.0335937],
		quality: 0.1,
		amount: spin,
	});
	const bright = graph.blend({
		background: spinning,
		foreground: sprite({ texture: -3, size: shine, alpha: opacity }),
	});
	const final = strongSharpen({
		...plan,
		layer: bright,
		materials,
		amount: sharpen,
	});
	graph.stage(sourceOverStage({ layer: final }));
	return openLayerSession({
		...session,
		graph,
		premultiply: { name: "*", rounding: "byte" },
		timing: { duration: Number.MAX_VALUE, speed, activeUntil: 30 },
	});
}
