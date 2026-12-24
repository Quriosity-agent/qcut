import { layerAnimation } from "./layer-animation.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { LAYER_CARDS_GLOW_PRESETS } from "./layer-cards-glow-presets.js";
import type { CardPlan } from "./layer-cards.js";
export type CardGlowKind = (typeof LAYER_CARDS_GLOW_PRESETS)[number]["kind"];
export function isCardGlow(kind: string): kind is CardGlowKind {
	return LAYER_CARDS_GLOW_PRESETS.some((p) => p.kind === kind);
}
type Channel = (frame: FrameTime) => number;
function bloom({
	graph,
	session,
	stages: [, mask, x, y, blend],
	input,
	radius,
	threshold,
	intensity,
}: CardPlan & {
	input: number;
	radius: number;
	threshold: Channel;
	intensity: Channel;
}) {
	const width = Math.min(240, session.width);
	const height =
		session.width <= 240
			? session.height
			: Math.max(1, Math.floor((session.height / session.width) * width));
	const size = (radius * 240) / 360;
	let layer = graph.stage({
		width,
		height,
		source: fragment({ bytes: mask, replace: { u_Threshold: "qClock.x" } }),
		inputs: { u_InputTexture: input },
		uniforms: { u_GlowChannels: 0, u_Delta: 0.075 },
		clock: (f) => [threshold(f)],
	});
	// The glow cameras use mirrored sampler wrap in addition to the material edge flag.
	for (const bytes of [x, y]) {
		layer = graph.stage({
			width,
			height,
			source: fragment({ bytes }).replace(
				/texture2D\(u_InputTexture, (\w+)\)/g,
				"texture2D(u_InputTexture, 1.-abs(mod($1,2.)-1.))"
			),
			inputs: { u_InputTexture: layer },
			uniforms: {
				u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
				u_Radius: size,
				u_MaxRadius: 15,
				u_Sigma: 2 * (size / 2.4) ** 2,
				u_edgeMode: 1,
			},
		});
	}
	return graph.stage({
		source: fragment({
			bytes: blend,
			replace: { u_Threshold: "qClock.x", u_Intensity: "qClock.y" },
		}),
		inputs: { u_InputTexture: input, u_BlurTexture: layer },
		uniforms: {
			u_GlowChannels: 0,
			u_ShowMode: 2,
			u_ColorA: [0, 0, 0],
			u_ColorB: [1, 1, 1],
			u_Combine: 1,
		},
		clock: (f) => [threshold(f), intensity(f)],
	});
}
function sweptPose({ bytes }: { bytes: Buffer }) {
	const source = fragment({ bytes })
		.replaceAll(/u_rotationFloatVector\[([0-5])\]/g, "pose($1.).w")
		.replaceAll(/u_positionVec2Vector\[([0-5])\]/g, "pose($1.).xy")
		.replaceAll(/u_scaleVec2Vector\[([0-5])\]/g, "pose($1.).zz")
		.replaceAll(/u_pivotVec2Vector\[([0-5])\]/g, "vec2(0.)")
		.replace(
			"void main()",
			"vec4 pose(float i){return mix(qExtra,qClock,.75+i*1.75/5.);}\nvoid main()"
		);
	if (
		!source.includes("pose(5.).xy") ||
		!source.includes("pose(5.).zz") ||
		!source.includes("pose(5.).w")
	)
		throw new Error("Invalid motion shutter material.");
	return source;
}
function adjusted({
	graph,
	bytes,
	input,
	base,
}: {
	graph: CardPlan["graph"];
	bytes: Buffer;
	input: number;
	base: number;
}) {
	return graph.stage({
		source: fragment({ bytes }),
		inputs: { u_sourceTexture: input, u_baseTexure: base },
		uniforms: {
			u_layerType: 1,
			u_blendMode: 0,
			u_hasBlend: 1,
			u_hasSourceTexture: 1,
			u_hasBaseTexture: 1,
			u_hasTrs: 0,
			u_hasMatte: 0,
			u_layerOpacity: 1,
			u_alpha: 1,
		},
	});
}
function animeHalo({ graph, screen, session, stages }: CardPlan) {
	const track = layerAnimation(session);
	const clock = ["", "ae_pre_"].flatMap((prefix) => {
		const key = "LumiMotionBlur2D_35-effect0#" + prefix;
		return [
			"position#vector",
			"position#vector",
			"scale_x#number",
			"rotate#number",
		].map((suffix, i) => track({ name: key + suffix, axis: i === 1 ? 1 : 0 }));
	});
	const input = graph.stage({
		source: sweptPose({ bytes: stages[0] }),
		inputs: { u_inputImageTexture: 0 },
		uniforms: {
			u_skipSample: 0,
			u_ScreenParams: screen,
			u_minSamples: 12,
			u_maxSamples: 24,
			u_dither: 1,
			u_mirrorEdge: 1,
		},
		clock: (f) =>
			clock.map((channel, index) => channel(f) - (index % 4 < 2 ? 0.5 : 0)),
	});
	const threshold = track({
		name: "LumiBCCGlowOBS_35-effect1#glowThreshold#number",
	});
	const output = bloom({
		graph,
		screen,
		session,
		stages,
		input,
		radius: 20,
		threshold,
		intensity: () => 1,
	});
	adjusted({ graph, bytes: stages[5], input: output, base: 0 });
	return { duration: 3 - 0.00001, speed: session.values[0] };
}
function projectCard({
	graph,
	session,
	bytes,
	input,
	mirror,
	clock,
}: Pick<CardPlan, "graph" | "session"> & {
	bytes: Buffer;
	input: number;
	mirror: boolean;
	clock: (frame: FrameTime) => number[];
}) {
	const source = fragment({ bytes })
		.replace(
			"uniform mat4 u_mvMat;",
			`
 uniform float aspect,depth;
 #define u_mvMat mat4(aspect*qClock.z,0.,0.,0.,0.,qClock.w,0.,0.,0.,0.,1.,0.,qClock.x,qClock.y,-depth,1.)
 `
		)
		.replace(
			"uniform mat4 u_pMat;",
			`
 #define u_pMat mat4(aspect/depth,0.,0.,0.,0.,1./depth,0.,0.,0.,0.,0.,0.,0.,0.,-1.,5.)
 `
		);
	if (!source.includes("#define u_mvMat") || !source.includes("#define u_pMat"))
		throw new Error("Invalid glow projection material.");
	const aspect = session.width / session.height;
	return graph.stage({
		source,
		inputs: { u_sourceTexture: input },
		uniforms: {
			aspect,
			depth: aspect / Math.tan((19.8 * Math.PI) / 180),
			u_hasSourceTexture: 1,
			u_hasTrs: 1,
			u_alpha: 1,
			u_mirrorEdge: Number(mirror),
			u_hasBlend: 0,
			u_hasMatte: 0,
		},
		clock,
	});
}
function springHalo({ graph, screen, session, stages }: CardPlan) {
	const [speed, light = 0.5, travel, blur = 0.5] = session.values;
	const track = layerAnimation(session);
	// Unset sliders preserve the two authored tracks at unit gain.
	const movement = travel === undefined ? 1 : travel * 1.5;
	const scale = travel === undefined ? 1 : travel * 2;
	const [x, y, w, h] = ["position", "scale"].flatMap((key) =>
		[0, 1].map((axis) =>
			track({ name: "LumiLayer_14-trs#" + key + "#vector", axis })
		)
	);
	const input = projectCard({
		graph,
		session,
		bytes: stages[0],
		input: 0,
		mirror: true,
		clock: (f) => [
			(((x(f) / 540 - 1) * session.width) / session.height) * movement,
			(1 - y(f) / 960) * movement,
			1 + (w(f) / 100 - 1) * scale,
			1 + (h(f) / 100 - 1) * scale,
		],
	});
	const power = track({
		name: "LumiBCCGlowOBS_32-effect0#glowIntensity#number",
	});
	const glow = bloom({
		graph,
		screen,
		session,
		stages,
		input,
		radius: 50,
		threshold: () => 0.63,
		intensity: (f) => power(f) * light * 2,
	});
	const angle = track({ name: "LumiDirectionBlur_32-effect1#angle#number" }),
		amount = track({ name: "LumiDirectionBlur_32-effect1#intensity#number" });
	const output = graph.stage({
		source: fragment({
			bytes: stages[5],
			replace: { u_Sample: "qClock.x", u_Angle: "qClock.y" },
		}),
		inputs: { u_InputTexture: glow },
		uniforms: {
			u_Steps: 3,
			u_ExpandFlag: 0,
			u_mirrorEdge: 0,
			u_ScreenParams: screen,
		},
		clock: (f) => [Math.floor(amount(f) * 2 * blur), 90 - angle(f)],
	});
	adjusted({ graph, bytes: stages[0], input: output, base: input });
	return { duration: 3.003003 - 0.00001, speed };
}
function flashHalo({
	graph,
	session,
	stages: [pre, down, blur, merge, post, project],
}: CardPlan) {
	const { width, height } = session;
	const track = layerAnimation(session);
	const energy = track({ name: "LumiDeepGlow_27-effect0#exposure#number" });
	const [x, y] = [0, 1].map((axis) =>
		track({ name: "LumiLayer_27-trs#scale#vector", axis })
	);
	const threshold = graph.stage({
		source: fragment({ bytes: pre }),
		inputs: { u_inputTex: 0 },
		uniforms: {
			u_threshold: 0,
			u_thresholdSmooth: 0,
			u_greyScale: 0,
			u_gamma: 1,
			u_gammaValue: 2,
			u_ca: 0,
			u_view: 1,
		},
	});
	let input = threshold;
	const base = Math.max(width, height);

	// The final combine reads the odd ping-pong target. All passes share the
	// downsample buffers at their last configured scale.
	const scale = 0.35;
	const size = {
		width: Math.max(1, Math.floor(width * scale)),
		height: Math.max(1, Math.floor(height * scale)),
	};
	for (const [index, steps] of [3, 3, 6].entries()) {
		const iteration = index + 1;
		let reduced = graph.stage({
			...size,
			source: fragment({ bytes: down }),
			inputs: { u_inputTex: input },
			uniforms: {},
		});
		for (const angle of [0, 90]) {
			reduced = graph.stage({
				...size,
				source: fragment({ bytes: blur }),
				inputs: { u_inputTex: reduced },
				uniforms: {
					u_steps: steps,
					u_stepsInt: 1.25,
					u_stride: iteration / base,
					u_sigma: 4,
					u_angle: angle,
					u_rotate: 0,
					u_aspect: [width / base, height / base],
					u_gammaValue: 2,
				},
			});
		}
		input = graph.stage({
			source: fragment({ bytes: merge, replace: { u_mult: "qClock.x" } }),
			inputs: { u_inputTex: input, u_blurTex: reduced },
			uniforms: {
				u_gammaValue: 2,
				u_opacity: (2 * 0.05 ** 0.125) / iteration,
				u_comp: 1,
				u_blendMode: 0,
			},
			clock: (f) => [energy(f)],
		});
	}
	const glow = graph.stage({
		source: fragment({ bytes: post }),
		inputs: { u_inputTex: 0, u_thresholdTex: threshold, u_blurTex: input },
		uniforms: {
			u_unmult: 1,
			u_tint: 0,
			u_srcOpacity: 1,
			u_view: 1,
			u_blendMode: 0,
		},
	});
	projectCard({
		graph,
		session,
		bytes: project,
		input: glow,
		mirror: false,
		clock: (f) => [0, 0, x(f) / 100, y(f) / 100],
	});
	return { duration: 3 - 0.00001, speed: session.values[0] };
}
const builders = {
	"flash-halo": flashHalo,
	"spring-halo": springHalo,
	"anime-halo": animeHalo,
};
export function cardGlowGraph({
	kind,
	stages,
	...session
}: CardPlan["session"] & { kind: CardGlowKind; stages: CardPlan["stages"] }) {
	const { width, height } = session;
	const graph = layerGraph({ width, height });
	const timing = builders[kind]({
		graph,
		session,
		screen: [width, height, 1 + 1 / width, 1 + 1 / height],
		stages,
	});
	graph.stage(sourceOverStage({ layer: graph.passes.length }));
	return { graph, timing };
}
export function openCardGlow({
	kind,
	...session
}: LayerSession & { kind: CardGlowKind }) {
	const {
		width,
		height,
		values,
		data: { animation },
	} = session;
	return openLayerSession({
		...session,
		...cardGlowGraph({
			kind,
			width,
			height,
			values,
			animation,
			stages: materialStages(session),
		}),
	});
}
