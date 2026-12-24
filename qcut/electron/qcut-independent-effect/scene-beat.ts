import { layerGraph, type FrameTime } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { lumiPhase } from "./lumi-material.js";
import { inlineMaterial, postMaterial } from "./scene-inline.js";
import { sceneSide, sceneQuad } from "./scene-surface.js";
import { materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";
import {
	swayClock,
	punchClock,
	presetTrack,
	contrastClock,
	vignetteClock,
} from "./scene-post-clock.js";
import { SCENE_BEAT_PRESETS } from "./scene-beat-presets.js";

export type SceneBeatKind = (typeof SCENE_BEAT_PRESETS)[number]["kind"];
export function isSceneBeat(kind: string): kind is SceneBeatKind {
	return SCENE_BEAT_PRESETS.some((p) => p.kind === kind);
}

const square = { width: sceneSide, height: sceneSide };
function post({ bytes, names }: { bytes: Buffer; names: string[] }) {
	const text = bytes
		.toString("utf8")
		.replace(/\b(?:uv0|v_uv)\b/g, "vUv")
		.replaceAll("gl_FragData[0]", "gl_FragColor");
	return postMaterial({ text, names });
}

export async function openSceneBeat(
	session: LayerSession & { kind: SceneBeatKind }
) {
	const graph = beatGraph({ ...session, stages: materialStages(session) });
	return openLayerSession({ ...session, graph });
}
export function beatGraph({
	width,
	height,
	kind,
	values,
	stages,
}: {
	width: number;
	height: number;
	kind: SceneBeatKind;
	values: readonly (number | undefined)[];
	stages: readonly Buffer[];
}) {
	const graph = layerGraph({ width, height });
	const zoom = kind === "impact-pulse";
	if (stages.length !== (zoom ? 14 : 8))
		throw new Error("Incomplete scene stages.");
	const [contrast, config, , , , , mask, color, light] = stages;
	const text = stages[stages.length - 2].toString("utf8");
	const phase = ({ seconds }: FrameTime) => ({
		ms: lumiPhase({ seconds, speed: values[0] ?? 0.5 }) * 3000,
	});
	const track = ({ name }: Pick<Parameters<typeof presetTrack>[0], "name">) => {
		const sample = presetTrack({ name, text: config.toString("utf8") });
		return (frame: FrameTime) => sample(phase(frame));
	};
	// Both motion blur passes sample the identity transform at every shutter position.
	let layer = graph.stage({
		...square,
		...inlineMaterial({
			text,
			replace: zoom
				? { u_brightness: "qClock.y" }
				: { u_swayX: "qClock.x", u_swayY: "qClock.y" },
		}),
		vertex: zoom
			? sceneQuad
					.replace("out vec2", "uniform vec4 qClock;\nout vec2")
					.replace("20.013144", "10.*(2.0013144*qClock.x)")
			: sceneQuad,
		inputs: { texture1: 0 },
		clock: (f) => (zoom ? punchClock(phase(f)) : swayClock(phase(f))),
	});
	if (zoom) {
		const vignette = track({ name: "LumiVignette" }),
			aberration = track({ name: "LumiChromaticAberration" });
		layer = graph.stage({
			...square,
			source: post({
				bytes: mask,
				names: [
					"u_midpoint",
					"u_featherPower",
					"u_featherPivot",
					"u_opacity",
					"u_intensity",
				],
			}),
			inputs: { u_inputTexture: layer },
			uniforms: {
				u_ScreenParams: [sceneSide, sceneSide, 1 / sceneSide, 1 / sceneSide],
				u_center: [0.5, 0.5],
				u_halfDiagonalLength: Math.SQRT1_2,
				u_geometricMeanSize: sceneSide,
			},
			clock: (f) => vignetteClock({ values: vignette(f) }),
		});
		layer = graph.stage({
			...square,
			source: post({ bytes: color, names: ["offsetX", "offsetY"] }),
			inputs: { texture1: layer },
			uniforms: { ratio: 1, progress: 0.1 },
			sourceAlpha: true,
			clock: (f) => {
				const [mix, offset = 0] = aberration(f);
				return [mix * offset, mix * offset];
			},
		});
	}
	const gain = track({ name: "LumiContrast" });
	layer = graph.stage({
		...square,
		source: post({
			bytes: contrast,
			names: [
				"u_pivotSlope",
				"u_leftSlopeDiff",
				"u_leftDiff",
				"u_rightSlopeDiff",
				"u_rightDiff",
				"u_intensity",
				"u_pivot",
				"u_xFactor",
			],
		}),
		inputs: { u_inputTexture: layer },
		uniforms: {},
		clock: (f) => contrastClock({ values: gain(f) }),
	});
	if (zoom) {
		const exposure = track({ name: "LumiExposure" });
		graph.stage({
			...square,
			source: post({ bytes: light, names: ["intensity"] }),
			inputs: { texture1: layer },
			sourceAlpha: true,
			uniforms: {},
			clock: exposure,
		});
	}
	compositeLastLayer({ graph });
	return graph;
}
