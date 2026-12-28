import { roundLattice } from "./seek-turbulence.js";
import { layerAnimation } from "./layer-animation.js";
import { type FrameTime, type LayerGraph } from "./layer-composition.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { pairedShaders } from "./layer-vertex.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function neonTimeline({ animation }: { animation: Buffer }) {
	const track = layerAnimation({
		animation: Buffer.from(
			animation
				.toString("utf8")
				.replace(/\bdata\.ae_attribute\s*=/, "local ae_attribute =")
		),
		trackTable: "ae_attribute",
		subdivisions: 14,
		endpointsOnly: true,
	});
	const chroma = track({ name: "ADBE_Glitch_Signal_1_CN" });
	const hue = track({ name: "ADBE_Glitch_Signal_2_HN" });
	const opacity = track({ name: "ADBE_Glitch_Signal_2_OP" });
	const additive = track({ name: "ADBE_Opacity_Add_Mat" });
	const sequenceTime = ({ seconds }: { seconds: number }) => (seconds / 3) % 1;
	// Signal keys stretch to the clip. The two foreground strips keep their own three-second clock.
	function signalTime({ seconds, duration }: FrameTime) {
		return { time: 90 * ((seconds / Math.max(2.8, duration)) % 1) };
	}
	return {
		first: (f: FrameTime) => chroma(signalTime(f)) * 0.006,
		second: (f: FrameTime) => hue(signalTime(f)) * 0.006,
		opacity: (f: FrameTime) => opacity(signalTime(f)) * 0.01,
		additive: (f: FrameTime) => additive({ time: 90 * sequenceTime(f) }) * 0.01,
		indices(frame: { seconds: number }) {
			const phase = sequenceTime(frame);
			const stage = Math.max(0, Math.min(1, (89 * phase - 34) / 32));
			return [Math.floor(stage * 31), Math.floor(phase * 90 + 1e-6) % 90];
		},
	};
}

interface Surface {
	graph: LayerGraph;
	width: number;
	height: number;
	shaders: Buffer[];
	controls: number[];
	coverage: number;
	animation: Buffer;
}

export function neonSignal({
	graph,
	width,
	height,
	shaders,
	controls,
	coverage,
	animation,
}: Surface) {
	if (shaders.length !== 26 || controls.length !== 5)
		throw new Error("Incomplete neon signal material.");
	const [
		radius,
		blueY,
		soften,
		band,
		combine,
		normal,
		blueX,
		redX,
		sobel,
		distort,
		sharp,
		offset,
		,
		threshold,
		purple,
		blur,
		copy,
		add,
		noise,
		mix,
		detail,
		light,
		grain,
		redY,
		normalVertex,
		addVertex,
	] = shaders;
	// On startup the nested scripts replace the requested sharpness and luminance
	// with their authored values before the first draw.
	const [texture, , , intensity, filter] = controls;
	const clock = neonTimeline({ animation });
	const screen = { u_ScreenParams: screenParams({ width, height }) };
	const mask = { u_FaceMaskTex: coverage };
	function gaussian({
		input,
		strength,
		angle = 0,
		steps = 1,
	}: {
		input: number;
		strength: number;
		angle?: number;
		steps?: number;
	}) {
		return graph.stage({
			source: fragment({ bytes: blur }),
			inputs: { u_InputTex: input, ...mask },
			uniforms: {
				...screen,
				u_Angle: angle,
				u_Strength: strength,
				u_Steps: steps,
				u_Mask: 0,
			},
		});
	}
	function cross({ input, strength }: { input: number; strength: number }) {
		return gaussian({
			input: gaussian({ input, strength }),
			strength,
			angle: 90,
		});
	}
	const chromatic = graph.stage({
		source: fragment({ bytes: offset }),
		inputs: { u_InputTex: 0, u_FilterTex: -4, ...mask },
		uniforms: {
			...screen,
			u_R_Offset: [1, -1],
			u_G_Offset: [0, 0],
			u_B_Offset: [0, 1],
			u_Alpha: 0,
		},
	});
	function split({
		input,
		angle,
		distance,
	}: {
		input: number;
		angle: number;
		distance: number;
	}) {
		return graph.stage({
			source: fragment({ bytes: radius }),
			inputs: { u_InputTex: input, ...mask },
			uniforms: { ...screen, u_Angle: angle, u_Radius: distance },
		});
	}
	const fringe = split({ input: chromatic, angle: 3, distance: 1.3 });
	const tint = split({ input: fringe, angle: 90, distance: 1.5 });
	const base = cross({ input: 0, strength: 6 });
	const edges = graph.stage({
		source: fragment({ bytes: sobel }),
		inputs: { u_InputImageTexture: base },
		uniforms: {
			...screen,
			u_GrayColor: 1,
			u_LowerLimit: 0,
			u_UpperLimit: 1,
			u_Brightness: 1.2,
			u_Alpha: 0.54,
		},
	});
	const haze = gaussian({
		input: cross({ input: edges, strength: 17 }),
		strength: 25,
		steps: 1.5,
	});
	const highlight = graph.stage({
		source: fragment({ bytes: mix }),
		inputs: { u_BaseTex: tint, u_BlendTex: haze },
		uniforms: { u_BlendMode: 9, u_Alpha: 0.75 },
	});
	const half = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	const small = { u_ScreenParams: screenParams(half) };
	function signal({ input, first }: { input: number; first: boolean }) {
		const lowQuality = Number(first);
		const degraded = graph.stage({
			...half,
			source: fragment({ bytes: band }),
			inputs: { inputImageTexture: input },
			uniforms: { ...small, lowQuality },
		});
		const ringing = graph.stage({
			...half,
			source: fragment({ bytes: sharp }),
			inputs: { inputImageTexture: degraded },
			uniforms: {
				...small,
				lowQuality,
				sharpenSize: lowQuality,
				sharpenIntensity: first ? 0.04 : 0,
			},
		});
		const snow = graph.stage({
			...half,
			source: fragment({
				bytes: noise,
				replace: { hueNoise: "qClock.x", chromaNoise: "qClock.y" },
			}),
			inputs: { inputImageTexture: ringing },
			uniforms: {
				...small,
				randomSeed: 0,
				chromaloss: 0,
				destruction: 0,
				moireSize: lowQuality,
				moireNoise: first ? 0.07 : 0,
			},
			clock: (f) => (first ? [0, clock.first(f)] : [clock.second(f), 0.0116]),
		});
		const enlarged = graph.stage({
			source: fragment({ bytes: copy }),
			inputs: { inputImageTexture: snow },
			uniforms: {},
		});
		return graph.stage({
			source: fragment({ bytes: mix, replace: { u_Alpha: "qClock.x" } }),
			inputs: { u_BaseTex: input, u_BlendTex: enlarged },
			uniforms: { u_BlendMode: 0 },
			clock: (f) => [first ? 0.5 : clock.opacity(f)],
		});
	}
	const signalLayer = signal({
		input: signal({ input: highlight, first: true }),
		first: false,
	});
	const low = graph.stage({
		source: fragment({ bytes: soften }),
		inputs: { inputImageTexture: signalLayer },
		uniforms: screen,
	});
	const crisp = graph.stage({
		source: fragment({ bytes: detail }),
		inputs: {
			inputImageTexture1: signalLayer,
			inputImageTexture2: low,
			...mask,
		},
		uniforms: { strength: 6.006, inputScale: 1 },
	});
	const lens = graph.stage({
		source: fragment({ bytes: distort }),
		inputs: { inputImageTexture: crisp },
		uniforms: { offset_x: 0, offset_y: 0 },
	});
	const diffused = cross({ input: lens, strength: 5 });
	const grade = graph.stage({
		source: fragment({ bytes: purple }),
		inputs: { u_InputTex: diffused, u_FilterTex: -5 },
		uniforms: { u_Alpha: filter },
	});
	const film = graph.stage({
		source: fragment({ bytes: light }),
		inputs: { u_InputTex: grade, u_FilterStartTex: -6, u_FilterEndTex: -7 },
		uniforms: { u_Alpha: intensity },
	});
	const turbulent = graph.stage({
		source: roundLattice({
			source: fragment({
				bytes: grain,
				replace: {
					u_Rotate: "qClock.x",
					u_Evolution: "qClock.y",
					u_SubRotate: "qClock.y",
				},
			}),
		}),
		inputs: { inputImageTexture: film },
		uniforms: {
			...screen,
			u_Cycle: 0.92,
			u_Offset: [0, 0],
			u_Scale: [0.002, 0.002],
			u_Complexity: 6,
			u_SubImpact: 0.6,
			u_SubScale: 1,
			u_SubOffset: [0, 0],
			u_Brightness: 0,
			u_Contrast: 0.66,
			u_Alpha: 0.13,
		},
		clock: ({ seconds }) => [seconds * 60, seconds * 50],
	});
	const flare = graph.stage({
		...pairedShaders({
			vertex: addVertex,
			fragment: add,
			replace: { u_Alpha: "qClock.x" },
		}),
		inputs: { u_InputTex: turbulent, _MainTex: -8 },
		uniforms: screen,
		clock: (f) => [clock.additive(f) * texture],
	});
	const w = Math.min(360, width);
	const glow = splitChannelGlow({
		plan: { graph, width, height },
		layer: flare,
		materials: [threshold, redX, redY, blueX, blueY, combine],
		size: { width: w, height: Math.max(1, Math.floor((height * w) / width)) },
		spread: 0.2,
		mirror: true,
		threshold: 0.63,
		brightness: () => 2.3,
		color: [128 / 255, 146 / 255, 1],
	});
	graph.stage({
		...pairedShaders({ vertex: normalVertex, fragment: normal }),
		inputs: { u_InputTex: glow, _MainTex: -9 },
		uniforms: { ...screen, u_Alpha: texture },
	});
	return clock.indices;
}
