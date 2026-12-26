import { fragment } from "./seek-graph.js";
import type { LayerGraph } from "./layer-composition.js";

export function contourPasses({
	graph,
	shaders,
	width,
	height,
	radius = 2,
	downscale = 1,
}: {
	graph: LayerGraph;
	shaders: readonly Buffer[];
	width: number;
	height: number;
	radius?: number;
	downscale?: number;
}) {
	const matte = graph.stage({
		source: fragment({ bytes: shaders[0] }),
		inputs: { inputTexture: -1 },
		uniforms: {},
	});
	function blur({
		input,
		radius,
		shrink = 1,
		nearest = false,
		intermediate,
	}: {
		input: number;
		radius: number;
		shrink?: number;
		nearest?: boolean;
		intermediate?: { width: number; height: number };
	}) {
		const size = {
			width: Math.max(1, Math.floor(width / shrink)),
			height: Math.max(1, Math.floor(height / shrink)),
		};
		const first = intermediate ?? size;
		const vertical = graph.stage({
			source: fragment({ bytes: shaders[1], nearest }),
			inputs: { inputImageTexture: input },
			...first,
			uniforms: {
				blurSize: radius,
				u_ScreenParams: [first.width, first.height],
			},
		});
		return graph.stage({
			source: fragment({ bytes: shaders[2] }),
			inputs: { inputImageTexture: vertical },
			...size,
			uniforms: { blurSize: radius, u_ScreenParams: [size.width, size.height] },
		});
	}
	const soft = blur({ input: matte, radius, shrink: downscale });
	const outline = graph.stage({
		source: fragment({ bytes: shaders[3] }),
		inputs: { u_oriTex: matte, u_bluredTex: soft },
		uniforms: {},
	});
	return { outline, blur };
}

export function shiftedColor({
	hue,
	rgb,
}: {
	hue: number;
	rgb: readonly [number, number, number];
}) {
	const angle = 2 * Math.PI * hue;
	const c = Math.cos(angle),
		s = 0.57735 * Math.sin(angle);
	const offset = (1 - c) / 3;
	return [
		...rgb.map(
			(v, i) =>
				((offset + c) * v +
					(offset - s) * rgb[(i + 1) % 3] +
					(offset + s) * rgb[(i + 2) % 3]) /
				255
		),
		1,
	];
}

export function sweepAngle({
	duration,
	start = 0,
}: {
	duration: number;
	start?: number;
}) {
	let angle = start;
	let active = false;
	return {
		update({ time }: { time: number }) {
			if (time <= 0 || time >= duration) return;
			const phase = (time * 4) / duration;
			if (phase < 1) angle = 180 + 90 * phase;
			if (phase >= 3) angle = 270 - 90 * (phase - 3);
			active = phase >= 1 && phase < 2 ? !active : true;
		},
		get: () => [angle, Number(active)],
	};
}

export function angularContour({
	graph,
	shaders,
	width,
	height,
	hue,
	texture,
	clock,
}: {
	graph: LayerGraph;
	shaders: readonly Buffer[];
	width: number;
	height: number;
	hue: number;
	texture?: number;
	clock: () => number[];
}) {
	const { outline, blur } = contourPasses({ graph, shaders, width, height });
	const edge = graph.stage({
		source: fragment({ bytes: shaders[4] }),
		inputs: { u_edgeTex: outline, u_colorTex: 0 },
		uniforms: { colorOrRamp: 1, lineColor: [1, 0.99999, 0.99999, 1] },
	});
	const glow = blur({
		input: edge,
		radius: 2.3,
		intermediate: { width: 720, height: 1280 },
	});
	const beam = graph.stage({
		source: fragment({
			bytes: shaders[5],
			replace: {
				radian: "qClock.x",
				lineAlpha: "qClock.y",
				bloomAnimAlpha: "qClock.z",
			},
		}),
		inputs: {
			u_OriTex: edge,
			u_BlurTex: glow,
			mattingTex: -1,
			...(texture ? { _MainTex: texture } : {}),
		},
		uniforms: {
			circleCenter: [0, 0],
			bloomIntensity: 1.54,
			guangdaiColor: shiftedColor({ rgb: [228, 255, 230], hue }),
			bloomColor: shiftedColor({ rgb: [168, 230, 200], hue: hue }),
		},
		clock: clock,
	});
	return { beam, blur };
}
