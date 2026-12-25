import { layerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import {
	camcorderLowPass,
	camcorderLabels,
	camcorderNoise,
} from "./seek-camcorder.js";
import { compositeLastLayer } from "./source-composite.js";

// The scene selects the closest authored layout in width / height units.
// Each entry contains the time and date quads as [x, y, scaleX, scaleY].
const positions = [
	[0.47368, [-1.5, -4.75, 1, 1.4], [-1.1, -5.2, 1, 1.4]],
	[0.5625, [-1.9, -4.457, 1, 1.4], [-1.5, -5, 1, 1.4]],
	[0.75, [-2.7, -4.3, 1.2, 1.7], [-2.2, -5, 1.2, 1.7]],
	[1, [-3.7, -3.95, 1.5, 2.1], [-3.1, -4.8, 1.5, 2.1]],
	[1.3333, [-5.771, -4.1, 1.7, 2.3], [-5.05, -4.9, 1.7, 2.4]],
	[1.77777, [-7.5, -3.6, 2.2, 3], [-6.4, -4.75, 2.4, 3]],
	[2.11111, [-9.25, -3.6, 2.4, 3.3], [-8.35, -4.7, 2.4, 3.3]],
	[2.35, [-10.375, -3.6, 2.4, 3.6], [-9.4, -4.8, 2.4, 3.8]],
] as const;
export function ccdPlacement({
	ratio,
	horizontal = 0.1,
	vertical = 0.1,
}: {
	ratio: number;
	horizontal?: number;
	vertical?: number;
}) {
	const [, time, date] = positions.reduce((best, p) =>
		Math.abs(p[0] - ratio) < Math.abs(best[0] - ratio) ? p : best
	);
	// Perspective camera at z=10 with a 60-degree vertical field of view.
	const f = Math.sqrt(3) / 10;
	return [time, date].map(([x, y, w, h], i) => [
		((x + (horizontal - 0.1) * 12) * f) / ratio,
		(y + (vertical - 0.1) * 12) * f,
		(w * f * (i ? 1.2 : 0.8)) / ratio,
		h * f * 0.1,
	]);
}
const months = [
	"JAN",
	"FEB",
	"MAR",
	"APR",
	"MAY",
	"JUN",
	"JUL",
	"AUG",
	"SEP",
	"OCT",
	"NOV",
	"DEC",
];
export function ccdStamp({ now }: { now: Date }) {
	// Time uses local hours modulo twelve, including 00 at noon and midnight.
	const h = now.getHours();
	const month = months[now.getMonth()];
	return [
		h % 12,
		now.getMinutes(),
		h >= 12 ? 25 : 10,
		22,
		now.getDate(),
		now.getFullYear(),
		...Array.from(month, (c) => c.charCodeAt(0) - 55),
	];
}
function stampSource({ bytes, date }: { bytes: Buffer; date: boolean }) {
	const replace: Record<string, string> = date
		? {
				u_year: "qClock.y",
				u_date: "qClock.x",
				u_monthabbr: "vec3(qClock.zw,qExtra.x)",
			}
		: { u_hour12: "qClock.x", u_minute: "qClock.y", u_meridiem: "qClock.zw" };
	return fragment({ bytes, replace })
		.replace("#define uv0 vUv", "uniform vec4 bounds;")
		.replace(
			/void main\(void\)\s*\{/,
			`void main(){
 vec2 p=(2.*vUv-1.-bounds.xy)/bounds.zw;
 if(any(greaterThan(abs(p),vec2(1.)))){
 pixel=texture(inputImageTexture,vUv);return;
 }
 vec2 uv0=p*.5+.5;`
		)
		.replaceAll("meri[int(floor(M))]", "meri[clamp(int(M),0,1)]")
		.replaceAll("month[int(floor(M))]", "month[clamp(int(M),0,2)]");
}

type Settings = Pick<LayerSession, "width" | "height" | "data" | "values">;
export function ccdGraph(settings: Settings) {
	const { width, height, values } = settings;
	const [strength, filter, sticker = 1, horizontal, vertical] = values;
	const stages = materialStages(settings);
	if (stages.length !== 11) throw new Error("Invalid CCD material.");
	const graph = layerGraph({ width, height });
	const plan = { graph, width, height, materials: stages };
	// Until a control event arrives, the material keeps distinct values on each axis.
	let layer = camcorderLowPass({
		...plan,
		layer: 0,
		blur: strength === undefined ? 3.9 : strength * 0.2,
		verticalBlur: strength === undefined ? 3.3 : strength * 0.2,
		step: strength === undefined ? 2 : strength * 2.1,
		sharpness: strength === undefined ? 4 : strength * 2.4,
	});
	// Surface blur measures its taps against a fixed portrait canvas.
	layer = graph.stage({
		source: fragment({ bytes: stages[4] }),
		inputs: { inputImageTexture: layer },
		uniforms: {
			inputWidth: 720,
			inputHeight: 1280,
			radius: strength === undefined ? 3 : strength * 7.999 + 0.001,
			blurStep: 1,
			T: strength === undefined ? 24 : strength * 24.999 + 0.001,
		},
	});
	layer = camcorderNoise({
		...plan,
		layer,
		bytes: stages[5],
		grain: strength === undefined ? 2.9 : strength * 1.2,
		scale: 3.6,
		texture: -1,
	});
	layer = graph.stage({
		source: fragment({ bytes: stages[6] }),
		inputs: { inputImageTexture: layer, inputImageTexture2: -2 },
		uniforms: { uniAlpha: filter === undefined ? 1 : filter * 1.5 },
	});
	layer = camcorderLabels({
		...plan,
		layer,
		materials: stages.slice(7),
		first: -3,
		opacity: sticker,
	});
	const bounds = ccdPlacement({ ratio: width / height, horizontal, vertical });
	// Keep both quads on one wall-clock reading per frame, even across midnight.
	let stamp: number[] = [];
	for (const [i, rect] of bounds.entries()) {
		layer = graph.stage({
			source: stampSource({ bytes: stages[9 + i], date: i === 1 }),
			inputs: { inputImageTexture: layer, blendTexture: -7 },
			uniforms: { unialpha: sticker, bounds: rect },
			clock: () => {
				if (i === 0) stamp = ccdStamp({ now: new Date() });
				return i === 0 ? stamp.slice(0, 4) : stamp.slice(4);
			},
		});
	}
	compositeLastLayer({ graph });
	return graph;
}
export function openCCD(session: LayerSession) {
	return openLayerSession({
		...session,
		graph: ccdGraph(session),
		premultiply: { name: "*", rounding: "byte" },
	});
}
