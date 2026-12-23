import { ease, cameraPath } from "./camera-path.js";
import { sampler } from "./channel-texture.js";
import { interpolatedAxis } from "./raster.js";
import { shutterJitter } from "./rewind.js";

const zoomTimes = [0, 1.833333, 2.1, 2.233333, 2.5];
const zooms = [1, 1.8, 2, 2.4, 1];
const easeInOut = [1 / 6, 0, 5 / 6, 1];
const zoomKeys = [
	[0.33333333, 0, 0.197596401, 0.82531005],
	[0.166666667, 0, 0.197596401, 0.898362211],
	easeInOut,
	easeInOut,
];
const angles = [90, 0, -9, 0];
const turns = [0, 1.833333, 2.1, 2.366667];
const centers = [1.833333, 1.917546, 2.015788, 2.1, 2.633333];
const paths = [
	[0.5, 434 / 540, 0.55061728512799, 0.82160493886029],
	[434 / 540, 212 / 540, 0.78580246854711, 0.52469136273419],
	[212 / 540, 6 / 540, 0.26049382245099, -0.00679012404548],
	[6 / 540, 0.5, 0.0290123462677, 0.41851851851852],
].map(([start, end, a, b]) => cameraPath({ start, end, a, b }));

function position({ time }: { time: number }) {
	const zoom = zoomTimes.findIndex((x) => time < x) - 1;
	const turn = turns.findIndex((x) => time < x) - 1;
	const segment = centers.findIndex((x) => time < x) - 1;
	const scale =
		zoom < 0
			? 1
			: zooms[zoom] +
				(zooms[zoom + 1] - zooms[zoom]) *
					ease({
						keys: zoomKeys[zoom],
						t:
							(time - zoomTimes[zoom]) /
							(zoomTimes[zoom + 1] - zoomTimes[zoom]),
					});
	const angle =
		turn < 0
			? time < 0
				? 90
				: 0
			: angles[turn] +
				(angles[turn + 1] - angles[turn]) *
					ease({
						keys: [1 / 6, 1 / 6, 5 / 6, 5 / 6],
						t: (time - turns[turn]) / (turns[turn + 1] - turns[turn]),
					});
	const y =
		segment < 0
			? 0.5
			: paths[segment]({
					factor: ease({
						keys: [0.166667, 0.166667, 0.833333, 0.833333],
						t:
							(time - centers[segment]) /
							(centers[segment + 1] - centers[segment]),
					}),
				}).x;
	return { angle, scale, y };
}

export function rampPoses({ time }: { time: number }) {
	const a = position({ time: time - 1 / 30 }),
		b = position({ time });
	return Array.from({ length: 6 }, (_, j) => {
		const t = 0.75 + 0.4 * j,
			angle = ((a.angle + (b.angle - a.angle) * t) * Math.PI) / 180;
		const scale = a.scale + (b.scale - a.scale) * t;
		return {
			y: a.y + (b.y - a.y) * t,
			s: Math.sin(angle) / scale,
			c: Math.cos(angle) / scale,
		};
	});
}
export function createRamp({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const rows = interpolatedAxis({ length: height, other: width, invert: true });
	const cols = interpolatedAxis({ length: width, other: height });
	return ({ input, time }: { input: Uint8Array; time: number }) => {
		const poses = rampPoses({ time });
		const u = new Float64Array(6),
			v = new Float64Array(6);
		const layer = new Uint8ClampedArray(input.length);
		const read = sampler({ input, width, height });
		for (let j = 0; j < height; j++)
			for (let i = 0; i < width; i++) {
				const x = cols[i],
					y = rows[j],
					p = (j * width + i) * 4;
				for (let k = 0; k < 6; k++) {
					const q = poses[k];
					u[k] = 0.5 + (x - 0.5) * q.c - ((y - q.y) * q.s * height) / width;
					v[k] = 0.5 + ((x - 0.5) * q.s * width) / height + (y - q.y) * q.c;
				}
				const d = Math.min(1, 5 * Math.hypot(u[5] - u[0], v[5] - v[0]));
				const count = Math.floor(12 + 12 * d * d * (3 - 2 * d));
				let red = 0,
					green = 0,
					blue = 0,
					valid = 0;
				for (let k = 0; k < count; k++) {
					const jitter = shutterJitter({
						x: Math.fround(x + k),
						y: Math.fround(y * k),
					});
					const pos = 5 * (k / (count - 1) + (jitter - 0.5) / count);
					const m = Math.max(0, Math.min(4, Math.floor(pos)));
					const tx = u[m] + (u[m + 1] - u[m]) * (pos - m),
						ty = v[m] + (v[m + 1] - v[m]) * (pos - m);
					if (tx < 0 || ty < 0 || tx > 1 || ty > 1) continue;
					valid++;
					const sx = tx * width - 0.5,
						sy = (1 - ty) * height - 0.5;
					red += read({ x: sx, y: sy, channel: 0 });
					green += read({ x: sx, y: sy, channel: 1 });
					blue += read({ x: sx, y: sy, channel: 2 });
				}
				layer[p] = red / count;
				layer[p + 1] = green / count;
				layer[p + 2] = blue / count;
				layer[p + 3] = (valid * 255) / count;
			}
		// Composite over the untouched input after the 552/540 layer transform.
		const output = new Uint8ClampedArray(input);
		const sample = sampler({
			width,
			height,
			input: new Uint8Array(layer.buffer),
		});
		for (let j = 0; j < height; j++)
			for (let i = 0; i < width; i++) {
				const x = ((i + 0.5 - width / 2) * 540) / 552 + width / 2 - 0.5,
					y = ((j + 0.5 - height / 2) * 540) / 552 + height / 2 - 0.5;
				const uncovered = 1 - sample({ x, y, channel: 3 }) / 255;
				const p = (j * width + i) * 4;
				for (let c = 0; c < 3; c++)
					output[p + c] =
						sample({ x, y, channel: c }) + uncovered * input[p + c];
			}
		return new Uint8Array(output.buffer);
	};
}
