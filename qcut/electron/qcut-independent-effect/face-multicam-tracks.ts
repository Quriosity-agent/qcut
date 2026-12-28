import { cubic } from "./seek-keyframes.js";
import {
	list,
	numbers,
	readAnimationLiteral,
	table,
} from "./animation-literal.js";
import { seekSeconds } from "./effect-clock.js";
import { layerAnimation } from "./layer-animation.js";

export function multiCameraTime({
	seconds,
	duration,
}: {
	seconds: number;
	duration: number;
}) {
	const span = Math.max(2.8, duration);
	const t = seekSeconds({ seconds });
	const local = span < 6 ? Math.min(2.99, (t * 3) / span) : (t * 0.5) % 2.99;
	const frame = Math.floor(local * 30);
	const png = Math.max(0, frame - 1);
	return {
		local,
		frame,
		png,
		strips: [
			png,
			Math.min(png, 59),
			Math.min(png, 11),
			Math.max(0, png - 12),
			Math.min(png, 24),
			Math.max(0, png - 25),
		],
	};
}

export function faceCrop({
	x,
	y,
	ratio,
	id,
}: {
	x: number;
	y: number;
	ratio: number;
	id: number;
}) {
	const canvas = 249 / 474;
	const extra = [0, 0.075, 0.125, 0, 0.05][id];
	const horizontal = extra + Math.max(0, ratio - canvas) * 0.5;
	const padding = extra + (id === 0 ? 0.1 : 0.15);
	const vertical = padding + Math.max(0, 1 / ratio - 1 / canvas) * 0.5;
	const minY =
		ratio <= canvas && id === 1
			? 0.5 - 1 / ratio + 0.5 / canvas - padding
			: 0.5 - vertical;
	return [
		Math.max(0.5 - horizontal, Math.min(0.5 + horizontal, x)),
		Math.max(minY, Math.min(0.5 + vertical, y)),
	];
}

function handsetLayout({ ratio, script }: { ratio: number; script: Buffer }) {
	const choices = [
		...script
			.toString("utf8")
			.matchAll(/phoneAngle5\s*=\s*setValue\(([-.\d,\s]+)\)/g),
	];
	const index = [0.518, 0.65, 0.875, 1.166, 1.555, 1.944, Infinity].findIndex(
		(v) => ratio <= v
	);
	const selected = choices[[5, 0, 1, 2, 3, 4, 6][index]];
	const params = selected?.[1].split(",").map(Number);
	if (!params || params.length !== 20 || !params.every(Number.isFinite))
		throw new Error("Invalid multi-camera layout.");
	return params;
}

function readQuad({ id, text }: { id: number; text: string }) {
	const tag = "data" + (id === 0 ? "" : id + 1);
	const rects = table(
		readAnimationLiteral({
			text: text.replace("rectangles." + tag + " =", "local " + tag + " ="),
			name: tag,
		})
	);
	const label = id === 3 ? "44" : String(id + 1);
	const order = [
		[0, 3, 2, 1],
		[2, 3, 0, 1],
		[3, 0, 1, 2],
		[0, 1, 2, 3],
		[3, 0, 1, 2],
	][id];
	const width = [1080, 1227, 842, 1080, 720][id];
	return Array.from({ length: 90 }, (_, i) => {
		const points = list(
			rects["rect" + label + "_" + String(i).padStart(3, "0") + ".png"]
		).map(numbers);
		if (points.length !== 4 || points.some((p) => p.length !== 2))
			throw new Error("Invalid phone screen corners.");
		return order.flatMap((index) => {
			const [x, y] = points[index];
			return [
				x / width - (id === 3 ? 0.5 : 0),
				1 - y / (id === 3 ? 1362 : 1080),
			];
		});
	});
}

export function extendPhoneScreen({
	corners,
	width,
	height,
}: {
	corners: readonly number[];
	width: number;
	height: number;
}) {
	const dx = corners[0] - corners[6],
		dy = corners[1] - corners[7];
	const distance = Math.hypot(dx * width, dy * height);
	if (distance === 0) return { corners, ratio: 1 };
	const points = [...corners];
	for (const i of [0, 2]) {
		points[i] += (dx * 0.02) / distance;
		points[i + 1] += (dy * 0.02) / distance;
	}
	return { corners: points, ratio: distance / (distance + 0.02) };
}

export function multiCameraTracks({
	ratio,
	animation,
	keys,
	rectangles,
	size,
	number,
	range,
}: {
	ratio: number;
	animation: Buffer;
	keys: Buffer;
	rectangles: Buffer;
	size: number;
	number: number;
	range: number;
}) {
	const layout = handsetLayout({ ratio, script: animation });
	const read = layerAnimation({
		animation: Buffer.from(
			keys.toString("utf8").replace("data.ae_attribute_3", "local ae_attribute")
		),
		trackTable: "ae_attribute",
		subdivisions: 14,
	});
	const flash = read({ name: "ADBE_IE_586dc275449857e8eff07c7-0001_0_0" });
	const text = rectangles.toString("utf8");
	const count = Math.floor(Math.fround(number) * 5);
	const phones = [0, 4, 3, 1, 2]
		.filter((id) => [2, 4, 1, 5, 3][id] <= count)
		.map((id) => {
			const [x, y, scale, angle] = layout.slice(4 * id, 4 * id + 4);
			const edge = scale * (0.9 + 0.2 * size);
			const width =
				edge * Math.min(1, 1 / ratio) * [1, 1.136, 0.7796, 0.7929, 0.6667][id];
			const height = edge * Math.min(1, ratio);
			const zoom = [1, 1.3, 1.5, 1, 1.2][id] * (1 + 0.4 * range);
			const screens = readQuad({ id, text }).map((corners) =>
				id === 0
					? extendPhoneScreen({ corners, width: width * 2, height: height * 2 })
					: { corners, ratio: 1 }
			);
			const exposure = read({ name: "ADBE_Opacity_0_" + (id + 1) });
			return {
				id,
				center: [x, y],
				box: [width, height],
				angle,
				zoom,
				screens,
				light: ({ local }: { local: number }) =>
					1 - exposure({ time: 4 + (142 * local) / 3 }) / 100,
			};
		});
	return {
		phones,
		flash: ({ local }: { local: number }) =>
			flash({ time: 4 + (142 * local) / 5 }) / 100,
	};
}

export function multiCameraLuma({ value }: { value: number }) {
	const [start, b, c, end] =
		value < 0.26
			? [
					[0, 0],
					[0.0433, 0.1283],
					[0.0933, 0.6033],
					[0.26, 0.77],
				]
			: [
					[0.26, 0.77],
					[0.4266, 0.9366],
					[0.8766, 0.9616],
					[1, 1],
				];
	if (Math.abs(value - start[0]) < 0.001) return start[1];
	if (Math.abs(value - end[0]) < 0.001) return end[1];
	let low = 0,
		high = 1;
	for (let i = 0; i < 20; i++) {
		const t = (low + high) * 0.5;
		const x = cubic({ a: start[0], b: b[0], c: c[0], d: end[0], t });
		if (Math.abs(x - value) < 0.001) break;
		if (x < value) low = t;
		else high = t;
	}
	return cubic({
		a: start[1],
		b: b[1],
		c: c[1],
		d: end[1],
		t: (low + high) * 0.5,
	});
}

export function multiCameraCurve() {
	const pixels = Buffer.alloc(1024 * 4);
	for (let i = 0; i < 1024; i++) {
		const v = multiCameraLuma({ value: (i + 0.5) / 1024 });
		pixels[i * 4] = Math.floor(v * 255);
		pixels[i * 4 + 1] = Math.round(((v * 255) % 1) * 255);
		pixels[i * 4 + 3] = 255;
	}
	return pixels;
}
