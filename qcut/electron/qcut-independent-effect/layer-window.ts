import { contrastUniforms } from "./layer-contrast.js";
import { gaussianPass } from "./layer-blur.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph } from "./layer-composition.js";
import { layerLayout } from "./layer-layout.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import type { ClipPin } from "./layer-video.js";
import { temperatureMatrix } from "./plate-temperature.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";

const aspects = [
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
const slots = 7;
export function windowClips({
	aspect,
	clips,
}: {
	aspect: string;
	clips: readonly ClipPin[];
}) {
	const group = aspects.indexOf(aspect);
	if (group < 0 || clips.length !== aspects.length * slots)
		throw new Error("Incomplete window footage.");
	const first = group * slots;
	return clips.slice(first, first + slots).map((clip, index) => ({
		...clip,
		keyDuration: index === 2 || index === 3 ? 3.12 : 3,
	}));
}

// The native player reports a logical display width, while the YUV planes have even coded widths.
export function windowDisplayWidth({
	aspect,
	slot,
	width,
}: {
	aspect: string;
	slot: number;
	width: number;
}) {
	const glass = slot === 2 || slot === 3;
	if (aspect === "2.35_1") return width + 1;
	if (aspect === "16_9" && glass) return width - 1;
	if (slot === 6 && (aspect === "16_9" || aspect === "4_3")) return width + 1;
	return width;
}
export function windowGraph({
	width,
	height,
	profile,
	data,
	values,
}: Pick<LayerSession, "width" | "height" | "data" | "values" | "profile">) {
	const [, light = 0.5, tint = 0.5] = values;
	const graph = layerGraph({ width, height });
	const { placement } = layerLayout({
		animation: data.animation,
		graph,
		width,
		height,
	});
	const aspect = placement({ id: 10565 }).name;
	const clips = windowClips({ aspect, clips: profile.clips ?? [] });
	const place = ({ layer, id }: { layer: number; id: number }) => {
		const { edge, pose } = placement({ id });
		const slot = -layer - 2;
		const video = clips[slot];
		const display = windowDisplayWidth({ aspect, slot, width: video.width });
		const ratio = display / video.height / (width / height);
		return graph.place({
			layer,
			edge,
			pose: {
				...pose,
				scaleX: pose.scale * Math.max(1, ratio),
				scaleY: pose.scale * Math.max(1, 1 / ratio),
			},
		});
	};
	const channel = layerAnimation(data);
	const [contrast, saturation, balance, y, x] = materialStages({ data });
	if (!x) throw new Error("Incomplete window materials.");
	const blur = gaussianPass({
		graph,
		width,
		height,
		layer: 0,
		x,
		y,
		strength: 30,
		maximum: 30,
	});
	const fade = channel({ name: "LumiLayer_6332-trs-blend#opacity#number" });
	const backdrop = graph.adjust({
		background: 0,
		foreground: blur,
		opacity: (frame) => fade(frame) / 100,
	});
	const panel = ({
		id,
		slot,
		mask,
		background,
	}: {
		id: number;
		slot: number;
		mask: number;
		background: number;
	}) => {
		const input = place({ id, layer: slot });
		const foreground = graph.stage({
			source: fragment({ bytes: contrast }),
			inputs: { u_inputTexture: input },
			uniforms: contrastUniforms({ intensity: 1.12, pivot: 0.43 }),
		});
		return graph.blend({
			foreground,
			background,
			mask: { layer: place({ id: mask, layer: slot - 1 }), mode: "luma" },
		});
	};
	// The sprite strip occupies slot one. Each pane has an independent luma movie.
	const rear = panel({
		id: 10565,
		slot: -2,
		mask: 10569,
		background: backdrop,
	});
	const saturated = graph.stage({
		source: fragment({ bytes: saturation }),
		inputs: { u_inputTexture: place({ id: 10562, layer: -4 }) },
		uniforms: { u_intensity: 2 },
	});
	const [u_redVec3, u_greenVec3, u_blueVec3] = temperatureMatrix({
		temperature: 0.2,
		tint: 0.5 + 200 * (tint - 0.5),
	});
	const glass = graph.stage({
		source: fragment({ bytes: balance }),
		inputs: { u_inputTexture: saturated },
		uniforms: { u_redVec3, u_greenVec3, u_blueVec3 },
	});
	const tinted = graph.blend({
		background: rear,
		foreground: glass,
		mask: { layer: place({ id: 10612, layer: -5 }), mode: "luma" },
	});
	const front = panel({ id: 10541, slot: -6, mask: 10558, background: tinted });
	const { name, fit, edge, pose } = placement({ id: 6315 });
	const scale = channel({
		name: "LumiAnimSeqLoadAndCrop_6315-effect0#scale_16_9#number",
	});
	const wings = graph.place({
		layer: -1,
		fit,
		edge,
		pose:
			name === "16_9" ? (frame) => ({ ...pose, scale: scale(frame) }) : pose,
	});
	const scene = graph.blend({ background: front, foreground: wings });
	const flare = place({ id: 6312, layer: -8 });
	const layer = graph.blend({
		background: scene,
		foreground: flare,
		mode: "screen",
		opacity: Math.min(1, light * 2),
	});
	graph.stage(sourceOverStage({ layer }));
	return { graph, clips };
}
export function openWindow(session: LayerSession) {
	const { graph, clips } = windowGraph(session);
	return openLayerSession({
		...session,
		graph,
		clips,
		timing: { speed: session.values[0] },
	});
}
