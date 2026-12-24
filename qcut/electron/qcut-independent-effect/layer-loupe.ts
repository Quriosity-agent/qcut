import { layerAnimation } from "./layer-animation.js";
import { gaussianPass } from "./layer-blur.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { shadowPass } from "./layer-shadow.js";
import { fragment, materialStages } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { sourceOverStage } from "./source-composite.js";
import { LAYER_LOUPE_PRESETS } from "./layer-loupe-presets.js";
export type LoupeKind = (typeof LAYER_LOUPE_PRESETS)[number]["kind"];
export function isLoupe(kind: string): kind is LoupeKind {
	return LAYER_LOUPE_PRESETS.some((p) => p.kind === kind);
}
export function loupeControls({ values }: { values: LayerSession["values"] }) {
	const [
		speed,
		horizontal,
		vertical,
		size,
		blur,
		intensity,
		shadow = 0.5,
		ring = 1,
		background = 1,
	] = values;
	return {
		speed,
		x: horizontal === undefined ? 1 : 5.25 * horizontal - 2,
		y: vertical === undefined ? 1 : 5 * vertical - 2,
		size: 2 * (size ?? 0.5),
		radius: 200 * (blur ?? 0.5),
		zoom: 1 + 0.1 * (intensity === undefined ? 1 : 0.91 + 5.09 * intensity),
		shadow,
		ring,
		background,
	};
}
export function loupePosition({
	x,
	y,
	scale,
	control,
}: {
	x: number;
	y: number;
	scale: number;
	control: ReturnType<typeof loupeControls>;
}) {
	// The slider scales top-origin coordinates. The track stores bottom-origin Y.
	return [x * control.x - 0.5, 0.5 + (y - 1) * control.y, scale * control.size];
}
export function openLoupe(session: LayerSession & { kind: LoupeKind }) {
	const { width, height, data } = session,
		graph = layerGraph(session),
		stages = materialStages(session);
	const control = loupeControls(session),
		track = layerAnimation(data);
	function crop({ id, texture }: { id: number; texture: number }) {
		const prefix = "LumiAnimSeqLoadAndCrop_" + id + "-effect1#";
		const name = prefix + "position_1_1#vector";
		const x = track({ name }),
			y = track({ name, axis: 1 }),
			size = track({ name: prefix + "scale_1_1#number" });
		return graph.stage({
			source: fragment({
				bytes: stages[0],
				replace: { u_position: "qClock.xy", u_scale: "qClock.zz" },
			}),
			inputs: { u_seqTexture: texture },
			uniforms: {
				u_yFlip: 1,
				u_convertAlpha: 0,
				u_rotation: 0,
				u_pivot: [0, 0],
				u_seqTexSize: [1280, 1280],
				u_cropType: 2,
				u_edgeType: 3,
				u_opacity: 1,
				u_ScreenParams: screenParams({ width, height }),
			},
			clock: (f) =>
				loupePosition({ x: x(f), y: y(f), scale: size(f), control }),
		});
	}
	const rim = crop({ id: 121, texture: -2 }),
		target = crop({ id: 127, texture: -1 });
	const lens = graph.stage({
		source: layerShader({
			body: "uniform sampler2D original,matte;uniform float zoom;void main(){pixel=texture(original,(vUv-.5)/zoom+.5)*texture(matte,vUv).a;}",
		}),
		inputs: { original: 0, matte: target },
		uniforms: { zoom: control.zoom },
	});
	const ring = graph.blend({
		background: lens,
		foreground: rim,
		opacity: control.ring,
	});
	const shadow = shadowPass({
		width,
		height,
		graph,
		layer: ring,
		mask: -3,
		materials: stages.slice(1, 4),
		angle: 109,
		distance: 5,
		radius: 50,
		opacity: control.shadow,
	});
	const soft = gaussianPass({
		graph,
		width,
		height,
		layer: 0,
		maximum: control.radius,
		strength: control.radius,
		x: stages[4],
		y: stages[5],
	});
	const base = graph.place({
		layer: soft,
		pose: { opacity: control.background },
	});
	const result = graph.blend({ background: base, foreground: shadow });
	graph.stage(sourceOverStage({ layer: result }));
	return openLayerSession({
		...session,
		graph,
		timing: { speed: control.speed },
		premultiply: "*",
	});
}
