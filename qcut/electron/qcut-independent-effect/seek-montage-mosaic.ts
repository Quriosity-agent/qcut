import { fragment, type Stage } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import type { MontageMaterial as Material } from "./seek-montage.js";
import { pairedShaders } from "./layer-vertex.js";
import { ease } from "./seek-keyframes.js";
export function mosaicZoom({
	values,
	width,
	height,
	shaders: [pixelate, vertex, smallBlur, blurV, blend, blur, cross, gray, glow],
}: Material) {
	const [size = 0.5, defocus = 1, light = 1, intensity = 1] = values;
	const passes: Stage[] = [];
	const half = {
		width: Math.max(1, width >> 1),
		height: Math.max(1, height >> 1),
	};
	const block = (layer: number) => {
		const u_screen_size = [width, height];
		passes.push({
			...pairedShaders({
				vertex,
				fragment: pixelate,
				replace: { u_mosaic_size: "vec2(qClock.x)" },
			}),
			inputs: { u_base: layer },
			uniforms: { u_screen_size },
		});
		const adapted = Buffer.from(
			blurV
				.toString()
				.replaceAll("a_xy", "a_position")
				.replaceAll("a_uv", "a_texcoord0")
		);
		for (const horizontal of [true, false]) {
			passes.push({
				...pairedShaders({
					vertex: adapted,
					fragment: smallBlur,
					replace: { u_intensity: "qClock.x*.02" },
				}),
				inputs: { u_tex: passes.length },
				uniforms: {
					u_step_x: horizontal ? 1 / width : 0,
					u_step_y: horizontal ? 0 : 1 / height,
				},
			});
		}
		return passes.push({
			source: fragment({ bytes: blend, replace: { u_opacity0: "qClock.y" } }),
			inputs: { u_base: layer, u_src0: passes.length },
			uniforms: {},
		});
	};
	const shine = (layer: number) => {
		const u_ScreenParams = [width, height];
		for (const angle of [0, 90])
			passes.push({
				source: fragment({ bytes: blur }).replace(
					"angle, blurSize, screenSize",
					"angle, qClock.z, screenSize"
				),
				inputs: { inputTex: angle ? passes.length : layer },
				uniforms: { u_ScreenParams, angle },
			});
		const crossed = passes.push({
			source: fragment({
				bytes: cross,
				replace: { radius: "vec2(10.*qClock.w)" },
			}),
			inputs: { mainTex: passes.length },
			uniforms: {
				u_ScreenParams: [width, height, 1 / width, 1 / height],
				repeat_edge_pixels: 1,
				transfer_mode: 0,
			},
		});
		passes.push({
			source: fragment({ bytes: gray }),
			inputs: { mainTex: crossed },
			uniforms: { threshould: 0.439 },
		});
		for (const angle of [0, 90, 0, 90])
			passes.push({
				...half,
				source: fragment({ bytes: blur }),
				inputs: { inputTex: passes.length },
				uniforms: {
					u_ScreenParams: [half.width, half.height],
					angle,
					blurSize: 2,
				},
			});
		return passes.push({
			source: fragment({
				bytes: glow,
				replace: { glow_intensity: "qExtra.x" },
			}),
			inputs: { inputTex: crossed, obTex: crossed, blurTex: passes.length },
			uniforms: {},
		});
	};
	const layer = block(shine(0));
	passes.push(sourceOverStage({ layer }));
	const clock = ({
		seconds,
		duration,
	}: {
		seconds: number;
		duration: number;
	}) => {
		const t = Math.round(seconds * 1e6) / 1e6;
		const length = Math.max(3, duration);
		const fade = Math.min(1, Math.max(0, (length - t) / 0.3));
		const span = length - 0.3;
		const base = (Math.min(width, height) / 50) * (1 + 3 * size);
		const raw = base + (1 - base) * Math.min(1, t / span);
		const grid = raw < 2 ? 1 : Math.max(3, raw);
		const remain =
			1 -
			ease({
				segment: { x1: 0, y1: 0, x2: 0.58, y2: 1 },
				progress: Math.min(1, (t * 1.5) / length),
			});
		return [
			grid,
			fade * intensity,
			defocus * 2 * remain,
			remain,
			0.4 * light * remain,
		];
	};
	return { passes, clock, clockVectors: 2 as const };
}
