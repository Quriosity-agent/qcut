import type { FollowFace } from "./follow-crop.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

interface FocusPlane {
	width: number;
	height: number;
	bytes: Uint8Array;
	face?: FollowFace;
}

function focusRegion({ width, height, face }: Omit<FocusPlane, "bytes">) {
	if (face) {
		const x = Math.round(face.x * width);
		const y = Math.round((1 - face.y - face.height) * height);
		const left = Math.max(0, x);
		const top = Math.max(0, y);
		const w = Math.min(width, x + Math.round(face.width * width)) - left;
		const h = Math.min(height, y + Math.round(face.height * height)) - top;
		if (w > 3 && h > 3) return { left, top, w, h };
	}
	return {
		left: Math.round(width / 4),
		top: Math.round(height / 4),
		w: Math.round(width / 2),
		h: Math.round(height / 2),
	};
}

export function bokehFocus({ width, height, bytes, face }: FocusPlane) {
	if (width < 1 || height < 1 || bytes.length !== width * height * 4)
		throw new Error("Invalid bokeh depth texture.");
	const { left, top, w, h } = focusRegion({ width, height, face });
	const histogram = new Uint16Array(256);
	// The autofocus pass measures the nearest percentile after a 20x20 linear resize.
	for (let y = 0; y < 20; y++) {
		const v = top + Math.min(h - 1, Math.max(0, ((y + 0.5) * h) / 20 - 0.5));
		const first = Math.floor(v) * width;
		const second = Math.ceil(v) * width;
		const dy = v - Math.floor(v);
		for (let x = 0; x < 20; x++) {
			const u = left + Math.min(w - 1, Math.max(0, ((x + 0.5) * w) / 20 - 0.5));
			const a = Math.floor(u);
			const b = Math.ceil(u);
			const dx = u - a;
			const upper =
				bytes[4 * (first + a)] * (1 - dx) + bytes[4 * (first + b)] * dx;
			const lower =
				bytes[4 * (second + a)] * (1 - dx) + bytes[4 * (second + b)] * dx;
			histogram[Math.round(upper * (1 - dy) + lower * dy)]++;
		}
	}
	let pixels = 0;
	for (let i = 0; i < 256; i++) {
		pixels += histogram[i];
		if (pixels > 4) return i / 255;
	}
	throw new Error("Empty bokeh depth histogram.");
}

export function portraitBokehGraph({
	width,
	height,
	values,
	shaders,
}: {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
}) {
	if (shaders.length !== 3) throw new Error("Incomplete bokeh material.");
	const [circle, pass, resolve] = shaders;
	const [color = 0, brightness = 0.6, intensity = 0.6, range = 0] = values;
	const graph = layerGraph({ width, height });
	const small = {
		width: Math.max(1, Math.floor(0.33 * width)),
		height: Math.max(1, Math.floor(0.33 * height)),
	};
	const size = [small.width, small.height];
	const radii = {
		u_maxCoc: (35 * intensity * Math.min(width, height)) / 720,
		u_baseCoc: Math.sqrt((width * height) / (small.width * small.height)),
	};
	const luma = (0.5 + 0.5 * brightness) ** 6;
	let focus: number | undefined;
	const coc = graph.stage({
		...small,
		source: fragment({
			bytes: circle,
			replace: { u_focusDistance: "qClock.x" },
		}),
		inputs: { u_srcTexture: 0, u_depthTexture: -1 },
		uniforms: { u_cocParams: size, u_colorness: color },
		clock: () => [focus ?? 0],
	});
	const blur = graph.stage({
		...small,
		source: fragment({ bytes: pass }),
		inputs: { u_cocTexture: coc },
		uniforms: {
			...radii,
			u_srcParams: [width, height],
			u_highlight: [0.6, 80 * luma, 0.85, 1600 * luma],
			u_bokehStyle: 0,
		},
	});
	graph.stage({
		source: fragment({ bytes: resolve }),
		inputs: { u_srcTexture: 0, u_step1Texture: blur, u_cocTexture: coc },
		uniforms: { ...radii, u_step1Params: size },
	});
	return {
		graph,
		update(plane: FocusPlane) {
			// Range is dispatched after the camera's first autofocus sample.
			focus = focus === undefined ? bokehFocus(plane) : 0.05 + 0.95 * range;
		},
	};
}
