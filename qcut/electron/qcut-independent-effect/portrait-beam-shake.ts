import { compositeLastLayer } from "./source-composite.js";
import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { lightingKeys } from "./lighting-glow.js";
import { lightingSobel } from "./lighting-sobel.js";
import { silhouetteBounds } from "./portrait-bounds.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { ease } from "./seek-keyframes.js";

interface Beam {
	width: number;
	height: number;
	script: Buffer;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	readFace?: () => FacePropSample | null;
	readMask: () => SkinMaskFrame;
}

export function beamProtection({
	width,
	height,
	sample,
}: Pick<Beam, "width" | "height"> & { sample?: FacePropSample | null }) {
	const points = sample?.landmarks ?? sample?.points;
	if (!points || points.length < 106)
		return [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0];
	const at = (i: number) => ({
		x: points[i].x / width,
		y: 1 - points[i].y / height,
	});
	function feature({
		center,
		left,
		right,
		multiplier,
	}: {
		center: number;
		left: number;
		right: number;
		multiplier: number;
	}) {
		const a = at(left),
			b = at(right),
			p = at(center);
		return [
			p.x,
			p.y,
			Math.max(1e-6, Math.hypot(a.x - b.x, a.y - b.y) * multiplier),
			1,
		];
	}
	return [
		...feature({ center: 46, left: 49, right: 44, multiplier: 3.2 }),
		...feature({ center: 104, left: 52, right: 55, multiplier: 1.243 }),
		...feature({ center: 105, left: 58, right: 61, multiplier: 1.243 }),
	];
}

export function beamShakeClock({
	width,
	height,
	script,
	values,
}: Pick<Beam, "width" | "height" | "script" | "values">) {
	const [, , shift = 0.16, light = 0.49, , speed = 0.3] = values;
	const keys = lightingKeys({ script });
	const blur = keys({ name: "ADBE_Gaussian_Blur_2_0001_0_0" });
	const glow = keys({ name: "ADBE_Glo2_0004_0_1" });
	const offset = keys({ name: "ADBE_Position_1_3", axis: 1 });
	const directions = [0, 0.232, 0.493, 0.739, 1].map(Math.fround);
	const centers = Array.from({ length: 4 }, (_, index) => {
		const name = "CC_Radial_Fast_Blur_0001_" + index + "_" + 3 * index;
		return { x: keys({ name }), y: keys({ name, axis: 1 }) };
	});
	return ({ seconds }: { seconds: number }) => {
		const span = 3 - 2 * speed;
		const phase = ((Math.round(seconds * 1e6) / 1e6) % span) / span;
		const time = { time: phase * 68 };
		const index = directions.findIndex((edge) => phase < edge) - 1;
		const center = centers[index];
		const decay = ease({
			progress:
				(phase - directions[index]) /
				(directions[index + 1] - directions[index]),
			segment: { x1: 0, y1: 0.05, x2: 0, y2: 1 },
		});
		const radius = blur(time);
		const ratio = Math.fround(1 - (0.25 * radius) / 55);
		return {
			position: [center.x(time) / 720, center.y(time) / 1280],
			weight: light * 1.7 * (1 - 0.8 * decay),
			offset: shift * (offset(time) / 1280 - 0.5),
			brightness: glow(time) * shift,
			width: Math.max(1, Math.floor(width * ratio)),
			height: Math.max(1, Math.floor(height * ratio)),
			samples: Math.floor(radius * 0.5 * shift),
		};
	};
}

function shakeGlow({
	width,
	height,
	graph,
	shaders,
	layer,
	frame,
}: Pick<Beam, "width" | "height" | "shaders"> & {
	graph: LayerGraph;
	layer: number;
	frame: () => ReturnType<ReturnType<typeof beamShakeClock>>;
}) {
	const [gaussian, high, horizontal, vertical, composite] = shaders.slice(9);
	const blur = fragment({ bytes: gaussian })
		.replace("uniform int GLOWSAMPLE;", "#define GLOWSAMPLE int(qClock.z)\n")
		.replace("#define uv0 vUv", "#define uv0 (gl_FragCoord.xy/qClock.xy)")
		.replace(
			"float theta =",
			"if(any(greaterThan(gl_FragCoord.xy,qClock.xy))) discard;float theta ="
		);
	// Preserve the animated downsampled viewport inside fixed-size worker targets.
	const sample = `
 vec4 readPlane(sampler2D plane,vec2 uv){
 vec2 pixel=clamp(uv*qClock.xy,vec2(.5),qClock.xy-.5);
 return texture(plane,pixel/vec2(textureSize(plane,0)));
 }
 #define texture2D readPlane
 `;
	const crop = (source: string) =>
		source.replace("#define texture2D texture", sample);
	const clock = () => [
		frame().width,
		frame().height,
		frame().samples,
		frame().brightness,
	];
	let soft = layer;
	for (const angle of [0, 90]) {
		soft = graph.stage({
			source: angle ? crop(blur) : blur,
			inputs: { u_InputTex: soft },
			uniforms: { u_Angle: angle, u_Strength: 0 },
			clock,
		});
	}
	let output = graph.stage({
		source: crop(fragment({ bytes: high })),
		inputs: { u_albedo: soft },
		uniforms: { threshold: 0.844, flagGlowColor: 0 },
		clock,
	});
	const factor = 1 - 0.009 * 39.286;
	const grid = {
		width: Math.max(1, Math.floor(width * factor)),
		height: Math.max(1, Math.floor(height * factor)),
	};
	for (const bytes of [horizontal, vertical]) {
		output = graph.stage({
			...grid,
			source: fragment({ bytes }),
			inputs: { inputTexture: output },
			uniforms: {
				sigma: 4,
				horzR: 39.286 * factor,
				vertR: 39.286 * factor,
				u_ScreenParams: screenParams(grid),
			},
		});
	}
	return graph.stage({
		source: fragment({ bytes: composite, replace: { intensity: "qClock.w" } })
			.replace("texture2D(u_albedo, uv0)", "readPlane(u_albedo,uv0)")
			.replace(
				"#define texture2D texture",
				sample.replace(
					"#define texture2D readPlane",
					"#define texture2D texture"
				)
			),
		inputs: { u_albedo: soft, inputTexture: output },
		uniforms: { ColorA: [1, 1, 1], ColorB: [0, 0, 0], flagGlowColor: 0 },
		clock,
	});
}

export function portraitBeamShake({
	width,
	height,
	script,
	shaders,
	values,
	readFace,
	readMask,
}: Beam) {
	if (shaders.length !== 14) throw new Error("Incomplete beam shake material.");
	const [intensity = 0.42, color = 0, , , blur = 1, , range = 0.75] = values;
	const graph = layerGraph({ width, height });
	const at = beamShakeClock({ width, height, script, values });
	let state = at({ seconds: 0 });
	const base = lightingSobel({
		width,
		height,
		graph,
		materials: shaders,
		clock: () => [intensity * 0.3],
		firstAngle: 4.419,
	});
	const mask = graph.stage({
		source: fragment({
			bytes: shaders[7],
			replace: {
				u_NosePos: "landmarks[0].xy",
				u_NoseDistance: "landmarks[0].z",
				u_protectFace: "landmarks[0].w",
				u_eyepos1: "landmarks[1].xy",
				u_eyeDistance1: "landmarks[1].z",
				u_eyepos2: "landmarks[2].xy",
				u_eyeDistance2: "landmarks[2].z",
				u_useMatting: "qClock.x",
			},
		}).replace("void main()", "uniform vec4 landmarks[3];\nvoid main()"),
		inputs: { inputTex: -1, guidedFilterTex: base },
		uniforms: {
			u_lightSmooth: [(1 - range) * 0.8, 1],
			u_noseStartsmooth: 0.277,
			u_eyeStartsmooth: 0,
			u_intensity: 1,
		},
		samples: [
			{
				name: "landmarks",
				width: 4,
				count: 3,
				sample: () => beamProtection({ width, height, sample: readFace?.() }),
			},
		],
		clock: (f) => {
			state = at(f);
			const bounds = silhouetteBounds(readMask());
			return [
				Number(
					!!bounds && Math.abs(bounds.height) > 0.001 && bounds.width > 0.001
				),
			];
		},
	});
	const layer = graph.stage({
		source: fragment({
			bytes: shaders[8],
			replace: {
				u_pos: "qClock.xy",
				weight: "qClock.z",
				u_offset: "vec2(0.,qClock.w)",
			},
		}),
		inputs: { u_colorTexture: -2, u_InputTexture: base, u_AlbedoTexture: mask },
		uniforms: { decay: 0.953, density: blur * 0.8 + 0.4, u_color: color },
		clock: () => [...state.position, state.weight, state.offset],
	});
	shakeGlow({ width, height, graph, shaders, layer, frame: () => state });
	compositeLastLayer({ graph });
	return graph;
}
