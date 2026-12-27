import { bloom } from "./layer-bloom.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { shadowMotion, type ShadowOptions } from "./portrait-shadow-motion.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function shadowGraph(
	options: ShadowOptions & { shaders: readonly Buffer[] }
) {
	const { width, height, shaders } = options;
	if (shaders.length !== 10)
		throw new Error("Invalid portrait shadow material.");
	const [cut, mirror, zoom, , , , , blur, merge, brightness] = shaders;
	const motion = shadowMotion(options);
	const graph = layerGraph(options);
	const mask = graph.stage({
		source: fragment({ bytes: cut }),
		inputs: { u_base: 0, u_mask: -1 },
		uniforms: {},
	});
	const place = ({ input }: { input: number }) =>
		graph.stage({
			source: fragment({ bytes: mirror }).replace(
				"#define v_uv vUv",
				"#define v_uv (vUv*qClock.xy+qClock.zw)"
			),
			inputs: { u_sprite: input },
			uniforms: {},
			clock: motion.transform,
		});
	const backdrop = place({ input: 0 });
	const subject = place({ input: mask });
	const background = graph.stage({
		source: fragment({
			bytes: zoom,
			replace: { u_Center: "qClock.xy", u_Amount: "qClock.z" },
		}),
		inputs: { u_InputTex: backdrop },
		uniforms: { u_Quality: 100, u_ScreenParams: screenParams(options) },
		clock: motion.radial,
	});
	const glow = ({
		input,
		threshold,
		radius,
		horizontal,
		intensity,
	}: {
		input: number;
		threshold: number;
		radius: number;
		horizontal: number;
		intensity: (f: FrameTime) => number;
	}) =>
		bloom({
			graph,
			session: options,
			stages: shaders.slice(3, 7),
			input,
			threshold: () => threshold,
			radius,
			intensity,
			quality: { width: 360, horizontal, maximumRadius: 46 },
		});
	const foreground = glow({
		input: subject,
		threshold: 0.18,
		radius: 12.4,
		horizontal: 0.77,
		intensity: motion.near,
	});
	const [a, b, c, d, e] = motion.copies.map((track) =>
		graph.stage({
			width: Math.max(1, Math.floor(width / 2)),
			height: Math.max(1, Math.floor(height / 2)),
			source: fragment({ bytes: blur }),
			inputs: { u_sprite: mask },
			uniforms: { u_screen_size: motion.screen, u_sprite_size: motion.screen },
			samples: [track],
		})
	);
	const blended = graph.stage({
		source: fragment({
			bytes: merge,
			replace: {
				u_opacity2: "qClock.x",
				u_opacity3: "qClock.y",
				u_opacity4: "qClock.z",
				u_opacity5: "qClock.w",
				u_opacity6: "qExtra.x",
				u_opacity7: "qExtra.y",
			},
		}),
		inputs: {
			u_tex1: background,
			u_tex2: a,
			u_tex3: b,
			u_tex4: c,
			u_tex5: d,
			u_tex6: foreground,
			u_tex7: e,
		},
		uniforms: {},
		clock: motion.alpha,
	});
	// The brightness component stays at its static setting between the two bloom passes.
	const exposed = graph.stage({
		source: fragment({ bytes: brightness }),
		inputs: { inputImageTexture: blended },
		uniforms: { light: 0, lightIns: 5, darkIns: 2.5, darkAdjust: 2 },
	});
	glow({
		input: exposed,
		threshold: 0.21,
		radius: 8.2,
		horizontal: 0.82,
		intensity: motion.overall,
	});
	return graph;
}
