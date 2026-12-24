import { filmLut } from "./layer-film-lut.js";
import { layerAnimation } from "./layer-animation.js";
import { gaussianPass } from "./layer-blur.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { turnPaper } from "./layer-page-turn.js";
import { projectionLayers } from "./layer-projection.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { pairedShaders, planeGeometry } from "./layer-vertex.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { LAYER_PEEL_PRESETS } from "./layer-peel-presets.js";
export type PeelKind = (typeof LAYER_PEEL_PRESETS)[number]["kind"];
export function isPeel(kind: string): kind is PeelKind {
	return LAYER_PEEL_PRESETS.some((p) => p.kind === kind);
}
export function peelControls({
	values: [, filter, size, distortion],
}: Pick<LayerSession, "values">) {
	return {
		filter: filter === undefined ? 0.75 : 0.75 * 1.333 * filter,
		frame:
			(920 / 1080) * (1 + 0.4 * (size === undefined ? 1 : 0.55 + 0.45 * size)),
		bend: distortion === undefined ? 0.01 : 0.008 + 0.012 * distortion,
	};
}
export function reflectedFold({
	x,
	y,
	angle,
}: {
	x: number;
	y: number;
	angle: number;
}) {
	const f = Math.fround;
	const radians = ((angle + 1e-7) * Math.PI) / 180;
	const px = f(x),
		py = f(y);
	const qx = f(px + f(Math.cos(radians))),
		qy = f(py - f(Math.sin(radians)));
	const a = f(qy - py),
		b = f(px - qx),
		c = f(qx * py - qy * px);
	// This strip reflects the upper-left corner throughout the fold.
	const normal = (b + c) / (a * a + b * b);
	return [-2 * a * normal, 1 - 2 * b * normal];
}
export function peelActive({ time }: Pick<FrameTime, "time">) {
	return time < 1.7;
}
export function peelGraph({
	width,
	height,
	animation,
	values,
	stages: [material, page, tritone, x, y, lut, warp, vertex, plane],
}: Pick<LayerSession, "width" | "height" | "values"> & {
	animation?: Buffer | null;
	stages: readonly Buffer[];
}) {
	const graph = layerGraph({ width, height });
	const track = layerAnimation({ animation });
	const project = projectionLayers({ graph, width, height, bytes: material });
	const { filter, frame, bend } = peelControls({ values });
	function moving({
		id,
		wide,
		tall,
		alpha = 1,
		matte = false,
		fade = false,
	}: {
		id: number;
		wide: number;
		tall: number;
		alpha?: number;
		matte?: boolean;
		fade?: boolean;
	}) {
		const stem =
			"LumiLayer_" + id + "-trs-" + (matte ? "matte-" : "") + "blend#";
		const sy = track({ name: stem + "scale#vector", axis: 1 }),
			sx = track({ name: stem + "scale#vector" });
		const py = track({ name: stem + "position#vector", axis: 1 });
		const rotation = track({ name: stem + "rotation#number" });
		const opacity = fade ? track({ name: stem + "opacity#number" }) : null;
		return (f: FrameTime) => ({
			scaleX: (sx(f) * wide) / 108000,
			scaleY: (sy(f) * tall) / 108000,
			y: 1 - py(f) / 540,
			angle: rotation(f),
			opacity: opacity ? opacity(f) / 100 : alpha,
		});
	}
	const small = { scaleX: 0.75 },
		large = { scaleX: 0.9 },
		rim = { scaleX: frame };
	const turn = graph.during({
		visible: peelActive,
		render: () => {
			const solid = project({ layer: -1, pose: small });
			const back = project({
				base: solid,
				mask: solid,
				layer: -2,
				blendMode: 2,
				pose: moving({
					id: 28102,
					wide: 400,
					tall: 200,
					matte: true,
					fade: true,
				}),
			});
			const tinted = graph.stage({
				source: fragment({ bytes: tritone }),
				inputs: { u_InputTexture: 0 },
				uniforms: {
					u_shadowColor: [0.100280046, 0.0911790133, 0.0911790133, 1],
					u_middleColor: [0.245938405, 0.158585399, 0.081979461, 1],
					u_highlightColor: [0.301960796, 0.265330464, 0.191326395, 1],
					u_oriAlpha: 0,
				},
			});
			const blurred = gaussianPass({
				graph,
				width,
				height,
				x,
				y,
				layer: tinted,
				strength: 18,
				maximum: 18,
				quality: 0.10255661813836,
			});
			const inset = project({ layer: blurred, pose: large });
			const border = project({ layer: -3, base: inset, pose: rim });
			const front = project({
				base: project({ layer: border, pose: small }),
				mask: solid,
				layer: -4,
				blendMode: 1,
				pose: moving({
					id: 26802,
					wide: 400,
					tall: 90,
					matte: true,
					alpha: 0.4,
				}),
			});
			const key = "LumiPageTurn_4303-effect0#";
			const fx = track({ name: key + "inFoldPosition#vector" }),
				fy = track({ name: key + "inFoldPosition#vector", axis: 1 });
			const direction = track({ name: key + "inFoldDirection#number" });
			return turnPaper({
				graph,
				bytes: page,
				front,
				back,
				classic: 1,
				corner: [0, 1],
				radius: track({ name: key + "foldRadius#number" }),
				fold: (f) => reflectedFold({ x: fx(f), y: fy(f), angle: direction(f) }),
			});
		},
	});
	const filtered = filmLut({
		graph,
		bytes: lut,
		layer: 0,
		table: -5,
		amount: filter,
	});
	const photo = project({ layer: filtered, pose: large });
	const exposed = project({
		layer: -6,
		base: photo,
		blendMode: 4,
		pose: { scaleX: (1.352 * 800) / 1080 },
	});
	const frameLayer = project({ layer: -7, base: exposed, pose: rim });
	const shaded = project({
		layer: -2,
		base: frameLayer,
		blendMode: 2,
		pose: moving({ id: 7601, wide: 400, tall: 200 }),
	});
	function parent({ name, gain }: { name: string; gain: number }) {
		const position = track({ name: name + "position#vector" }),
			scale = track({ name: name + "scale#vector" });
		return (f: FrameTime) => ({
			x: position(f) / 540 - 1,
			scaleX: (scale(f) * gain) / 100,
		});
	}
	const mount = project({
		layer: shaded,
		pose: parent({ name: "LumiLayer_4304-trs#", gain: 1 }),
	});
	const combined = project({
		layer: turn,
		base: mount,
		pose: parent({ name: "LumiLayer_4303-trs-blend#p0_", gain: 1.337 }),
	});
	const curve = track({ name: "LumiWarp_4301-effect0#bend#number" });
	const warped = graph.stage({
		...pairedShaders({
			fragment: warp,
			vertex,
			mesh: true,
			replace: { u_bend: "qClock.x" },
		}),
		geometry: planeGeometry({ bytes: plane }),
		inputs: { u_inputTex: combined },
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_axisVert: 1,
			u_axisFrag: 1,
			u_warpStyleVert: 3,
			u_warpStyleFrag: 3,
		},
		clock: (f) => [bend * curve(f)],
	});
	graph.stage(sourceOverStage({ layer: warped }));
	return graph;
}
export function openPeel(session: LayerSession & { kind: PeelKind }) {
	const graph = peelGraph({
		...session,
		animation: session.data.animation,
		stages: materialStages(session),
	});
	return openLayerSession({
		...session,
		graph,
		timing: { speed: session.values[0], duration: Number.MAX_VALUE },
		premultiply: { name: "*", rounding: "byte" },
	});
}
