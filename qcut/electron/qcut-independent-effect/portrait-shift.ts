import { compositeLastLayer } from "./source-composite.js";
import { adjustCameraGlow } from "./camera-adjust-glow.js";
import {
	cameraClock,
	cameraTracks,
	type FlashControls,
} from "./camera-flash-motion.js";
import { seekSeconds } from "./effect-clock.js";
import { layerGraph } from "./layer-composition.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { fragment } from "./seek-graph.js";

export function shiftWindow({ seconds }: { seconds: number }) {
	for (let index = 0; index < 6; index++) {
		const start = 6 + index * 14;
		if (seconds >= start / 30 && seconds < (start + 7) / 30) return index;
	}
	return -1;
}

export function shiftMotion(options: FlashControls) {
	const { vw, vh, curves } = cameraTracks(options);
	const [speed = 0.333333333, luminance = 1, intensity = 1] = options.values;
	const [position, scale, rotation, bloom, threshold, light, ...shifts] =
		curves({
			name: "AE",
			tracks: [
				"ADBE Position_0",
				"ADBE Scale",
				"ADBE Rotate Z",
				"ADBE IE-6bef21f3d8718ceb19fdaaf-0001_2",
				"ADBE IE-4b0df5c7b7f7374f12ba496-0001_21",
				"ADBE IE-4b0df5c7b7f7374f12ba496-0003_23",
				"ADBE Position_1",
				...Array.from(
					{ length: 5 },
					(_, index) => "ADBE Anchor Point_" + (index + 2)
				),
			],
		});
	return cameraClock({
		evaluate: ({ seconds }) => {
			const time = {
				seconds:
					((seekSeconds({ seconds }) * (0.5 + speed * 1.5)) % (84 / 30)) +
					4 / 30,
			};
			const [x, y] = position(time);
			const cx = 0.5 + (x / 1080 - 0.5) * intensity;
			const cy = 0.5 - (y / 1920 - 0.5) * intensity;
			const angle = (rotation(time)[0] * intensity * Math.PI) / 180;
			const zoom = 1 + (scale(time)[0] * 0.01 - 1) * intensity;
			const a = Math.cos(angle) / zoom;
			const b = (Math.sin(angle) * vw) / vh / zoom;
			const c = (-Math.sin(angle) * vh) / vw / zoom;
			const window = shiftWindow(time);
			// The first duplicate is positioned by its center. The other five animate its anchor.
			const offset =
				window < 0
					? 0
					: (shifts[window](time)[0] / 1080 - 0.5) * (window === 0 ? -1 : 1);
			return {
				transform: [
					a,
					b,
					c,
					0.5 - a * cx - c * cy,
					0.5 - b * cx - a * cy,
					offset,
					Number(window >= 0),
				],
				bloom: bloom(time)[0] * luminance,
				threshold: threshold(time)[0] * 0.01,
				light: light(time)[0] * luminance,
			};
		},
	});
}

export function portraitShiftGraph(
	options: Omit<FlashControls, "animation"> & {
		script: Buffer;
		shaders: readonly Buffer[];
	}
) {
	const { width, height, script, shaders } = options;
	if (shaders.length !== 11)
		throw new Error("Invalid portrait shift materials.");
	const motion = shiftMotion({ ...options, animation: script });
	const graph = layerGraph({ width, height });
	const layer = graph.stage({
		inputs: { u_base: 0, u_mask: -1 },
		uniforms: {},
		// Evaluate both UVs at the quad corners. Rounding per fragment shifts the mirror seam.
		vertex: `#version 410 core
uniform vec4 qClock,qExtra;
out vec2 p0,p1,vUv;
void main(){
 vec2 pos=vec2(gl_VertexID&1,gl_VertexID>>1);
 vUv=pos;
 gl_Position=vec4(pos*2.-1.,0.,1.);
 p0=vec2(fma(pos.x,qClock.x,fma(pos.y,qClock.z,qClock.w)),fma(pos.x,qClock.y,fma(pos.y,qClock.x,qExtra.x)));
 p1=mat2(qClock.x,qClock.y,qClock.z,qClock.x)*pos+vec2(qClock.w+qExtra.y,qExtra.x);
}`,
		source: fragment({ bytes: shaders[0], replace: { u_opacity: "qExtra.z" } })
			.replace("#define v_uv0 vUv", "in vec2 p0,p1;\n#define v_uv0 p0")
			.replace("#define v_uv1 vUv", "#define v_uv1 p1"),
		clock: (f) => motion(f).transform,
	});
	const glow = splitChannelGlow({
		plan: { graph, width, height },
		materials: shaders.slice(1, 7),
		layer,
		size: {
			width: 360,
			height: Math.max(1, Math.floor((360 * height) / width)),
		},
		threshold: 0.8,
		spread: 0.1,
		brightness: (f) => motion(f).bloom,
	});
	adjustCameraGlow({
		graph,
		width,
		height,
		layer: glow,
		materials: shaders.slice(7),
		radius: 50.9,
		destination: layer,
		threshold: (f) => motion(f).threshold,
		brightness: (f) => motion(f).light,
		highlight: [1, 1, 1],
	});
	compositeLastLayer({ graph });
	return graph;
}
