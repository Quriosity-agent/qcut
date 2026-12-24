import { turnPaper } from "./layer-page-turn.js";
import { topDownQuad } from "./source-composite.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { boundedFxaa } from "./layer-fxaa.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { shadowPass } from "./layer-shadow.js";
import { fragment, materialStages } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { sourceOverStage } from "./source-composite.js";
import { LAYER_PAPER_PRESETS } from "./layer-paper-presets.js";
export type PaperKind = (typeof LAYER_PAPER_PRESETS)[number]["kind"];
export function isPaper(kind: string): kind is PaperKind {
	return LAYER_PAPER_PRESETS.some((p) => p.kind === kind);
}
export function paperGraph({
	width,
	height,
	animation,
	stages,
}: {
	width: number;
	height: number;
	animation?: Buffer | null;
	stages: readonly Buffer[];
}) {
	const graph = layerGraph({ width, height }),
		track = layerAnimation({ animation });
	function page({
		id,
		texture,
		corner,
		radius,
		scale = 1,
	}: {
		id: number;
		texture: number;
		corner: number;
		radius: number;
		scale?: number;
	}) {
		const name = "LumiPageTurn_" + id + "-effect0#inFoldPosition#vector",
			x = track({ name }),
			y = track({ name, axis: 1 });
		const leaf = turnPaper({
			graph,
			bytes: stages[0],
			front: texture,
			back: 0,
			corner: [corner, 0],
			radius,
			fold: (f) => [x(f), y(f)],
		});
		const shadow = shadowPass({
			width,
			height,
			graph,
			layer: leaf,
			mask: -4,
			materials: stages.slice(1, 4),
			angle: 135,
			distance: 20,
			radius: 46,
			opacity: 0.58,
		});
		const smooth = graph.stage({
			vertex: topDownQuad,
			source: boundedFxaa({ bytes: stages[4] }),
			inputs: { inputImageTexture: shadow },
			uniforms: { FBS: [width, height] },
		});
		const matte = graph.stage({
			source: fragment({ bytes: stages[5] }),
			inputs: { u_seqTexture: texture },
			uniforms: {
				u_yFlip: 1,
				u_convertAlpha: 0,
				u_rotation: 0,
				u_position: [0, 0],
				u_scale: [scale, scale],
				u_pivot: [0, 0],
				u_seqTexSize: [1280, 720],
				u_cropType: 1,
				u_edgeType: 0,
				u_opacity: 1,
				u_ScreenParams: screenParams({ width, height }),
			},
		});
		return graph.stage({
			source: layerShader({
				body: "uniform sampler2D img,mask;void main(){pixel=texture(img,vec2(vUv.x,1.-vUv.y))*texture(mask,vUv).a;}",
			}),
			inputs: { img: smooth, mask: matte },
			uniforms: {},
		});
	}
	const one = page({ id: 205, texture: -1, corner: 1, radius: 0.12 });
	const two = page({ id: 219, texture: -2, corner: 0, radius: 0.09 });
	const pair = graph.blend({ background: two, foreground: one });
	const three = page({
		id: 65,
		texture: -3,
		corner: 1,
		radius: 0.3,
		scale: 1.18,
	});
	const result = graph.blend({ background: pair, foreground: three });
	graph.stage(sourceOverStage({ layer: result }));
	return graph;
}
export function openPaper(session: LayerSession & { kind: PaperKind }) {
	const graph = paperGraph({
		...session,
		animation: session.data.animation,
		stages: materialStages(session),
	});
	return openLayerSession({
		...session,
		graph,
		timing: { speed: session.values[0] },
		premultiply: { name: "*", rounding: "byte" },
	});
}
