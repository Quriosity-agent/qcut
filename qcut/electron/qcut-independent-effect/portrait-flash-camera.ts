import { portraitShiftGraph } from "./portrait-shift.js";
import { cameraBlur } from "./camera-blur.js";
import {
	cameraClock,
	cameraTracks,
	type FlashControls,
} from "./camera-flash-motion.js";
import { layerGraph } from "./layer-composition.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import type { PORTRAIT_FLASH_CAMERA } from "./portrait-flash-camera-presets.js";
import { gaussianEdgeSource, screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { seekSeconds } from "./effect-clock.js";

export function bloomMotion(options: FlashControls) {
	const [light = 1, animate = 1, speed = 0.333333333, intensity = 1, blur = 1] =
		options.values;
	const rate = speed < 1 / 3 ? 0.3 + 1.2 * speed : 0.7 + (speed - 1 / 3) * 1.95;
	const { vw, vh, curves, sample } = cameraTracks(options);
	const position = sample({ name: "AE_Transform0" })({
		key: "position",
		dimensions: 2,
	});
	const camera = sample({ name: "AE_Transform1" });
	const pan = camera({ key: "position", dimensions: 2 });
	const zoom = camera({ key: "scale", dimensions: 2 });
	const [
		a,
		b,
		c,
		d,
		e,
		mix,
		brightness,
		threshold,
		width,
		exposure,
		soften,
		angle,
		radius,
		black,
	] = curves({
		name: "AE_Effect",
		tracks: [
			...["0", "1", "2", "3", "4", "X"].map(
				(suffix) => "ADBE Opacity_" + suffix
			),
			"ADBE IE-6bef21f3d8718ceb19fdaaf-0001_2",
			"ADBE IE-6bef21f3d8718ceb19fdaaf-0003_4",
			"ADBE IE-6bef21f3d8718ceb19fdaaf-0005_6",
			"ADBE IE-5a1ff1b7caffac514aaba44-0001_2",
			"ADBE IE-f27e10b94d011bf31c57ec1-0002_3",
			"ADBE Motion Blur-0001_7",
			"ADBE Motion Blur-0002_8",
			"ADBE Opacity_12",
		],
	});
	return cameraClock({
		evaluate: ({ seconds }) => {
			const full = { seconds: seekSeconds({ seconds }) * rate };
			const loop = { seconds: full.seconds % 3 };
			// The sampled camera comes to rest while the flash tracks continue looping.
			const [x, y] = position(full),
				[u, v] = pan(full);
			const scale = 100 / zoom(full)[0];
			const degree = ((90 - angle(loop)[0]) * Math.PI) / 180;
			const step = (radius(loop)[0] * blur) / 4;
			return {
				transform: [
					scale,
					scale,
					0.5 - 0.5 * scale - ((x - 540 + u - 50) * intensity * scale) / vw,
					0.5 - 0.5 * scale + ((y - 960 + v - 50) * intensity * scale) / vh,
				],
				plates: [
					a(loop)[0],
					b(loop)[0] * animate,
					c(loop)[0] * animate,
					d(loop)[0] * animate,
					e(loop)[0],
				].map((alpha) => alpha * 0.01),
				blend: mix(loop)[0] * 0.01,
				brightness: brightness(loop)[0] * light,
				threshold: threshold(loop)[0],
				spread: width(loop)[0] * 0.01,
				exposure: exposure(loop)[0] * light,
				samples: Math.floor(Math.max(0, soften(loop)[0])),
				offset: [
					(Math.cos(degree) * step) / vw,
					(Math.sin(degree) * step) / vh,
				],
				dim: black(loop)[0] * 0.01,
			};
		},
	});
}

interface PortraitFlash extends Omit<FlashControls, "animation"> {
	script: Buffer;
	shaders: readonly Buffer[];
	profile: (typeof PORTRAIT_FLASH_CAMERA)[number];
}

export function portraitFlashCamera(options: PortraitFlash) {
	if (options.profile.layout === "shift") return portraitShiftGraph(options);
	const { width, height, shaders, script } = options;
	if (shaders.length !== 13)
		throw new Error("Invalid portrait bloom material.");
	const [plates, , , , , , , mix, expose, gauss, blur, mirror, dim] = shaders;
	const motion = bloomMotion({ ...options, animation: script });
	const graph = layerGraph({ width, height });
	const adjustment = graph.stage({
		source: fragment({
			bytes: plates,
			replace: {
				u_opacity0: "qClock.x",
				u_opacity1: "qClock.y",
				u_opacity2: "qClock.z",
				u_opacity3: "qClock.w",
				u_opacity4: "qExtra.x",
			},
		}).replace(
			"#define v_uv2 vUv",
			"#define v_uv2 vec2(vUv.x,1.-vUv.y*qExtra.y)"
		),
		inputs: { u_base: 0, u_mask: -1, u_src2: -2 },
		uniforms: { u_src1: [1, 1, 1, 1], u_src3: [1, 0.95, 0.87, 1] },
		clock: (f) => [...motion(f).plates, (height * 9) / (width * 16)],
	});
	const glow = splitChannelGlow({
		plan: { graph, width, height },
		layer: adjustment,
		materials: shaders.slice(1, 7),
		size: {
			width: 360,
			height: Math.max(1, Math.floor((360 * height) / width)),
		},
		brightness: (f) => motion(f).brightness,
		spread: (f) => motion(f).spread,
		threshold: (f) => motion(f).threshold,
	});
	const merged = graph.stage({
		inputs: { u_base: adjustment, u_src1: glow },
		uniforms: {},
		source: fragment({ bytes: mix, replace: { u_opacity1: "qClock.x" } }),
		clock: (f) => [motion(f).blend],
	});
	const warp = ({ input, bytes }: { input: number; bytes: Buffer }) =>
		graph.stage({
			inputs: { u_base: input },
			uniforms: {},
			source: fragment({ bytes, replace: { u_exposure: "qExtra.x" } }).replace(
				"#define v_uv vUv",
				"#define v_uv (vUv*qClock.xy+qClock.zw)"
			),
			clock: (f) => [...motion(f).transform, motion(f).exposure],
		});
	let layer = warp({ input: merged, bytes: expose });
	const soft = gaussianEdgeSource({ bytes: gauss }).replace(
		"uniform int GLOWSAMPLE;",
		"\n#define GLOWSAMPLE int(qClock.x)\n"
	);
	for (const degrees of [0, 90]) {
		layer = graph.stage({
			inputs: { u_InputTex: layer },
			uniforms: {
				u_ScreenParams: screenParams({ width, height }),
				u_Angle: degrees,
				u_Steps: 1,
			},
			source: soft,
			clock: (f) => [motion(f).samples],
		});
	}
	const swept = cameraBlur({
		graph,
		width,
		height,
		bytes: blur,
		input: layer,
		steps: [1, 0.5, 0.25, 0.125],
		offset: (f) => motion(f).offset,
	});
	const coverage = warp({ input: 0, bytes: mirror });
	graph.stage({
		inputs: { u_base: swept, u_mask: coverage },
		uniforms: {},
		source: fragment({ bytes: dim, replace: { u_opacity: "qClock.x" } }),
		clock: (f) => [motion(f).dim],
	});
	return graph;
}
