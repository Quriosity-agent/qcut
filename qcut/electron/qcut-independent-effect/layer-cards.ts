import { openingCards, cascadeCards } from "./layer-cards-motion.js";
import { mirrorPlane } from "./layer-cards-mirror.js";
import { layerAnimation } from "./layer-animation.js";
import {
	layerGraph,
	type FrameTime,
	type LayerGraph,
} from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { LAYER_CARDS_PRESETS } from "./layer-cards-presets.js";

export type CardsKind = (typeof LAYER_CARDS_PRESETS)[number]["kind"];
export function isCards(kind: string): kind is CardsKind {
	return LAYER_CARDS_PRESETS.some((p) => p.kind === kind);
}
interface CardInputs {
	width: number;
	height: number;
	values: LayerSession["values"];
	animation?: Buffer | null;
}
export interface CardPlan {
	graph: LayerGraph;
	session: CardInputs;
	screen: number[];
	stages: readonly Buffer[];
}
type Clock = (f: FrameTime) => number[];
function radial({
	graph,
	bytes,
	input,
	weight,
	clock,
}: {
	graph: LayerGraph;
	bytes: Buffer;
	input: number;
	weight: number;
	clock: Clock;
}) {
	return graph.stage({
		source: fragment({
			bytes,
			replace: { u_center: "qClock.xy", u_intensity: "qClock.z" },
		}),
		inputs: { u_inputTexture: input },
		uniforms: {
			u_inverseGammaCorrection: 0,
			u_gamma: 2.2,
			u_blurType: 1,
			u_quality: 20,
			u_sampleScale: 8,
			u_sampleBias: 5,
			u_weightDecay: weight,
			u_normalizationSample: 50,
			u_dither: 0.5,
			u_borderType: 0,
			u_blurAlpha: 1,
		},
		clock,
	});
}
// The material avoids the singularity of an axis aligned with the frame edge.
export function cardAxis({ degrees }: { degrees: number }) {
	const modulo = ((degrees % 90) + 90) % 90;
	return ((degrees - (modulo < 0.01 ? 0.01 : 0)) * Math.PI) / 180;
}
function shakeLens({
	graph,
	session,
	screen,
	stages: [zoom, geometry, lens],
}: CardPlan) {
	const [speed, amount = 0.5] = session.values;
	const track = layerAnimation(session);
	const key = "LumiRadialBlur_32-effect0#center#vector";
	const x = track({ name: key }),
		y = track({ name: key, axis: 1 });
	const angle = track({ name: "LumiGeometry_34-effect0#rotationAxis#number" });
	const radius = track({ name: "LumiCCLens_42-effect0#radius#number" });
	const blur = radial({
		graph,
		bytes: zoom,
		input: 0,
		weight: 1,
		clock: (f) => [x(f), y(f), 0.15 * amount],
	});

	const tilted = graph.stage({
		source: fragment({
			bytes: geometry,
			replace: { u_rotationAxis: "qClock.x" },
		}),
		inputs: { u_inputTex: blur },
		uniforms: { u_rotation: 0 },
		clock: (f) => [cardAxis({ degrees: angle(f) })],
	});

	graph.stage({
		source: fragment({ bytes: lens, replace: { u_Radius: "qClock.x" } }),
		inputs: { u_InputTex: tilted },
		uniforms: {
			u_ScreenParams: screen,
			u_Center: [0.5, 0.5],
			u_Convergence: 100,
		},
		clock: (f) => [radius(f)],
	});

	return { speed, duration: 2.96 };
}
function turbulentHit({
	graph,
	session,
	screen,
	stages: [noise, displace, zoom],
}: CardPlan) {
	const [speed, distortion = 0.5, amount = 0.5] = session.values;
	const track = layerAnimation(session);
	const size = track({
		name: "LumiTurbulenceDisplacement_101-effect0#size#number",
	});
	const quantity = track({
		name: "LumiTurbulenceDisplacement_101-effect0#quantity#number",
	});
	const strength = track({ name: "LumiRadialBlur_101-effect1#amount#number" });
	const parameters = (f: FrameTime) => [
		2 * distortion * quantity(f),
		2 * distortion * size(f),
	];
	const width = Math.max(1, Math.floor(session.width * 0.25)),
		height = Math.max(1, Math.floor(session.height * 0.25));
	const turbulence = graph.stage({
		width,
		height,
		source: fragment({ bytes: noise, replace: { u_Scale: "qClock.xx" } }),
		inputs: {},
		uniforms: {
			u_Cycle: 300,
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_Offset: [0, 0],
			u_Rotate: 0,
			u_type: 0,
			u_Complexity: 5,
			u_Evolution: 0,
			u_SubImpact: 0.6,
			u_SubScale: 56,
			u_SubRotate: 0,
			u_SubOffset: [0, 0],
		},
		clock: parameters,
	});
	const distortionLayer = graph.stage({
		source: fragment({
			bytes: displace,
			replace: { u_Scale: "qClock.xx", u_Contrast: "qClock.y" },
		}),
		inputs: { inputImageTexture: 0, noiseTexture: turbulence },
		uniforms: {
			u_Brightness: 0,
			u_ScreenParams: screen,
			u_Range: 0.3,
			u_type: 0,
			u_fix_type: 1,
			motion_tile_type: 0,
		},
		clock: parameters,
	});
	radial({
		graph,
		bytes: zoom,
		input: distortionLayer,
		weight: 0.965,
		clock: (f) => [0.5, 0.5, amount * strength(f) * 0.01],
	});

	return { speed, duration: 3.04 };
}
const builders = {
	"cascade-cards": cascadeCards,
	"opening-cards": openingCards,
	"shake-lens": shakeLens,
	"turbulent-hit": turbulentHit,
	"mirror-plane": mirrorPlane,
};
export function cardsGraph({
	kind,
	stages,
	...session
}: CardInputs & { kind: CardsKind; stages: readonly Buffer[] }) {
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
export function openCards({
	kind,
	...session
}: LayerSession & { kind: CardsKind }) {
	const { width, height, values, data } = session;
	const plan = cardsGraph({
		kind,
		width,
		height,
		values,
		animation: data.animation,
		stages: materialStages(session),
	});
	return openLayerSession({ ...session, ...plan });
}
