import {
	cameraClock,
	cameraTracks,
	type FlashControls,
} from "./camera-flash-motion.js";
import { cameraDistance, inverseCameraPlane } from "./camera-projection.js";
import { panElapsed, panMoving } from "./face-camera-time.js";
import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { fragment } from "./seek-graph.js";

export function panMotion(options: FlashControls) {
	const { vw, vh, curves } = cameraTracks(options);
	const [light = 1, , blur = 0.5, filter = 1] = options.values;
	const [position, scale, pitch, yaw, expose, xBlur, yBlur] = curves({
		name: "AE",
		tracks: [
			"ADBE Position_23",
			"ADBE Scale_27",
			"ADBE Rotate X_29",
			"ADBE Rotate Y_30",
			"ADBE Exposure2-0003",
			"ADBE Gaussian Blur 2-0001_12",
			"ADBE Gaussian Blur 2-0001_17",
		],
	});
	const z = cameraDistance({ width: 1080 });
	const ratio = vw / vh;
	const at = cameraClock({
		evaluate: ({ seconds }) => {
			const t = { seconds: panElapsed({ seconds, values: options.values }) };
			const [x, y, distance] = position(t);
			const [sx, sy] = scale(t).map((v) => v / 100);
			const ax = (pitch(t)[0] * Math.PI) / 180;
			const ay = (-yaw(t)[0] * Math.PI) / 180;
			const tilt = Math.sin(ay) * sx;
			const plane = inverseCameraPlane({
				a: Math.cos(ay) * sx,
				d: Math.sin(ax) * tilt * ratio,
				e: Math.cos(ax) * sy,
				g: (Math.cos(ax) * tilt * 1080) / z,
				h: (-Math.sin(ax) * sy * 1080) / (ratio * z),
				x: x / 1080 - 0.5,
				y: 0.5 - y / 1080,
				depth: 1 + distance / z,
			});
			const vertical = yBlur(t)[0];
			return {
				project: plane.slice(0, 8).map((v) => v / plane[8]),
				brightness: vertical * 0.35 * light,
				exposure: expose(t)[0] * light,
				horizontal: xBlur(t)[0] * blur,
				vertical: vertical * blur,
			};
		},
	});
	return { vw, vh, filter, at };
}

export function facePanGraph(
	options: FlashControls & {
		graph: LayerGraph;
		shaders: readonly Buffer[];
		coverage: number;
	}
) {
	const { graph, shaders, coverage, width, height } = options;
	if (shaders.length !== 12) throw new Error("Incomplete pan camera material.");
	const { vw, vh, filter, at } = panMotion(options);
	const [, , , , , , , kernel, mirror, light, lut, project] = shaders;
	const w = Math.min(360, width);
	const expanded = fragment({ bytes: mirror }).replace(
		"#define v_uv vUv",
		"#define v_uv ((vUv-.5)*1.5+.5)"
	);
	const moving = ({ seconds }: FrameTime) =>
		panMoving({ values: options.values, seconds });
	// The final key leaves a stationary 1.5x mirror and crop. Keep both byte resolves.
	const resting = graph.during({
		visible: (f) => !moving(f),
		render: () => {
			const border = graph.stage({
				source: expanded,
				inputs: { _MainTex: 0 },
				uniforms: {},
			});
			return graph.stage({
				source: fragment({ bytes: project }).replace(
					"#define uv vUv",
					"#define uv ((vUv-.5)/1.5+.5)"
				),
				inputs: { u_videoTex: border },
				uniforms: {},
			});
		},
	});
	const active = graph.during({
		visible: moving,
		render: () => {
			let layer = splitChannelGlow({
				plan: { graph, width, height },
				layer: 0,
				materials: shaders.slice(1, 7),
				brightness: (f) => at(f).brightness,
				size: {
					width: w,
					height: Math.max(1, Math.trunc((height * w) / width)),
				},
				threshold: 0.489,
				spread: 0,
				quality: 46.9,
				faceMask: coverage,
			});
			layer = graph.stage({
				source: expanded,
				inputs: { _MainTex: layer },
				uniforms: {},
			});
			for (const [axis, steps] of [4, 2].entries()) {
				const source = fragment({
					bytes: kernel,
					replace: { u_radius: "qClock.x" },
				});
				for (let level = 0; level < steps; level++) {
					layer = graph.stage({
						source,
						inputs: { u_tex: layer },
						uniforms: {
							u_step_x: axis === 0 ? 1 / (vw * 1.5) : 0,
							u_step_y: axis === 1 ? 1 / (vh * 1.5) : 0,
						},
						clock: (f) => [
							(axis === 0 ? at(f).horizontal : at(f).vertical) / 2 ** level,
						],
					});
				}
			}
			const source = fragment({ bytes: project }).replace(
				"#define uv vUv",
				`
vec2 project(){
 vec3 p=vec3(vUv-.5,1.);
 float depth=dot(qExtra.zw,p.xy)+1.;
 return vec2(dot(qClock.xyz,p),dot(vec3(qClock.w,qExtra.xy),p))/(1.5*depth)+.5;
}
#define uv project()
`
			);
			const projected = graph.stage({
				source,
				inputs: { u_videoTex: layer },
				uniforms: {},
				clock: (f) => at(f).project,
			});
			return graph.stage({
				source: fragment({
					bytes: light,
					replace: { u_Intensity: "qClock.x" },
				}),
				inputs: { _MainTex: projected },
				uniforms: { u_Offset: 0, u_GrayscaleCorrect: 1 },
				clock: (f) => [at(f).exposure],
			});
		},
	});
	const grade = fragment({ bytes: lut })
		.replace("void main", "uniform sampler2D qRest;\nvoid main")
		.replace(
			"texture2D(inputTexture, uv0)",
			"(qClock.x>0.?texture(inputTexture,uv0):texture(qRest,uv0))"
		);
	if (!grade.includes("texture(qRest"))
		throw new Error("Missing pan grade sampler.");
	graph.stage({
		source: grade,
		inputs: { inputTexture: active, qRest: resting, filterBgTexture: -4 },
		uniforms: { intensity: filter },
		clock: (f) => [Number(moving(f))],
	});
}
