import { focusStamp } from "./focus-dv-labels.js";
import { layerGraph } from "./layer-composition.js";
import type { LayerSession } from "./layer-session.js";
import { pairedShaders } from "./layer-vertex.js";
import { camcorderLowPass } from "./seek-camcorder.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

export function focusDvGraph({
	width,
	height,
	values,
	shaders,
}: Pick<LayerSession, "width" | "height" | "values"> & { shaders: Buffer[] }) {
	if (shaders.length !== 16) throw new Error("Incomplete focus DV material.");
	const [filter = 0, , blur = 0, sharpen = 0, opacity = 1, chromatic = 0.5] =
		values;
	const [grade, gaussian] = shaders;
	const [shift, echo, extend, extendVertex, crop, cropVertex] =
		shaders.slice(10);
	const graph = layerGraph({ width, height });
	const unit = Math.min(width, height) / 720;
	const grid = { width: width / unit, height: height / unit };
	const padding = 1.25;
	const target = {
		width: Math.trunc(width * padding),
		height: Math.trunc(height * padding),
	};
	const color = graph.stage({
		source: fragment({ bytes: grade }),
		inputs: { u_src: 0, u_lut: -1 },
		uniforms: { u_intensity: filter },
	});
	let image = graph.stage({
		...target,
		...pairedShaders({ fragment: extend, vertex: extendVertex }),
		inputs: { _MainTex: color },
		uniforms: { u_ratio: padding },
	});
	for (const scale of [1, 0.5, 0.25, 0.125]) {
		for (const vertical of [false, true]) {
			const radius = vertical ? "qClock.z" : "qClock.y";
			image = graph.stage({
				...target,
				source: fragment({ bytes: gaussian, replace: { u_radius: radius } }),
				inputs: { u_tex: image },
				uniforms: {
					u_step_x: vertical ? 0 : scale / grid.width,
					u_step_y: vertical ? scale / grid.height : 0,
				},
			});
		}
	}
	const framed = graph.stage({
		...pairedShaders({ fragment: crop, vertex: cropVertex }),
		inputs: { _MainTex: image },
		uniforms: { u_ratio: padding },
	});
	const layer = focusStamp({ graph, layer: framed, width, height, opacity });
	const first = camcorderLowPass({
		graph,
		...grid,
		layer,
		materials: shaders.slice(2, 6),
		blur: blur * 1.2,
		step: sharpen * 3,
		sharpness: blur * 9,
	});
	// A second, fixed camera uses integer tap dimensions, independent of the controls.
	const low = camcorderLowPass({
		graph,
		width: Math.trunc(grid.width),
		height: Math.trunc(grid.height),
		layer: first,
		materials: shaders.slice(6, 10),
		blur: 0.072,
		step: 0,
		sharpness: 0.54,
	});
	const source = graph.stage({
		source: fragment({ bytes: shift }),
		inputs: { inputImageTexture: low },
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			gx: 4 * chromatic,
		},
	});
	graph.stage({
		source: fragment({ bytes: echo, replace: { firstIn: "qClock.x" } }),
		inputs: { nowImageTexture: source },
		history: { lastImageTexture: { cache: 0, age: 1 } },
		uniforms: { u_Mix: 0.5 },
	});
	compositeLastLayer({ graph });
	return { graph, source };
}
