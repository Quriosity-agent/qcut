import { layerGraph, type FrameTime } from "./layer-composition.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { pairedShaders } from "./layer-vertex.js";
import type { ShadowOptions } from "./portrait-shadow-motion.js";
import { vortexControls, vortexMotion } from "./portrait-vortex-motion.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

function twistGrid() {
	const size = 50;
	const points = new Float32Array(size * size * 4);
	const indices = new Uint16Array((size - 1) ** 2 * 6);
	let cursor = 0;
	for (let i = 0; i < size; i++) {
		const y = i / (size - 1);
		for (let j = 0; j < size; j++) {
			const k = i * size + j;
			const x = j / (size - 1);
			points.set([2 * x - 1, 2 * y - 1, x, y], k * 4);
			if (i < size - 1 && j < size - 1) {
				indices.set(
					[k, k + 1, k + size, k + 1, k + size + 1, k + size],
					cursor
				);
				cursor += 6;
			}
		}
	}
	return {
		points: Buffer.from(points.buffer),
		indices: Buffer.from(indices.buffer),
	};
}

export function vortexGraph({
	width,
	height,
	shaders,
	values,
	script,
	readMask,
}: ShadowOptions & { shaders: readonly Buffer[] }) {
	const graph = layerGraph({ width, height });
	const [mask, rotate, warp, vertex, radial, exposure, soften, lens] = shaders;
	const [mix, spiralA, spiralB, spiralC, motion, camera] = shaders.slice(14);
	const controls = vortexControls({ values });
	const state = vortexMotion({ script, readMask, controls });
	const u_ScreenParams = screenParams({ width, height });
	const gamma = { u_Offset: 0, u_GrayscaleCorrect: 1, use_linear_light: 1 };
	function expose({ layer, subject }: { layer: number; subject: boolean }) {
		return graph.stage({
			source: fragment({
				bytes: exposure,
				replace: { u_Intensity: "qClock.x" },
			}),
			uniforms: gamma,
			inputs: { u_InputTex: layer },
			clock: (f) => [subject ? state(f).backLight : state(f).wholeLight],
		});
	}
	function gaussian({
		layer,
		samples,
		step = 1,
	}: {
		layer: number;
		samples: (f: FrameTime) => number;
		step?: number;
	}) {
		const source = fragment({
			bytes: soften,
			replace: { u_glowSamples: "qClock.x" },
		});
		let input = layer;
		for (const u_Angle of [0, 90]) {
			input = graph.stage({
				source,
				inputs: { u_InputTex: input },
				uniforms: { u_ScreenParams, u_Angle, u_Steps: step },
				clock: (f) => [samples(f)],
			});
		}
		return input;
	}
	const cutout = graph.stage({
		source: fragment({ bytes: mask }),
		inputs: { u_albedo: 0, u_matting: -1 },
		uniforms: { u_inv: 0 },
	});
	const copies = graph.stage({
		source: fragment({
			bytes: rotate,
			replace: { u_nowRotation: "qClock.x", u_mattingCenter: "qClock.yz" },
		}),
		inputs: { u_inputImageTexture: cutout },
		uniforms: { u_ScreenParams, u_mattingNum: controls.copies },
		clock: (f) => state(f).copies,
	});
	const twist = graph.stage({
		...pairedShaders({
			fragment: warp,
			vertex,
			mesh: true,
			replace: { u_Twist: "qClock.x" },
		}),
		geometry: twistGrid(),
		inputs: { u_inputImageTexture: copies },
		uniforms: { u_ScreenParams },
		clock: (f) => [state(f).twist],
	});
	const rays = graph.stage({
		source: fragment({ bytes: radial, replace: { u_Amount: "qClock.x" } }),
		inputs: { u_InputTex: twist },
		uniforms: { u_ScreenParams, u_Quality: 33.254, u_Center: [0.5, 0.5] },
		clock: (f) => [state(f).radial],
	});
	const soft = gaussian({
		layer: expose({ layer: rays, subject: true }),
		samples: (f) => state(f).softness,
	});
	const distortion = graph.stage({
		source: fragment({ bytes: lens, replace: { u_fov: "qClock.x" } }),
		inputs: { u_albedo: soft },
		uniforms: { u_ScreenParams, u_strength: 0.7, intensity: 1 },
		clock: (f) => [state(f).fov],
	});
	const glow = splitChannelGlow({
		plan: { graph, width, height },
		layer: distortion,
		materials: shaders.slice(8, 14),
		size: {
			width: 360,
			height: Math.max(1, Math.floor((360 * height) / width)),
		},
		threshold: 0.22,
		mirror: true,
		spread: 0.1,
		brightness: () => 3.7 * controls.light,
		color: [1, 1, 0.99999],
	});
	let layer = graph.stage({
		source: fragment({
			bytes: mix,
			replace: { u_alpha: "qClock.x", u_Intensity: "qClock.y" },
		}),
		inputs: { u_albedo: glow, u_baseTex: 0, u_mattingTex: -1 },
		uniforms: gamma,
		clock: (f) => state(f).mix,
	});
	for (const [index, bytes] of [spiralA, spiralB, spiralC].entries()) {
		layer = graph.stage({
			source: fragment({
				bytes,
				replace: { adjustBlur: "qClock.x", adjustAngle: "qClock.y" },
			}),
			inputs: { inputImageTexture: layer },
			uniforms: {
				u_ScreenParams,
				centerX: 0.5,
				centerY: 0.5,
				blurSize: [1, 0.5, 0.1][index],
				rotAngle: [0.6, 0.4, 0.05][index],
			},
			clock: (f) => state(f).spiral,
		});
	}
	layer = expose({ layer, subject: false });
	const direction = fragment({
		bytes: motion,
		replace: { u_Angle: "qClock.y", u_Steps: "qClock.z" },
	}).replace(
		/uniform\s+int\s+u_GlowSamples\s*;/,
		"\n#define u_GlowSamples int(qClock.x)\n"
	);
	for (const extended of [false, true]) {
		layer = graph.stage({
			source: direction,
			inputs: { u_InputTex: layer },
			uniforms: { u_ScreenParams },
			clock: (f) => {
				const { distance, direction } = state(f);
				if (!extended) return [Math.min(16, distance), direction, 1];
				return distance > 16 ? [Math.floor(distance / 16), 0, 8] : [0, 0, 0];
			},
		});
	}
	const short = gaussian({
		layer,
		samples: (f) => Math.min(16, Math.floor(state(f).blur)),
	});
	const long = gaussian({
		layer: short,
		step: 8,
		samples: (f) => (state(f).blur > 16 ? Math.floor(state(f).blur / 16) : 0),
	});
	graph.stage({
		source: fragment({
			bytes: camera,
			replace: { u_offset: "qClock.xy", u_scale: "qClock.z" },
		}),
		inputs: { u_albedo: long },
		uniforms: {},
		clock: (f) => state(f).camera,
	});
	return graph;
}
