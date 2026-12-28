import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

export function bloomSizes({
	width,
	height,
	diffusion,
}: {
	width: number;
	height: number;
	diffusion: number;
}) {
	if (
		![width, height].every((v) => Number.isSafeInteger(v) && v > 0) ||
		!Number.isFinite(diffusion)
	)
		throw new RangeError("Invalid bloom dimensions.");
	let w = Math.max(1, Math.floor(width / 2)),
		h = Math.max(1, Math.floor(height / 2));
	const level = Math.log2(Math.max(w, h)) + Math.min(diffusion, 10) - 10;
	const scale = 0.5 + level - Math.floor(level);
	const count = Math.max(1, Math.min(16, Math.floor(level)));
	const sizes = [];
	for (let i = 0; i < count; i++) {
		sizes.push({ width: w, height: h });
		w = Math.max(1, Math.floor(w / 2));
		h = Math.max(1, Math.floor(h / 2));
	}
	return { scale, sizes };
}

export function festiveBloom({
	graph,
	base,
	width,
	height,
	shader,
}: {
	graph: LayerGraph;
	base: number;
	width: number;
	height: number;
	shader: Buffer;
}) {
	const script = shader.toString("utf8");
	function source({ stage }: { stage: string }) {
		const body = script
			.split("k" + stage + "FastModeFS = [[")[1]
			?.split("]]")[0];
		if (!body?.includes("void main"))
			throw new RangeError("Invalid bloom shader.");
		return fragment({ bytes: Buffer.from(body) });
	}
	const { sizes, scale } = bloomSizes({
		width,
		height,
		diffusion: 5.400000095367432,
	});
	const layers: number[] = [];
	for (const [i, size] of sizes.entries()) {
		const prev = sizes[i - 1] ?? { width, height };
		layers.push(
			graph.stage({
				...size,
				source: source({ stage: i === 0 ? "ExtractBright" : "DownSample" }),
				inputs: { _MainTex: layers[i - 1] ?? base },
				uniforms: {
					u_texture_size: [prev.width, prev.height],
					...(i === 0
						? {
								u_threshold: [0.787412, 0.787402, 0.00002, 25000],
								u_clamp: [3.6269e11, 0, 0, 0],
							}
						: {}),
				},
			})
		);
	}
	let active = layers[layers.length - 1];
	for (let i = sizes.length - 1; i >= 0; i--) {
		const size = sizes[i];
		active = graph.stage({
			...(sizes[i - 1] ?? { width, height }),
			source: source({ stage: i === 0 ? "UpSampleFinal" : "UpSample" }),
			inputs: {
				_MainTex: active,
				...(i === 0 ? { _PreviewTex: base } : { _BloomTex: layers[i - 1] }),
			},
			uniforms: {
				u_texture_size: [size.width, size.height],
				u_sample_scale: scale,
				...(i === 0
					? {
							u_bloom_color: [1, 0.955974, 0.439657, 1],
							u_intensity: 2.4 ** 1.69 - 1,
						}
					: {}),
			},
		});
	}
	return active;
}
