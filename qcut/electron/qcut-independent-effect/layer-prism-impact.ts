import { flightLens } from "./layer-flight-camera.js";
import { hasLayerClips } from "./layer-video.js";
import { PRISM_PARTICLES } from "./layer-prism-impact-presets.js";
import { kineticGlow } from "./layer-kinetic.js";
import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import { fragment, materialStages } from "./seek-graph.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { compositeLastLayer } from "./source-composite.js";
import { screenParams } from "./seek-edge-pass.js";
import { inverseLensCoefficients } from "./lens-polynomial.js";

function projection({ turn }: { turn: number }) {
	const [k1, k2] = inverseLensCoefficients({ turn });
	if (turn <= 150 / 180) return [k1, k2];
	if (turn < 178 / 180)
		return [218.48 * turn ** 73.79 - 54.266 + 69.83 * turn, k2];
	if (turn < 179.9 / 180)
		return [(658.399 * (turn - 178 / 180)) ** 4 + 110.58, k2];
	return [(33162 * (turn - 179.9 / 180)) ** 4 + 2443.4, k2];
}
function ramp({ time }: FrameTime) {
	return time <= 0.1 ? 3.333 * time + 0.0001 : 1;
}

export function prismImpactPlan({
	width,
	height,
	data,
	values,
	particles = false,
}: Pick<LayerSession, "width" | "height" | "data" | "values"> & {
	particles?: boolean;
}) {
	const graph = layerGraph({ width, height });
	const steps = materialStages({ data });
	if (steps.length !== 14)
		throw new Error("Incomplete prism impact materials.");
	const [motion, x, y, wave] = steps;
	const [lens, aa, split, radial, blend, crop] = steps.slice(8);
	const [distortion, blur, speed, horizontal, vertical, luminance] = values;
	const track = layerAnimation(data);
	const motor = "LumiMotionBlur2D_124-effect1#";
	const pan = track({ name: motor + "position#vector" }),
		tilt = track({ name: motor + "position#vector", axis: 1 }),
		zoom = track({ name: motor + "scale_x#number" }),
		exposure = track({ name: motor + "vIntensity#number" });
	const lastPan = track({ name: motor + "ae_pre_position#vector" }),
		lastTilt = track({ name: motor + "ae_pre_position#vector", axis: 1 }),
		lastZoom = track({ name: motor + "ae_pre_scale_x#number" });
	const screen = screenParams({ width, height });
	const camera = graph.stage({
		source: fragment({ bytes: motion })
			.replaceAll(/u_rotationFloatVector\[([0-5])\]/g, "0.")
			.replaceAll(/u_pivotVec2Vector\[([0-5])\]/g, "vec2(0.)")
			.replaceAll(/u_positionVec2Vector\[([0-5])\]/g, "pose($1.).xy")
			.replaceAll(/u_scaleVec2Vector\[([0-5])\]/g, "pose($1.).zz")
			.replace(
				"void main()",
				"vec3 pose(float i){return mix(qExtra.xyz,qClock.xyz,.75+i*qClock.w/5.);}\nvoid main()"
			),
		inputs: { u_inputImageTexture: 0 },
		uniforms: {
			u_ScreenParams: screen,
			u_minSamples: 12,
			u_maxSamples: 24,
			u_dither: 1,
			u_mirrorEdge: 1,
		},
		clock: (f) => [
			Math.fround(pan(f)) - 0.5,
			Math.fround(tilt(f)) - 0.5,
			1 + (zoom(f) - 1) * ramp(f),
			exposure(f),
			Math.fround(lastPan(f)) - 0.5,
			Math.fround(lastTilt(f)) - 0.5,
			lastZoom(f),
		],
	});
	const left = track({ name: "LumiLayer_204-trs#xPosition#number" }),
		top = track({ name: "LumiLayer_204-trs#yPosition#number" });
	const ratio = width / height;
	// Only landscape shifts the backdrop. Its horizontal scale changes up to 3:1.
	const offset = ratio >= 1 ? 35 * ratio : 0;
	const { depth: depthScale } = flightLens({ width, height });
	const sx =
		(1007 / 1080) *
		(Math.fround(313.286) / 100) *
		depthScale *
		(ratio <= 3 ? 1 / ratio : 1);
	const sy = (488 / 1920) * (Math.fround(247.387) / 100) * depthScale;
	const cosine = Math.cos((44 * Math.PI) / 180),
		sine = Math.sin((44 * Math.PI) / 180);
	// Preserve the extended camera quad. One byte at a mask edge can move the refracted color by several pixels.
	const mask = graph.stage({
		source: layerShader({
			body: "uniform sampler2D tex;void main(){pixel=any(greaterThan(abs(vUv-.5),vec2(.5)))?vec4(0.):texture(tex,vUv);}",
		}),
		inputs: { tex: -1 },
		uniforms: {},
		vertex: `#version 410 core
 uniform vec4 qClock,qExtra;
 out vec2 vUv;
 void main(){
 vec2 p=(vec2(1-(gl_VertexID&1),gl_VertexID>>1)*2.-1.)*10.;
 vUv=.5+vec2(1.,-1.)*p*.5;
 gl_Position=vec4(mat2(qClock)*p+qExtra.xy,0.,qExtra.z);
 }
 `,
		clock: (f) => [
			sx * cosine,
			-sx * ratio * sine,
			(sy * sine) / ratio,
			sy * cosine,
			((Math.fround(left(f)) - offset) / 540 - 1) * depthScale,
			(1 - (Math.fround(top(f)) + offset) / 960) * depthScale,
			depthScale,
		],
	});
	const size = ({ scale }: { scale: number }) => ({
		width: Math.max(1, Math.floor(width * scale)),
		height: Math.max(1, Math.floor(height * scale)),
	});
	const quarter = size({ scale: 0.25 });
	let depth = mask;
	for (const bytes of [x, y]) {
		depth = graph.stage({
			source: fragment({ bytes }),
			inputs: { inputImageTexture: depth },
			uniforms: { u_ScreenParams: screenParams(quarter), blurSize: 1.1 },
			...quarter,
		});
	}
	const adjustment = fragment({ bytes: blend });
	const adjust = ({
		base,
		layer,
		screenBlend = false,
	}: {
		base: number;
		layer: number;
		screenBlend?: boolean;
	}) =>
		graph.stage({
			source: adjustment,
			inputs: { u_baseTexure: base, u_sourceTexture: layer },
			uniforms: {
				u_blendMode: screenBlend ? 12 : 0,
				u_layerType: screenBlend ? 0 : 1,
				u_layerOpacity: 1,
				u_enableMatte: 0,
				u_matteMode: 0,
				u_hasBlend: 1,
				u_hasBaseTexture: 1,
				u_hasSourceTexture: 1,
				u_hasMatte: 0,
			},
		});
	const seq = "LumiAnimSeqLoadAndCrop_172-effect0#";
	const plate = particles ? track({ name: seq + "seqTime#number" }) : null;
	const opacity = particles ? track({ name: seq + "opacity#number" }) : null;
	const scene = opacity
		? adjust({
				base: camera,
				screenBlend: true,
				layer: graph.stage({
					source: fragment({
						bytes: crop,
						replace: { u_opacity: "qClock.x" },
					}).replace("#define uv0 vUv", "#define uv0 vec2(vUv.x,1.-vUv.y)"),
					inputs: { u_seqTexture: -2 },
					uniforms: {
						u_ScreenParams: screen,
						u_cropType: 0,
						u_edgeType: 0,
						u_seqTexSize: [PRISM_PARTICLES.width, PRISM_PARTICLES.height],
						u_scale: [1, 1],
						u_convertAlpha: 0,
					},
					clock: (f) => [opacity(f) * ramp(f)],
				}),
			})
		: camera;
	const shifted = graph.stage({
		source: fragment({ bytes: wave }),
		inputs: {
			sdfImageTexture: depth,
			inputImageTexture1: scene,
			inputImageTexture2: camera,
		},
		uniforms: { u_ScreenParams: screen, stepIns: 1.1, waveIns: 1.1 },
	});
	const shaped = adjust({ base: scene, layer: shifted });
	const flash = graph.stage({
		source: layerShader({
			body: "uniform sampler2D src;void main(){pixel=qClock.x>0.?vec4(1.):texture(src,vUv);}",
		}),
		inputs: { src: shaped },
		uniforms: {},
		clock: ({ time }) => [Number(time >= 0.5 && time < 0.566666)],
	});
	const gate = ({
		end,
		base,
		render,
	}: {
		end: number;
		base: number;
		render: () => number;
	}) => {
		const visible = ({ time }: FrameTime) => time < end;
		const active = graph.during({ visible, render });
		return graph.stage({
			source: layerShader({
				body: "uniform sampler2D src,idle;void main(){pixel=qClock.x>0.?texture(src,vUv):texture(idle,vUv);}",
			}),
			inputs: { src: active, idle: base },
			uniforms: {},
			clock: (f) => [Number(visible(f))],
		});
	};
	const threshold = track({ name: "LumiGlow_37-effect0#threshold#number" });
	const lit = gate({
		end: 1.7,
		base: flash,
		render: () => {
			const layer = kineticGlow({
				graph,
				width,
				height,
				stages: steps.slice(4, 8),
				layer: flash,
				targetScale: 0.1625,
				radius: 50,
				sourceAlpha: true,
				whiteRamp: true,
				threshold: (f) =>
					Math.max(
						0,
						Math.min(
							1,
							1 -
								(1 - threshold(f)) *
									(luminance === undefined ? 0.6 : luminance * 1.6666666)
						)
					),
				intensity: (f) => 2 * ramp(f),
			});
			return adjust({ base: flash, layer });
		},
	});
	const lensTrack = "LumiOpticsCompensation_35-effect0#";
	const fov = track({ name: lensTrack + "fov#number" }),
		cx = track({ name: lensTrack + "center#vector" }),
		cy = track({ name: lensTrack + "center#vector", axis: 1 });
	const blit = "LumiBlit_40-effect0#";
	const gain = track({ name: blit + "GlobalTransform#number" }),
		center = track({ name: blit + "CenterStart#vector" }),
		scale = track({ name: blit + "ScaleStart#number" });
	const amount = track({ name: "LumiRadialBlur_41-effect0#amount#number" });
	gate({
		end: 1.866666,
		base: lit,
		render: () => {
			const warped = graph.stage({
				source: fragment({
					bytes: lens,
					replace: {
						u_distortParam1: "qClock.x",
						u_distortParam2: "qClock.y",
						u_center: "qClock.zw",
					},
				}),
				inputs: { u_inputTexture: lit },
				uniforms: {
					u_fovXScale: 1,
					u_fovYScale: height / width,
					u_inverseLensDistortion: 1,
					u_fillBorders: 1,
				},
				clock: (f) => [
					...projection({
						turn:
							Math.min(
								1,
								(fov(f) / 180) * (distortion === undefined ? 1 : 2 * distortion)
							) * ramp(f),
					}),
					cx(f),
					cy(f),
				],
			});
			const sampled = adjust({
				base: lit,
				layer: graph.stage({
					source: fragment({ bytes: aa }),
					inputs: { u_inputTexture: warped },
					uniforms: { u_ScreenParams: screen },
				}),
			});
			const dispersed = adjust({
				base: sampled,
				layer: graph.stage({
					source: fragment({
						bytes: split,
						replace: {
							u_scaleStart: "qClock.xy",
							u_centerX: "qClock.z",
							u_centerY: "qClock.w",
						},
					}),
					inputs: { u_inputTexture: sampled },
					uniforms: {
						u_ScreenParams: screen,
						u_scaleEnd: [1, 1],
						u_angleStart: 0,
						u_angleEnd: 0,
						u_colorStart: [0, 0, 1, 1],
						u_colorMid: [0, 1, 0, 1],
						u_colorEnd: [1, 0, 0, 1],
						u_fallOff: 0,
					},
					clock: (f) => {
						const s = (((scale(f) / 100 - 1) * gain(f)) / 100) * ramp(f);
						// Both offsets derive from the horizontal center key.
						const origin = center(f);
						return [
							1 + s * (horizontal === undefined ? 1 : horizontal * 1.66666),
							1 + s * (vertical === undefined ? 1 : vertical * 1.6666666),
							origin / 1080,
							1 - origin / 1920,
						];
					},
				}),
			});
			return adjust({
				base: dispersed,
				layer: graph.stage({
					source: fragment({
						bytes: radial,
						replace: { u_intensity: "qClock.x" },
					}),
					inputs: { u_inputTexture: dispersed },
					uniforms: {
						u_blurType: 0,
						u_inverseGammaCorrection: 0,
						u_gamma: 2.2,
						u_center: [0.5, 0.5],
						u_quality: 10,
						u_sampleScale: 8,
						u_sampleBias: 5,
						u_weightDecay: 1,
						u_normalizationSample: 50,
						u_dither: 0,
						u_borderType: 0,
						u_blurAlpha: 1,
					},
					clock: (f) => [
						(amount(f) / 200) *
							ramp(f) *
							(blur === undefined ? 1 : blur * 1.6666),
					],
				}),
			});
		},
	});
	compositeLastLayer({ graph });
	return {
		graph,
		premultiply: "heightMap",
		clips: particles ? [PRISM_PARTICLES] : [],
		video: plate
			? (f: FrameTime) => [
					Math.max(
						0,
						Math.min(
							PRISM_PARTICLES.frames - 1,
							Math.floor(plate(f) * PRISM_PARTICLES.fps) - 1
						)
					),
				]
			: undefined,
		timing: {
			duration: Number.MAX_SAFE_INTEGER,
			initialSpeed: speed === undefined ? 1 : speed * 3,
		},
	};
}
export async function openPrismImpact(session: LayerSession) {
	// Some installs have only a misdecoded filename. The native layer is transparent unless the scene's exact path exists.
	const particles = await hasLayerClips({
		profile: { ...session.profile, clips: [PRISM_PARTICLES] },
	});
	return openLayerSession({
		...session,
		...prismImpactPlan({ ...session, particles }),
	});
}
