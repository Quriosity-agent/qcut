import { orbitSource, orbitLens } from "./layer-orbit.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { deepGlow } from "./layer-footage-glow.js";
import { blurKernel, resampleBlur, referenceSize } from "./layer-blur.js";
import { fragment, materialStages } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { sourceComposite } from "./source-composite.js";
type PianoSettings = Pick<
	LayerSession,
	"data" | "width" | "height" | "values" | "profile"
>;
function softenKeys({
	graph,
	key,
	x,
	y,
	width,
	height,
}: {
	graph: LayerGraph;
	key: number;
	x: Buffer;
	y: Buffer;
	width: number;
	height: number;
}) {
	const { scale, samples } = blurKernel({
		quality: 0.15309445929276,
		amount: 10,
	});
	const radius = referenceSize({ width, height }) / 100,
		distance = radius / samples;
	const { size, reduced } = resampleBlur({
		graph,
		layer: key,
		width,
		height,
		scale,
	});
	let mask = reduced;
	for (const horizontal of [true, false]) {
		const axis = horizontal ? "X" : "Y";
		mask = graph.stage({
			...size,
			source: fragment({ bytes: horizontal ? x : y }),
			inputs: { u_inputTexture: mask },
			uniforms: {
				u_ScreenParams: screenParams(size),
				u_spaceDither: 0,
				u_borderType: 3,
				u_blurAlpha: 1,
				u_gamma: 2.2,
				u_inverseGammaCorrection: 0,
				["u_sample" + axis]: samples,
				["u_sigma" + axis]: radius / (horizontal ? width : height) / 2.5,
				u_stepX: distance / width,
				u_stepY: distance / height,
			},
		});
	}
	return graph.place({ layer: mask });
}

export function pianoPlan(session: PianoSettings) {
	const {
		width,
		height,
		profile,
		data,
		values: [speed, luminance = 0.5, distortion = 1 / 3],
	} = session;
	const graph = layerGraph(session),
		tracks = layerAnimation(data);
	const stages = materialStages(session);
	const [clip] = profile.clips ?? [];
	if (!clip || stages.length !== 15)
		throw new Error("Incomplete piano flow material.");
	const [crop, extract, x, y, heightMap, blur, , light] = stages;
	const activeUntil = clip.frames / clip.fps;

	const black = tracks({ name: "LumiExtract_104-effect0#blackField#number" });
	const pos = tracks({ name: "LumiLayer_105-trs-matte-blend#position#vector" });
	const opacity = tracks({
		name: "LumiLayer_105-trs-matte-blend#opacity#number",
	});
	const surface = tracks({
		name: "LumiCaustics_103-effect0#surfaceHeight#number",
	});
	const amount = tracks({ name: "LumiLayer_102-trs-blend#opacity#number" });
	const bloom = tracks({ name: "LumiDeepGlow_101-effect0#exposure#number" });
	const brightness = tracks({
		name: "LumiBrightness_101-effect1#brightnessIntensity#number",
	});
	const video = graph.stage({
		source: fragment({ bytes: crop }),
		inputs: { u_seqTexture: -1 },
		uniforms: {
			u_yFlip: 1,
			u_convertAlpha: 0,
			u_ScreenParams: screenParams(session),
			u_scale: [1.11, 1.11],
			u_rotation: 0,
			u_position: [0, 0],
			u_pivot: [0, 0],
			u_seqTexSize: [clip.width, clip.height],
			u_cropType: 1,
			u_edgeType: 1,
			u_opacity: 1,
		},
	});
	const key = graph.stage({
		source: fragment({ bytes: extract, replace: { u_BlackField: "qClock.x" } }),
		inputs: { u_InputTexture: video },
		uniforms: {
			u_BlackSoft: 90 / 255,
			u_WhiteField: 1,
			u_WhiteSoft: 0,
			u_Reverse: 0,
		},
		clock: (f) => [black(f) / 255],
	});
	const mask = softenKeys({ graph, key, x, y, width, height });
	// A flat offset crosses the glow threshold at the wrong pixels on the mirror seam.
	const { aspect, depth, rayScale } = orbitLens(session);
	const shifted = graph.stage({
		source: orbitSource({
			bytes: stages[14],
			translated: true,
			animateOpacity: true,
		}),
		inputs: { u_sourceTexture: 0, u_baseTexure: 0, u_maskTexture: mask },
		uniforms: {
			depth,
			rayScale,
			u_enableMatte: 1,
			u_matteMode: 0,
			u_blendMode: 0,
			u_layerType: 0,
			u_hasMatte: 1,
			u_layerOpacity: 1,
			u_hasBlend: 1,
			u_hasBaseTexture: 0,
			u_hasSourceTexture: 1,
			u_hasTrs: 1,
			u_mirrorEdge: 1,
		},
		clock: (f) => [
			(pos(f) / 480 - 1) * aspect,
			0,
			1,
			0,
			aspect,
			0,
			opacity(f) / 100,
		],
	});
	let waves = graph.stage({
		source: fragment({ bytes: heightMap }),
		inputs: { u_inputTexture: video },
		uniforms: { u_property: 5, u_edgeMode: 2 },
	});
	const smoothness = 26.8969298245614;
	const q = (0.1275787160773 * 10) / smoothness;
	const low = {
		width: Math.max(1, Math.floor(width * q)),
		height: Math.max(1, Math.floor(height * q)),
	};
	for (const angle of [0, Math.PI / 2, 0, Math.PI / 2])
		waves = graph.stage({
			...low,
			source: fragment({ bytes: blur }),
			inputs: { u_inputTexture: waves },
			uniforms: {
				u_ScreenParams: screenParams(low),
				u_stride: 0.3,
				u_angle: angle,
				u_steps: Math.floor(smoothness * 5),
			},
		});
	const edge = Math.min(width, height);
	// The normal map only affects light and caustics. Both have zero strength.
	const refracted = graph.stage({
		source: fragment({
			bytes: light,
			replace: { u_height: "qClock.x" },
		}).replace("#define v_xy vUv", "#define v_xy ((vUv-.5)*u_ScreenParams.xy)"),
		inputs: {
			u_heightTexture: waves,
			u_normalTexture: waves,
			u_bottomTexture: shifted,
			u_skyTexture: 0,
		},
		uniforms: {
			u_ScreenParams: screenParams(session),
			u_lightMode: 1,
			u_lightDirOrPos: [-width / 2, height / 2, edge * 0.8],
			u_height0: edge / 20,
			u_refract: 2.85,
			u_bottomEdgeMode: 2,
			u_bottomSize: [width, height],
			u_causticsIntensity: 0,
			u_waterColor: [1, 1, 1, 1],
			u_waterOpacity: 0,
			u_skyIntensity: 0,
			u_skyReflect: 0,
			u_skyEdgeMode: 2,
			u_skySize: [width, height],
			u_lightColor: [1, 1, 1],
			u_lightDiffuse: 0,
			u_lightIntensity: 0,
			u_diffuse: 2,
			u_specular: 0.7,
			u_specularExp: 12,
		},
		clock: (f) => [(edge / 20) * surface(f) * (0.5 + distortion * 1.5)],
	});
	const plate = graph.blend({
		background: refracted,
		foreground: video,
		mode: "multiply",
		opacity: (f) => amount(f) / 100,
	});
	const glow = deepGlow({
		width,
		height,
		graph,
		layer: plate,
		stages: stages.slice(8, 13),
		radius: 288,
		quality: 0.42526238692434,
		threshold: 0.64,
		thresholdSmooth: 0.5,
		ratio: 0.55,
		exposure: (f) => bloom(f) * 2 * luminance,
	});
	graph.stage({
		source: fragment({
			bytes: stages[13],
			replace: { u_intensity: "qClock.x" },
		}),
		inputs: { u_inputTexture: glow },
		uniforms: {},
		clock: (f) => [brightness(f) * 0.6 * luminance],
	});
	// The key spans 50/30 seconds. The decoder reports the clip duration in whole milliseconds.
	const fps = (clip.frames * 1000) / Math.round(activeUntil * 1000);
	return {
		graph,
		clips: [{ ...clip, keyDuration: activeUntil, fps }],
		timing: { speed, activeUntil },
	};
}
export async function openPiano(session: LayerSession) {
	const plan = pianoPlan(session);
	const active = await openLayerSession({ ...session, ...plan });
	return sourceComposite({ session: active, coverage: "premultiplied" });
}
