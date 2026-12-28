import type { BODY_NEON } from "./body-neon-presets.js";
import { neonGraph } from "./body-neon.js";
import type { BodyPose } from "./effect-pose.js";
import { layerGraph } from "./layer-composition.js";
import { withFeedback } from "./portrait-feedback.js";
import { fragment } from "./seek-graph.js";
import { trailMeshes } from "./body-trail-mesh.js";
import type { BODY_TRAILS } from "./body-trail-presets.js";

export function bodyTrailGraph({
	width,
	height,
	profile,
	readPose,
	values = [],
	shaders,
}: {
	width: number;
	height: number;
	profile: (typeof BODY_TRAILS)[number] | (typeof BODY_NEON)[number];
	values?: readonly (number | undefined)[];
	readPose?: () => BodyPose | null;
	shaders: readonly Buffer[];
}) {
	const graph = layerGraph({ width, height });
	const notes = profile.sheet === "notes",
		stars = profile.sheet === "stars";
	const w = notes ? Math.max(1, Math.floor(width / 4)) : 180;
	const h = notes ? Math.max(1, Math.floor(height / 4)) : 320;
	function blur({
		input,
		radius,
		output,
	}: {
		input: number;
		radius: number;
		output?: { width: number; height: number };
	}) {
		const source = fragment({
			bytes: shaders[profile.sheet === "neon" ? 2 : 3],
		});
		let layer = input;
		for (const direction of [
			[1, 0],
			[0, 1],
		]) {
			layer = graph.stage({
				...(direction[1] && output ? output : { width: w, height: h }),
				source,
				inputs: { u_InputTex: layer },
				uniforms: {
					u_ScreenParams: [w, h],
					u_Direction: direction,
					u_BlurSize: radius,
					u_DelayFactor: 0.9,
				},
			});
		}
		return layer;
	}
	if (profile.sheet === "neon") {
		const source = neonGraph({
			graph,
			width,
			height,
			values,
			readPose,
			shaders,
			blur,
		});
		return withFeedback({ graph, history: [{ source, depth: 1, stride: 1 }] });
	}
	const { strip, sprites, active, keep } = trailMeshes({
		graph,
		aspect: width / height,
		readPose,
		shaders,
		profile,
	});
	const feedback = graph.stage({
		source: fragment({
			bytes: shaders[2],
			replace: { u_MixValue: "vec4(qClock.y)" },
		}).replace(
			/texture2D\(u_albedo,\s*uv0\)/,
			"(qClock.x>0.?texture(u_albedo,uv0):vec4(0.))"
		),
		inputs: { u_Input: strip },
		history: { u_albedo: { cache: 0, age: 1 } },
		uniforms: { u_LastAlpha: 1 },
		clock: () => [Number(keep()), active() ? 0.3 : 0],
	});

	const lights = () => {
		const base = sprites({ base: feedback });
		const inner = blur({ input: base, radius: 1 });
		const outer = blur({ input: inner, radius: stars ? 1.5 : 2 });
		return graph.stage({
			sourceAlpha: true,
			source: fragment({ bytes: shaders[4] })
				.replace(/\btexture\b/g, "blurSampler")
				.replace("#define texture2D blurSampler", "#define texture2D texture")
				.replace(/texture2D\(u_CameraTexture,\s*uv0\)/, "vec4(0.)"),
			inputs: { u_albedo: base, u_Blur: inner, u_Blur1: outer },
			uniforms: {
				u_RainbowPow: profile.gamma,
				u_BlurPow: 1,
				u_BlurPow1: profile.outerPower,
				...(notes
					? {
							u_Insentity1: profile.gain,
							u_Insentity: profile.bloom,
							u_Insentity2: profile.bloom,
							u_Color: [...profile.inner],
						}
					: {
							u_OriginInsentity: profile.gain,
							u_InnerInsentity: profile.bloom,
							u_OuterInsentity: profile.bloom,
							u_InnerBloomColor: [...profile.inner],
							u_OuterBloomColor: [...profile.outer],
						}),
			},
		});
	};
	const glow =
		profile.timed || profile.sheet === "fire"
			? graph.during({
					render: lights,
					visible: () =>
						profile.sheet === "fire" ? Boolean(readPose?.()) : active(),
				})
			: lights();
	const source = fragment({
		bytes: shaders[5],
		replace: { u_TrailState: "qClock.x", uniAlpha: "qClock.x" },
	});
	if (profile.timed) {
		graph.stage({
			source: source.replace(
				/texture2D\((?:_MainTex|u_MattingLine\w+),\s*uv\)/g,
				"vec4(0.)"
			),
			inputs: { inputImageTexture: 0, u_TrailTex: glow },
			uniforms: { scale: 1, brightness: 1, u_Intensity: 1 },
			clock: () => [Number(active())],
		});
	} else if (notes) {
		graph.stage({
			source,
			inputs: { u_InputTex: 0, u_TrailTex: glow },
			uniforms: { u_TrailAlpha: 1 },
		});
	} else if (stars) {
		graph.stage({
			source,
			inputs: { mainTexture: 0, inputTex1: glow },
			uniforms: {},
		});
	} else if (profile.sheet === "fire") {
		graph.stage({
			source,
			inputs: { mainTexture: 0, inputTex: glow },
			uniforms: {},
			clock: () => [Number(Boolean(readPose?.()))],
		});
	} else {
		graph.stage({
			source,
			inputs: { inputImageTexture: 0, u_TrailTex: glow },
			uniforms: {},
		});
	}
	return withFeedback({
		graph,
		history: [{ source: feedback, depth: 1, stride: 1 }],
	});
}
