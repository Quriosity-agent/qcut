import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { withFeedback, type FeedbackBuffer } from "./portrait-feedback.js";
import type { PORTRAIT_PHANTOMS } from "./portrait-phantom-presets.js";

export function phantomBuffer({ speed }: { speed: number }) {
	if (!Number.isFinite(speed) || speed < 0 || speed > 1)
		throw new RangeError("Invalid phantom speed.");
	const stride = Math.floor(5 - 4 * speed);
	const start = Math.max(1, stride - 1);
	function read({ time }: { time: number }) {
		if (time < start) return [0];
		if (time < start + stride) return [1];
		return [time % stride === stride - 1 ? 2 : 3];
	}
	return { stride, read };
}

export function phantomGraph({
	profile,
	values,
	width,
	height,
	shaders,
}: {
	profile: (typeof PORTRAIT_PHANTOMS)[number];
	values: readonly (number | undefined)[];
	width: number;
	height: number;
	shaders: readonly Buffer[];
}) {
	const graph = layerGraph({ width, height });
	const { stride, read } = phantomBuffer({
		speed: values[0] ?? profile.defaultValue,
	});
	const opacity = values[1] ?? profile.secondaryDefault;
	const history: FeedbackBuffer[] = [];
	const sample = "texture2D(u_prev_output, v_uv)";
	const mix = fragment({ bytes: shaders[1] });
	if (!mix.includes(sample))
		throw new Error("Missing phantom feedback sampler.");
	const source = mix
		.replace(
			"uniform sampler2D u_prev_output;",
			"uniform sampler2D u_prev_output,older;"
		)
		.replace(
			sample,
			`(
   qClock.x<.5?currColor:qClock.x<1.5?vec4(0.):
   qClock.x<2.5?${sample}:texture(older,vUv))`
		);
	let base = 0;
	for (const [cache, ratio] of profile.ratios.entries()) {
		const matte = graph.stage({
			source: fragment({ bytes: shaders[0] }),
			inputs: { u_base: base, u_mask: -1 },
			uniforms: {},
		});
		const blended = graph.stage({
			source,
			inputs: { u_curr_output: matte },
			uniforms: { u_ratio: ratio },
			history: { u_prev_output: { cache, age: 1 }, older: { cache, age: 2 } },
			clock: read,
		});
		const captured = graph.stage({
			source: fragment({ bytes: shaders[2] }),
			inputs: { u_output: blended },
			uniforms: {},
			width: Math.max(1, Math.floor(width / 2)),
			height: Math.max(1, Math.floor(height / 2)),
		});
		history.push({ source: captured, depth: 2, stride });
		base = graph.stage({
			source: fragment({ bytes: shaders[3] }),
			inputs: { u_base: base, u_src1: blended },
			uniforms: { u_opacity: opacity },
		});
	}
	return withFeedback({ graph, history });
}
