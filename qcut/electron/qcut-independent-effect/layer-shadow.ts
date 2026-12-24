import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

interface ShadowSettings {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	mask: number;
	materials: readonly Buffer[];
	angle: number;
	distance: number;
	opacity: number;
	radius: number;
	color?: number[];
	onlyShadow?: boolean;
}

export function shadowPass({
	graph,
	width,
	height,
	layer,
	mask,
	materials,
	angle,
	distance,
	opacity,
	radius,
	color = [0, 0, 0, 1],
	onlyShadow = false,
}: ShadowSettings) {
	const [pack, blur, shadow] = materials;
	const edge = Math.min(width, height);
	const screen = [width, height, 1 / width, 1 / height];
	const design = [(1080 * width) / edge, (1080 * height) / edge];
	const scale = design[0] / (design[0] + 2 * radius);
	const rad = scale * radius;
	let packed = graph.stage({
		source: fragment({ bytes: pack }),
		inputs: { u_inputTexture: layer },
		uniforms: { u_scale: scale },
	});
	for (const dir of radius === 0
		? []
		: [
				[1, 0],
				[0, 1],
			]) {
		packed = graph.stage({
			source: fragment({ bytes: blur }).replace(
				"#define v_p vUv",
				"#define v_p (vUv*u_ScreenParams.xy*(1080./min(u_ScreenParams.x,u_ScreenParams.y)))"
			),
			inputs: { u_inputTexture: packed },
			uniforms: {
				u_ScreenParams: screen,
				u_dir: dir,
				u_radius: rad,
				u_sigma: rad / 2.5,
				u_step: 1,
			},
		});
	}
	return graph.stage({
		source: fragment({ bytes: shadow }),
		inputs: {
			u_inputTexture: layer,
			u_shadowTexture: packed,
			u_shadowMaskTexture: mask,
		},
		uniforms: {
			u_inputOpacity: onlyShadow ? 0 : 1,
			u_angle: angle,
			u_distance: (distance * edge) / 1080,
			u_screenSize: design,
			u_scale: scale,
			u_color: color,
			u_opacity: opacity,
		},
	});
}
