import { readCurveSet } from "./animation-curves.js";
import { layerGraph } from "./layer-composition.js";
import { createContourReader, type MatteContour } from "./matte-contours.js";
import { fragment } from "./seek-graph.js";
import type { CloneOptions, CloneUpdate } from "./portrait-clone.js";

function remap({
	seconds,
	duration,
	speed,
}: {
	seconds: number;
	duration: number;
	speed: number;
}) {
	const fade = 2 - (4 / 3) * Math.fround(speed);
	const start = Math.min(fade, duration * 0.6),
		end = (start * 2) / 3;
	if (seconds < start) return Math.max(0, seconds / start);
	if (duration - seconds < end)
		return 3 - ((2 / 3) * Math.max(0, duration - seconds)) / end;
	return 1 + ((4 / 3) * (seconds - start)) / (duration - start - end);
}
export function lowerAnchor({
	subject,
	width,
	height,
	previous,
}: {
	subject?: MatteContour;
	width: number;
	height: number;
	previous?: number[];
}) {
	if (!subject) return [0.5, Math.fround(33 / 1350)];
	const p = subject.points;
	let bottom = Infinity,
		top = -Infinity;
	// The lower fifth is tested after normalization. Rounding at an exact row boundary changes the pivot.
	for (let i = 3; i < p.length; i += 8) {
		const y = 1 - p[i] / height;
		bottom = Math.min(bottom, y);
		top = Math.max(top, y);
	}
	if (!Number.isFinite(bottom)) return [0.5, Math.fround(33 / 1350)];
	const limit = bottom + (top - bottom) * 0.2;
	let left = Infinity,
		right = -Infinity;
	for (let i = 2; i < p.length; i += 8) {
		if (1 - p[i + 1] / height > limit) continue;
		const x = p[i] / width;
		left = Math.min(left, x);
		right = Math.max(right, x);
	}
	return [(left + right) / 2, bottom].map((v, j) =>
		Math.fround(previous ? previous[j] + (v - previous[j]) * 0.3 : v)
	);
}
function blendSource({ bytes }: { bytes: Buffer }) {
	const keys = ["0", "1L", "1R", "2L", "2R", "3L", "3R"];
	const source = bytes
		.toString("utf8")
		.replace(/varying vec2 v_uv(\w+)\s*;/g, (_, key: string) => {
			const i = keys.indexOf(key) * 3;
			if (i < 0) throw new Error("Invalid radial clone coordinates.");
			return (
				"\n#define v_uv" +
				key +
				" (mat3(planes[" +
				i +
				"],planes[" +
				(i + 1) +
				"],planes[" +
				(i + 2) +
				"])*vec3(vUv,1.)).xy\n"
			);
		});
	return fragment({
		bytes: Buffer.from("uniform vec3 planes[21];\n" + source),
		replace: {
			u_opacity1: "qClock.x",
			u_opacity2: "qClock.y",
			u_opacity3: "qClock.z",
			u_opacity4: "qClock.w",
			u_opacity5: "qExtra.x",
			u_opacity6: "qExtra.y",
		},
	});
}
export function radialGraph({
	width,
	height,
	maskWidth,
	maskHeight,
	values,
	script,
	shaders,
}: CloneOptions) {
	const [
		speed = 0.5,
		range = 0.3,
		blur = 0.4,
		shake = 0.5,
		size = 1,
		number = 1,
	] = values;
	const [map, x, y, zoom, rotate, opacity, radius] = readCurveSet({
		text: script.toString("utf8"),
		name: "AE",
		iterations: 17,
		tracks: [
			"ADBE Time Remapping_1",
			"ADBE Position_0_4",
			"ADBE Position_1_5",
			"ADBE Scale_7",
			"ADBE Rotate Z_19",
			"ADBE Opacity_20",
			"ADBE Radial Blur-0001_3",
		],
	});
	const count = Math.floor(6 * Math.fround(number));
	const read = createContourReader({ width: maskWidth, height: maskHeight });
	const w = (width * 1080) / Math.min(width, height),
		h = (height * 1080) / Math.min(width, height);
	const ew = w * 1.25,
		eh = h * 1.25;
	const surface = {
		width: Math.floor(width * 1.25),
		height: Math.floor(height * 1.25),
	};
	let prior: number[] | undefined,
		last = -1;
	let ax = 0.5,
		ay = 0.5,
		blurAngle = 0,
		alpha = 0;
	let matrices: number[] = [];
	function update({ seconds, duration, bytes }: CloneUpdate) {
		prior = lowerAnchor({
			subject: read({ bytes })[0],
			width: maskWidth,
			height: maskHeight,
			previous: seconds < last ? undefined : prior,
		});
		last = seconds;
		ax = (0.125 + prior[0]) * 0.8;
		ay = (0.125 + prior[1]) * 0.8;
		// The clip clock already excludes the host pre-roll. Short clips retain a 2.8 s animation.
		const t = {
			seconds: map({
				seconds: remap({
					seconds: Math.round(seconds * 1e6) / 1e6,
					duration: Math.max(2.8, duration),
					speed,
				}),
			})[0],
		};
		const u = 0.5 + shake * (x(t)[0] / 1080 - 0.5),
			v = 0.5 + shake * (0.5 - y(t)[0] / 1350);
		const k = 100 / zoom(t)[0];
		const angle = (rotate(t)[0] * 1.5 * range * Math.PI) / 180;
		alpha = opacity(t)[0] * 0.01;
		blurAngle = Math.max((radius(t)[0] * Math.PI) / 180, 0) * blur;
		matrices = [k, 0, 0, 0, k, 0, 0.5 - k * u, 0.5 - k * v, 1];
		for (let i = 1; i <= 3; i++) {
			const scale = (0.5 + 0.5 * size) ** -i;
			for (const sign of [1, -1]) {
				const c = Math.cos(angle * i) * scale,
					s = sign * Math.sin(angle * i) * scale;
				const tx = (0.5 - ax) * ew - u * w * k,
					ty = (0.5 - ay) * eh - v * h * k;
				matrices.push(
					(c * w * k) / ew,
					(s * w * k) / eh,
					0,
					(-s * h * k) / ew,
					(c * h * k) / eh,
					0,
					ax + (c * tx - s * ty) / ew,
					ay + (s * tx + c * ty) / eh,
					1
				);
			}
		}
	}
	const graph = layerGraph({ width, height });
	const matte = graph.during({
		visible: () => count > 0 && alpha > 0,
		render: () =>
			graph.stage({
				...surface,
				source: fragment({ bytes: shaders[1] }).replace(
					"#define v_uv vUv",
					"#define v_uv ((vUv-.5)*1.25+.5)"
				),
				uniforms: {},
				inputs: { u_base: 0, u_mask: -1 },
			}),
	});
	const blurs = [1, 2, 3].map((i) =>
		graph.during({
			visible: () => count >= i * 2 - 1 && alpha > 0,
			render: () =>
				graph.stage({
					...surface,
					inputs: { u_tex: matte },
					uniforms: { u_step: 2.5, u_screen_size: [ew, eh] },
					source: fragment({
						bytes: shaders[2],
						replace: { u_center: "qClock.xy", u_radian: "qClock.z" },
					}),
					clock: () => [ax * ew, ay * eh, blurAngle * i],
				}),
		})
	);
	graph.stage({
		source: blendSource({ bytes: shaders[0] }),
		inputs: {
			u_base: 0,
			u_mask: -1,
			u_tex1: blurs[0],
			u_tex2: blurs[1],
			u_tex3: blurs[2],
		},
		uniforms: {},
		samples: [{ name: "planes", width: 3, count: 21, sample: () => matrices }],
		clock: () => Array.from({ length: 6 }, (_, i) => (count > i ? alpha : 0)),
	});
	return { ...graph, update };
}
