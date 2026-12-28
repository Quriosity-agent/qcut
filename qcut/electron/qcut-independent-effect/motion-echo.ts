import { seekSeconds } from "./effect-clock.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { openFrameWorker } from "./lumi-session.js";
import { openMotionStream } from "./motion-stream.js";
import { fragment } from "./seek-graph.js";
import { MOTION_ECHO } from "./motion-echo-preset.js";

interface Options {
	width: number;
	height: number;
	file: string;
	signal: AbortSignal;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	pixels: readonly Buffer[];
}

export function motionEchoClock({ values }: Pick<Options, "values">) {
	const range = values[1] ?? MOTION_ECHO.secondaryDefault;
	const speed = values[2] ?? MOTION_ECHO.extraControls[0].defaultValue;
	const filter = values[3] ?? MOTION_ECHO.extraControls[1].defaultValue;
	const spacing = Math.max(1, Math.floor(speed * 15 * 0.7));
	let previous: number | undefined;
	let length: number | undefined;
	return ({ seconds, duration }: { seconds: number; duration: number }) => {
		const t = seekSeconds({ seconds });
		const reset =
			previous !== undefined && (t < previous || duration !== length);
		const cold = previous === undefined || reset;
		previous = t;
		length = duration;
		const refresh = cold || Math.floor(t / 0.033) % spacing === 0;
		const fade = Math.max(0, Math.min(1, 10 * (1 - t / duration)));
		return {
			reset,
			refresh,
			change: cold ? 0 : 2,
			blend: cold ? 0 : 0.95 * range,
			intensity: filter * fade,
		};
	};
}

export function motionEchoGraph({
	width,
	height,
	values,
	shaders,
}: {
	width: number;
	height: number;
	values: Options["values"];
	shaders: Options["shaders"];
}) {
	const graph = layerGraph({ width, height });
	const tick = motionEchoClock({ values });
	let state: ReturnType<typeof tick>;
	const blur = values[0] ?? MOTION_ECHO.defaultValue;
	const source = fragment({ bytes: shaders[0] }).replace(
		/flowValue\.y\s*=\s*-flowValue\.y;/,
		`flowValue.xy=vec2(dot(flowValue.rg,vec2(255.,255./256.)),dot(flowValue.ba,vec2(255.,255./256.)))-128.;
 if(all(lessThan(abs(flowValue.xy),vec2(1.e-5)))||u_Steps==0.){gl_FragColor=texture(u_InputTexture,uv0);return;}
 flowValue.y=-flowValue.y;`
	);
	const motion = graph.stage({
		source,
		inputs: { opticalFlow: -1, u_InputTexture: 0 },
		uniforms: {
			u_Steps: 2 * blur,
			u_Sample: 80,
			u_mirrorEdge: 0,
			show: 0,
			u_flowParams: [720, 1280],
		},
	});
	const result = graph.stage({
		source: fragment({
			bytes: shaders[1],
			replace: { blend_instensity: "qClock.x" },
		}),
		inputs: { inputTex: motion },
		history: { cacheTex: { cache: 0, age: 1 } },
		uniforms: {},
		clock: () => [state.blend],
	});
	const scale = 720 / Math.min(width, height);
	const accumulated = graph.stage({
		source: layerShader({
			body: "uniform sampler2D layer;void main(){pixel=texture(layer,vUv);}",
		}),
		inputs: { layer: result },
		uniforms: {},
		width: Math.floor(width * scale),
		height: Math.floor(height * scale),
	});
	// The accumulator updates even when the shutter holds its previous half-resolution frame.
	const held = graph.stage({
		source: layerShader({
			body: "uniform sampler2D layer,previous;void main(){pixel=qClock.x>.5?texture(layer,vUv):texture(previous,vUv);}",
		}),
		inputs: { layer: result },
		history: { previous: { cache: 1, age: 1 } },
		uniforms: {},
		width: Math.max(1, width >> 1),
		height: Math.max(1, height >> 1),
		clock: () => [Number(state.refresh)],
	});
	graph.stage({
		source: fragment({
			bytes: shaders[2],
			replace: { u_intensity: "qClock.x" },
		}),
		inputs: { inputTex: held, u_lut: -2 },
		uniforms: {},
		clock: () => [state.intensity],
	});
	return {
		graph,
		history: [accumulated, held].map((source) => ({
			source,
			depth: 1,
			stride: 1,
		})),
		advance({ seconds, duration }: { seconds: number; duration: number }) {
			state = tick({ seconds, duration });
			return state;
		},
	};
}

export async function openMotionEcho({
	width,
	height,
	values,
	shaders,
	file,
	signal,
	pixels,
}: Options) {
	const { graph, history, advance } = motionEchoGraph({
		width,
		height,
		values,
		shaders,
	});
	const motion = openMotionStream({ width, height, signal });
	try {
		const worker = openFrameWorker({
			file,
			width,
			height,
			signal,
			pixels,
			material: {
				passes: graph.passes,
				clockSlots: graph.clockSlots,
				extendedClock: true,
				history,
				textures: [
					motion.texture,
					...MOTION_ECHO.images.map(({ width, height }) => ({ width, height })),
				],
			},
			prepare: async ({ input, seconds, duration }) => {
				const { change, reset } = advance({ seconds, duration });
				const vectors = await motion.read({ input, reset });
				return [
					graph.timing({ time: seconds, seconds, duration }),
					Buffer.of(change, 1),
					vectors,
				];
			},
		});
		return {
			...worker,
			async close() {
				await Promise.all([worker.close(), motion.close()]);
			},
		};
	} catch (error) {
		await motion.close();
		throw error;
	}
}
