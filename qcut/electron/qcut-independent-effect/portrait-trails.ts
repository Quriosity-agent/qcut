import { layerGraph } from "./layer-composition.js";
import { screenParams, type PortraitPassOptions } from "./portrait-pass.js";
import { portraitCutout } from "./portrait-cutout.js";
import { fragment } from "./seek-graph.js";

export function trailSettings({ values }: Pick<PortraitPassOptions, "values">) {
	if (
		values.some(
			(n) => n !== undefined && (!Number.isFinite(n) || n < 0 || n > 1)
		)
	)
		throw new RangeError("Invalid portrait trail controls.");
	const [strength = 0.5, x = 0.2, y = 0.2, rotation = 1 / 360, count = 1 / 19] =
		values;
	return {
		u_type: 0,
		u_reverseLayer: 0,
		u_distribution: 0,
		u_initialScale: 1,
		u_distance: 0.2,
		u_center: [0.5 + 1.25 * x, 0.5 - 1.25 * y],
		u_angle: -180 * rotation,
		u_rotation: 360 * rotation,
		u_scale: 2 * strength,
		u_startAlpha: 2 * strength,
		u_endAlpha: 0,
		u_count: Math.min(19, Math.round(10 + 19 * count)),
	};
}
export function trailGraph({
	width,
	height,
	shaders,
	values,
}: PortraitPassOptions) {
	const graph = layerGraph({ width, height });
	const subject = portraitCutout({ graph, width, height, bytes: shaders[0] });
	const echoes = graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: { u_inputTexture: subject },
		uniforms: {
			...trailSettings({ values }),
			u_ScreenParams: screenParams({ width, height }),
		},
	});
	const layer = graph.blend({ background: 0, foreground: echoes });
	graph.blend({ background: layer, foreground: subject });
	return graph;
}
