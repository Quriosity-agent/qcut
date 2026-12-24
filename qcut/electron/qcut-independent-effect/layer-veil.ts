import { gaussianPass } from "./layer-blur.js";
import { layerAnimation } from "./layer-animation.js";
import {
	layerShader,
	layerGraph,
	type LayerGraph,
} from "./layer-composition.js";
import {
	imageIndex,
	openLayerSession,
	type LayerSession,
} from "./layer-session.js";
import { layerLayout } from "./layer-layout.js";
import { materialStages, fragment } from "./seek-graph.js";
import { LAYER_VEIL_PRESETS } from "./layer-veil-presets.js";
import { sourceOverStage } from "./source-composite.js";

export type VeilKind = (typeof LAYER_VEIL_PRESETS)[number]["kind"];
export function isVeil(kind: string): kind is VeilKind {
	return LAYER_VEIL_PRESETS.some((p) => p.kind === kind);
}
export function inkSpacing({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const unit =
		Math.max(Math.min(width, height), Math.max(width, height) / 2) / 1000;
	return { x: unit / width, y: unit / height };
}
function inkLayer({
	graph,
	session,
}: {
	graph: LayerGraph;
	session: LayerSession;
}) {
	const [tone, horizontal, vertical] = materialStages(session);
	const { x, y } = inkSpacing(session);
	const blurX = fragment({ bytes: horizontal });
	const blurY = fragment({ bytes: vertical });
	const middle = 0.4086275100708;
	let layer = graph.stage({
		source: fragment({ bytes: tone }),
		inputs: { u_InputTexture: 0 },
		uniforms: {
			u_shadowColor: [0, 0, 0, 1],
			u_middleColor: [middle, middle, middle, 1],
			u_highlightColor: [1, 1, 1, 1],
			u_oriAlpha: 0,
		},
	});
	for (let pass = 0; pass < 3; pass++) {
		layer = graph.stage({
			source: blurX,
			inputs: { u_inputTexture: layer },
			uniforms: { u_sampleX: 1.28, u_stepX: x, u_borderType: 0 },
		});
		layer = graph.stage({
			source: blurY,
			inputs: { u_inputTexture: layer },
			uniforms: { u_sampleY: 1.28, u_stepY: y, u_borderType: 0 },
		});
	}
	return layer;
}

interface Plan {
	graph: LayerGraph;
	session: LayerSession;
	layout: ReturnType<typeof layerLayout>;
}
function clipInput({ graph, mask }: { graph: LayerGraph; mask: number }) {
	return graph.stage({
		source: layerShader({
			body: `
uniform sampler2D img,mask;
void main(){
 pixel=texture(img,vUv)*texture(mask,vUv).a;
}`,
		}),
		inputs: { img: 0, mask },
		uniforms: {},
	});
}

const focusEnd = 71 / 30;
const birthdaySpan = 76 / 25;
export function focusFrame({ time }: { time: number }) {
	return {
		visible: time < focusEnd,
		index: imageIndex({ time, span: focusEnd, fps: 30, frames: 97 }),
	};
}
export function bannerPose({
	pose,
	size = 0.5,
	horizontal = 0.5,
	vertical = 0.5,
}: {
	pose: { scale: number; x: number; y: number };
	size?: number;
	horizontal?: number;
	vertical?: number;
}) {
	return {
		...pose,
		scale: pose.scale * size * 2,
		x: pose.x * 2 * horizontal,
		y: (pose.y - 1) * 2 * vertical + 1,
	};
}

function focusFinder({ graph, session, layout: { place } }: Plan) {
	const {
		width,
		height,
		data,
		values: [speed],
	} = session;
	const [x, y] = materialStages(session);
	const track = layerAnimation(data);
	const blur = ({ id, maximum }: { id: number; maximum: number }) =>
		gaussianPass({
			graph,
			width,
			height,
			layer: 0,
			x,
			y,
			quality: 0.5,
			maximum,
			strength: track({
				name: "LumiGaussianBlur_" + id + "-effect0#blurIntensity#number",
			}),
		});
	const scene = blur({ id: 36, maximum: 40 });
	const background = graph.place({
		layer: blur({ id: 29, maximum: 30 }),
		pose: ({ time }) => ({ scale: 5, opacity: Number(time >= 2) }),
	});
	const scale = track({ name: "LumiLayer_36-trs-blend#scale#vector" });
	const camera = graph.place({
		layer: scene,
		pose: (f) => ({ scale: scale(f) / 100 }),
		over: { background },
	});

	graph.blend({
		background: camera,
		foreground: place({ id: 51, layer: -1 }),
		opacity: ({ time }) => Number(focusFrame({ time }).visible),
	});

	return {
		timing: { speed },
		images: ({ time }: { time: number }) => [focusFrame({ time }).index],
	};
}

function birthdayBanner({
	graph,
	session,
	layout: { place, placement },
}: Plan) {
	const [base] = materialStages(session);
	const {
		width,
		height,
		values: [speed, size, horizontal, vertical],
		profile: { clips = [] },
	} = session;
	const banner = graph.stage({
		source: fragment({ bytes: base }),
		inputs: { u_seqTexture: -1, u_inputTexture: 0 },
		uniforms: {
			u_yFlip: 1,
			u_scale: [1, 1],
			u_alignmentX: 1,
			u_alignmentY: 2,
			u_seqTexSize: [2500, 300],
			u_ScreenParams: [width, height, 1 / width, 1 / height],
			u_edgeType: 3,
			u_opacity: 1,
		},
	});
	const frame = graph.blend({ background: 0, foreground: banner });
	const { pose, edge, fit } = placement({ id: 75 });
	const message = graph.place({
		layer: -2,
		fit,
		edge,
		pose: bannerPose({ pose, size, horizontal, vertical }),
	});
	const title = graph.blend({ background: frame, foreground: message });
	graph.blend({ background: title, foreground: place({ id: 59, layer: -3 }) });

	return {
		premultiply: "deco1.png",
		clips: clips.map((c) => ({ ...c, keyDuration: birthdaySpan, loop: true })),
		timing: { speed },
		images: ({ time }: { time: number }) => [
			imageIndex({ time, span: birthdaySpan, fps: 30, frames: 10, loop: true }),
		],
	};
}

function autumn({ graph, session, layout: { place } }: Plan) {
	const {
		width,
		height,
		data,
		values: [speed],
	} = session;
	const [x, y] = materialStages(session);
	const mask = place({ id: 644, layer: -1 });
	const horizontal = graph.stage({
		source: fragment({ bytes: x }),
		inputs: { u_inputTexture: mask },
		uniforms: { u_radiusX: 3 / width, u_sigmaX: 1.2 / width, u_dx: 1 / width },
	});
	const sharpened = graph.stage({
		source: fragment({ bytes: y }),
		inputs: { u_inputTexture: mask, u_albedo: horizontal },
		uniforms: {
			u_radiusY: 3 / height,
			u_sigmaY: 1.2 / height,
			u_dy: 1 / height,
			u_intensity: 2,
			u_threshold: 0,
		},
	});
	const channel = layerAnimation(data);
	const key = "LumiAnimSeqLoadAndCrop_754-effect0#";
	const scale = channel({ name: key + "scale_1_1#number" });
	const shift = channel({ name: key + "position_1_1#vector", axis: 1 });
	const foliage = graph.place({
		layer: -2,
		fit: "fill",
		pose: (f) => ({ scale: scale(f), y: shift(f) }),
	});
	const cut = clipInput({ graph, mask: foliage });
	graph.blend({ background: sharpened, foreground: cut });

	return { timing: { speed, duration: 2.96, primeOnce: true } };
}

function amber({ graph, session, layout: { place } }: Plan) {
	const {
		data,
		values: [amount],
	} = session;
	const channel = layerAnimation(data);
	const early = channel({ name: "LumiLayer_551-trs#opacity#number" });
	const late = channel({ name: "LumiLayer_552-trs#opacity#number" });
	const bright = channel({ name: "LumiLayer_321-trs-blend#opacity#number" });
	const size = 2 * (amount ?? 0.5);
	const matte = graph.place({
		layer: place({ id: 551, layer: -1 }),
		pose: (f) =>
			f.time < 1.4
				? {
						x: 968 / 1920,
						y: 1 - 535 / 1080,
						scaleX: 1 + 0.15233466933868 * size,
						scaleY: 1 + 0.42143977514847 * size,
						opacity: early(f) / 100,
					}
				: {
						x: 956 / 1920,
						y: 1 - 615 / 1080,
						angle: 313.3,
						scaleX: 1 + 1.34771123136216 * size,
						scaleY: 1 + 1.37332004212764 * size,
						opacity: late(f) / 100,
					},
	});
	const cut = clipInput({ graph, mask: matte });
	graph.blend({
		background: cut,
		foreground: place({ id: 321, layer: -2 }),
		mode: "screen",
		opacity: (f) => bright(f) / 100,
	});

	return {};
}

function glassWindow({ graph, session, layout: { place } }: Plan) {
	const [light] = materialStages(session);
	const glass = graph.stage({
		source: fragment({ bytes: light }),
		inputs: { u_inputTexture: place({ id: 41, layer: -1 }) },
		uniforms: { u_shadowParam: 0.6, u_highlightParam: 1.9 },
	});
	const pose = { scale: 1.2 };
	const layer = graph.place({ layer: glass, pose });
	graph.place({
		layer: 0,
		pose,
		over: { background: 0, mask: { layer, mode: "luma" } },
	});
	return { timing: { speed: session.values[0] } };
}

function compose({ kind, ...plan }: Plan & { kind: VeilKind }) {
	switch (kind) {
		case "glass-window":
			return glassWindow(plan);
		case "focus-finder":
			return focusFinder(plan);
		case "autumn-matte":
			return autumn(plan);
		case "amber-leak":
			return amber(plan);
		case "birthday-banner":
			return birthdayBanner(plan);
		case "ink-wash":
		case "paint-sweep": {
			const { graph, session, layout } = plan;
			const {
				profile: { clips = [] },
				values: [speed],
			} = session;
			const background = inkLayer({ graph, session });
			const layer = layout.place({ id: 59, layer: -1 });
			// The video masks the unmodified input over the ink layer. Reversing them breaks translucent pixels.
			graph.blend({
				background,
				foreground: 0,
				mask: { layer, mode: kind === "ink-wash" ? "luma-inverted" : "luma" },
			});
			return {
				clips:
					kind === "paint-sweep"
						? clips.map((clip) => ({ ...clip, keyDuration: 109 / 30 }))
						: clips,
				timing: { speed },
			};
		}
	}
}

export function openVeil({
	kind,
	...session
}: LayerSession & { kind: VeilKind }) {
	const { width, height, data } = session;
	const graph = layerGraph({ width, height });
	const layout = layerLayout({
		width,
		height,
		graph,
		animation: data.animation,
	});
	const settings = compose({ kind, session, graph, layout });
	graph.stage(sourceOverStage({ layer: graph.passes.length }));
	return openLayerSession({ ...session, graph, ...settings });
}
