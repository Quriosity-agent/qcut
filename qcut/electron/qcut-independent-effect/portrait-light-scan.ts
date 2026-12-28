import { seekSeconds } from "./effect-clock.js";
import { blurSize } from "./layer-blur.js";
import { layerGraph } from "./layer-composition.js";
import { withFeedback } from "./portrait-feedback.js";
import { esFragment } from "./seek-graph.js";

interface LightScan {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
}

function source({ bytes, clock }: { bytes: Buffer; clock?: boolean }) {
	return esFragment({
		bytes,
		replace: clock ? { iTime: "qClock.x" } : undefined,
	})
		.replace(/\bin\s+vec2\s+uv\s*;/, "\n#define uv vUv\n")
		.replace(/\bout\s+vec4\s+fragColor\s*;/, "\n#define fragColor pixel\n");
}

export function lightScanGraph({ width, height, values, shaders }: LightScan) {
	if (shaders.length !== 5) throw new Error("Incomplete depth scan material.");
	const [luminance = 0.7, blur = 0.3, speed = 0.333, color = 0.34] = values;
	const graph = layerGraph({ width, height });
	const resolution = [width, height];
	const scan = graph.stage({
		source: source({ bytes: shaders[0], clock: true }),
		inputs: {
			inputTexture: 0,
			depthTexture: -1,
			colorbar1: -2,
			colorbar2: -3,
			colorbar3: -4,
		},
		uniforms: {
			iResolution: resolution,
			edge_num: 0.6,
			edge_xy_rate: 0,
			dir: 0,
			speed: (0.5 + 1.5 * speed) * 3.333,
			width: 0.275,
			color,
		},
		clock: ({ seconds }) => [seekSeconds({ seconds })],
	});
	const target = blurSize({ width, height, scale: 0.5 });
	let glow = scan;
	for (const [round, strength] of [1, blur * 7, blur * 7].entries()) {
		const shader = source({ bytes: shaders[round === 0 ? 1 : 2] });
		for (const horizontal of [true, false]) {
			glow = graph.stage({
				...target,
				source: shader,
				inputs: { inputTexture: glow },
				uniforms: {
					texWOffset: horizontal ? strength / target.width : 0,
					texHOffset: horizontal ? 0 : strength / target.height,
				},
			});
		}
	}
	// Only the accumulated lines recur. Feeding back the composite also ghosts the subject.
	const trail = graph.stage({
		// A new history texture in the GL host contains the input. This material starts with black.
		source: source({ bytes: shaders[3] }).replace(
			/texture\s*\(\s*lastTexture\s*,\s*uv\s*\)/,
			"(qClock.x * texture(lastTexture, uv))"
		),
		clock: ({ time }) => [Number(time > 0)],
		inputs: { curTexture: scan, curblurTexture: glow },
		history: { lastTexture: { cache: 0, age: 1 } },
		uniforms: {
			scan_glow_shiness: luminance * 2.6,
			scan_shiness: 5,
			history_rate: 0.8,
		},
	});
	graph.stage({
		source: source({ bytes: shaders[4] }),
		inputs: { inputTexture: 0, curTexture: trail },
		uniforms: {},
	});
	return withFeedback({
		graph,
		history: [{ source: trail, depth: 1, stride: 1 }],
	});
}
