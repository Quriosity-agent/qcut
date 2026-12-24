import { layerAnimation } from "./layer-animation.js";
import type { FrameTime } from "./layer-composition.js";
import { layerLayout } from "./layer-layout.js";
import type { AlbumPlan } from "./layer-album.js";
import { softGlow } from "./layer-soft-glow.js";
import { fragment } from "./seek-graph.js";

function irisSource({
	bytes,
	replace,
}: {
	bytes: Buffer;
	replace: Record<string, string>;
}) {
	const text = bytes
		.toString()
		.replace(/uniform (?:mediump )?int (u_samples\w*);/g, "uniform float $1;");
	return fragment({
		bytes: Buffer.from(text),
		replace: { ...replace, u_screenSize: "qExtra.xy" },
	});
}
export function discSampling({
	width,
	height,
	amount,
	quality = 0.15645161290323,
}: {
	width: number;
	height: number;
	amount: number;
	quality?: number;
}) {
	if (
		!Number.isFinite(amount) ||
		amount < 0 ||
		amount > 80 ||
		!(quality >= 0 && quality <= 1)
	)
		throw new RangeError("Invalid aperture settings.");
	const intensity = amount / 80,
		density = Math.min(width, height) / 720;
	const size = amount * density;
	const scale = Math.min(1, (6 + 10 * quality) / Math.max(1, size));
	const radius = size * scale;
	const samples = (Math.PI * radius) / (2.5 - 1.5 * intensity);
	// Sampling uses the continuous canvas. The render attachments round up independently.
	const x = width * scale,
		y = height * scale;
	return {
		linear: Math.ceil(15.4 * density * scale * intensity ** 0.35),
		core: Math.ceil(0.8 * radius * samples),
		edge: Math.ceil(2 * samples),
		intensity,
		radius,
		extent: [x, y, Math.ceil(x), Math.ceil(y)],
	};
}
export function lightDiscs(plan: AlbumPlan) {
	const { graph, width, height, values, stages } = plan;
	const [, soft = 0.5, strength = 0.5] = values;
	const glow = softGlow({
		...plan,
		layer: 0,
		threshold: 0.5,
		exposure: soft,
		amount: 50,
		quality: 0.15645161290323,
		materials: stages,
	});
	const track = layerAnimation(plan);
	const scale = track({ name: "LumiBokehBlur_27-effect1#scale#number" });
	const sample = (f: FrameTime) =>
		discSampling({ width, height, amount: scale(f) });
	const prefilter = (frame: FrameTime) => {
		const { linear, intensity, extent } = sample(frame);
		return [linear, intensity, 0, 0, ...extent];
	};
	const x = graph.stage({
		clockSize: true,
		source: irisSource({
			bytes: stages[4],
			replace: { u_samples: "int(qClock.x)" },
		}),
		inputs: { u_inputTex: glow },
		uniforms: {},
		clock: prefilter,
	});
	const y = graph.stage({
		clockSize: true,
		source: irisSource({
			bytes: stages[5],
			replace: { u_samples: "int(qClock.x)", u_intensity: "qClock.y" },
		}),
		inputs: { u_inputTex: x, u_noiseTex: -1, u_filterTex: -2 },
		uniforms: { u_darkIns: 2 },
		clock: prefilter,
	});
	const bokeh = graph.stage({
		clockSize: true,
		source: irisSource({
			bytes: stages[6],
			replace: {
				u_samplesCore: "int(qClock.x)",
				u_samplesEdge: "int(qClock.y)",
				u_radius: "qClock.z",
			},
		}),
		inputs: { u_inputTex: y },
		uniforms: { u_regionIns: 0.5, u_scale: [1, 1], u_lightIns: 4 },
		clock: (f) => {
			const { core, edge, radius, extent } = sample(f);
			return [core, edge, radius, 0, ...extent];
		},
	});
	const restored = graph.stage({
		source: fragment({ bytes: stages[7] }),
		inputs: { u_inputTex: bokeh },
		uniforms: {},
	});
	const light = layerLayout(plan).place({
		id: 60,
		layer: -3,
		opacity: strength * 2,
	});
	return graph.blend({ background: restored, foreground: light });
}
