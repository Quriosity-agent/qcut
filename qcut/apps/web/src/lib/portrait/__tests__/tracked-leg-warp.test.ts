import type { TrackedLeg, TrackedLegFrame } from "@qcut/editor-core";
import {
	stabilizedFrameMatrix,
	type StabilizedSourceTransform,
} from "@/lib/stabilization/stabilization-plan";
import { describe, expect, it } from "vitest";
import { warpTrackedLegs } from "../tracked-leg-warp";

function createLeg({ x = 0.35, confidence = 1 } = {}): TrackedLeg {
	return {
		hip: { x, y: 0.4, radius: 0.058 },
		knee: { x: x + 0.05, y: 0.6, radius: 0.045 },
		ankle: { x, y: 0.85, radius: 0.027 },
		confidence,
	};
}

// Each pair of red and green channels encodes the source coordinates.
function draw({
	frame = { time: 0, left: createLeg() },
	slim = 80,
	lengthen = 80,
	scale = 1,
	transform,
	source,
}: {
	frame?: TrackedLegFrame;
	slim?: number;
	lengthen?: number;
	scale?: number;
	transform?: StabilizedSourceTransform;
	source?: Uint8ClampedArray;
} = {}) {
	const width = 200 * scale;
	const height = 240 * scale;
	const data = new Uint8ClampedArray(width * height * 4);
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const index = (x + y * width) * 4;
			data[index] = x / scale;
			data[index + 1] = y / scale;
			data[index + 2] = 140;
			data[index + 3] = 255;
		}
	}
	const pixels = { width, height, data } as ImageData;
	warpTrackedLegs({ pixels, frame, slim, lengthen, transform, source });
	return {
		data,
		sample: ({ x, y }: { x: number; y: number }) => {
			const index = (x + y * width) * scale * 4;
			return [...data.subarray(index, index + 4)];
		},
	};
}

describe("warpTrackedLegs", () => {
	it.each([
		{ edge: "left", x: 0.1, ankleY: 0.85 },
		{ edge: "bottom", x: 0.22, ankleY: 1.1 },
	])("keeps the other hip's lift when stabilization clips the $edge edge", ({
		x,
		ankleY,
	}) => {
		const right = createLeg({ x: 0.5 });
		const left = createLeg({ x });
		left.ankle.y = ankleY;
		const size = { width: 200, height: 240 };
		const matrix = stabilizedFrameMatrix({
			...size,
			cropScale: 0.9,
			frame: { translationX: 0, translationY: 0, rotation: 0, scale: 1 },
		});
		const options = {
			slim: 100,
			lengthen: 100,
			transform: { ...size, matrix },
		};
		const single = draw({ ...options, frame: { time: 0, right } });
		const pair = draw({ ...options, frame: { time: 0, left, right } });
		const hip = {
			x: size.width / 2,
			y: Math.round(right.hip.y * size.height * matrix[3] + matrix[5]),
		};
		const lift = single.sample(hip)[1] - hip.y;
		expect(lift).toBeGreaterThan(0);
		expect(pair.sample(hip)[1] - hip.y).toBe(lift);
	});
	it("rotates the displacement vectors and samples earlier rows without feedback", () => {
		const normal = draw();
		const transform: StabilizedSourceTransform = {
			width: 400,
			height: 480,
			matrix: [0, 1, -1, 0, 440, 40],
		};
		const rotated = draw({ transform });
		const original = draw({ slim: 0, lengthen: 0 }).data;
		const source = original.slice();
		const separate = draw({ transform, source });
		expect(separate.data.buffer).not.toStrictEqual(original.buffer);
		expect(separate.data.buffer).toStrictEqual(rotated.data.buffer);
		expect(source.buffer).toStrictEqual(original.buffer);
		for (const [x, y] of [
			[70, 96],
			[71, 144],
			[89, 144],
			[80, 175],
		]) {
			const [sx, sy] = normal.sample({ x, y });
			expect(rotated.sample({ x: 219 - y, y: x + 20 })).toEqual([
				219 - sy,
				sx + 20,
				140,
				255,
			]);
		}
	});
	it("blends coverage without bleeding hidden colors into translucent edges", () => {
		const width = 200;
		const height = 240;
		const data = new Uint8ClampedArray(width * height * 4);
		for (let y = 0; y < height; y++) {
			for (let x = 0; x < width; x++) {
				const visible = y < 130 && (x + y) % 2 === 0;
				data.set(
					visible ? [255, 0, 0, 180] : [0, 255, 0, 0],
					(x + y * width) * 4
				);
			}
		}
		warpTrackedLegs({
			pixels: { width, height, data } as ImageData,
			frame: { time: 0, left: createLeg() },
			slim: 80,
			lengthen: 80,
		});
		let blended = 0;
		for (let i = 0; i < data.length; i += 4) {
			if (data[i + 3] <= 0 || data[i + 3] >= 180) continue;
			blended++;
			expect([...data.subarray(i, i + 3)]).toEqual([255, 0, 0]);
		}
		expect(blended).toBeGreaterThan(100);
		const transparent = (71 + 144 * width) * 4;
		expect([...data.subarray(transparent, transparent + 4)]).toEqual([
			0, 0, 0, 0,
		]);
	});
	it("keeps the source upright through extreme bends at maximum intensity", () => {
		const left = {
			...createLeg(),
			knee: { x: 0.64, y: 0.48, radius: 0.035 },
		};
		const { data } = draw({
			frame: { time: 0, left },
			slim: 100,
			lengthen: 100,
		});
		let backwards = 0;
		for (let index = 200 * 4 + 1; index < data.length; index += 4) {
			if (data[index] < data[index - 200 * 4]) backwards++;
		}
		expect(backwards).toBe(0);
	});
	it("preserves pixels with no strengths, lost tracking or unusable geometry", () => {
		const source = draw({ frame: { time: 0 } });
		const leg = createLeg();
		const invalid = { ...leg, knee: leg.hip };
		for (const image of [
			draw({ slim: 0, lengthen: 0 }),
			draw({ frame: { time: 0, left: createLeg({ confidence: 0 }) } }),
			draw({ frame: { time: 0, right: invalid } }),
			draw({ frame: { time: 0, left: createLeg({ x: -0.7 }) } }),
		]) {
			expect(
				image.data.every((value, index) => value === source.data[index])
			).toBe(true);
		}
	});
	it("narrows the thigh and follows the bent knee without moving rows", () => {
		const { sample } = draw({ lengthen: 0 });
		expect(sample({ x: 71, y: 144 })[0]).toBeLessThan(71);
		expect(sample({ x: 89, y: 144 })[0]).toBeGreaterThan(89);
		expect(sample({ x: 80, y: 144 })).toEqual([80, 144, 140, 255]);
		expect(sample({ x: 79, y: 96 })[0]).toBeGreaterThan(79);
		expect(sample({ x: 89, y: 144 })[1]).toBe(144);
	});
	it("lengthens from the ankle and preserves the shoes, face and adjacent background", () => {
		const { sample } = draw({ slim: 0 });
		const hip = sample({ x: 70, y: 96 });
		const knee = sample({ x: 80, y: 144 });
		expect(hip[0]).toBe(70);
		expect(hip[1] - 96).toBeGreaterThan(knee[1] - 144);
		expect(knee[1]).toBeGreaterThan(144);
		for (const [x, y] of [
			[70, 204],
			[70, 216],
			[70, 28],
			[118, 96],
		]) {
			expect(sample({ x, y })).toEqual([x, y, 140, 255]);
		}
	});
	it("handles both legs without summing coincident displacements", () => {
		const left = createLeg();
		const right = createLeg({ x: 0.7 });
		const pair = draw({ frame: { time: 0, left, right } });
		const single = draw();
		const overlapped = draw({ frame: { time: 0, left, right: left } });
		expect(pair.sample({ x: 70, y: 96 })).toEqual(
			single.sample({ x: 70, y: 96 })
		);
		expect(pair.sample({ x: 140, y: 96 })[1]).toBeGreaterThan(96);
		expect(single.sample({ x: 140, y: 96 })[1]).toBe(96);
		expect(
			overlapped.data.every((value, index) => value === single.data[index])
		).toBe(true);
	});
	it("scales the same normalized trajectory for preview and export", () => {
		const standard = draw();
		const double = draw({ scale: 2 });
		for (const [x, y] of [
			[70, 96],
			[85, 115],
			[89, 141],
			[80, 175],
			[70, 209],
		]) {
			const original = standard.sample({ x, y });
			const higher = double.sample({ x, y });
			for (const channel of [0, 1]) {
				expect(
					Math.abs(original[channel] - higher[channel])
				).toBeLessThanOrEqual(1);
			}
		}
	});
	it("fades toward frame edges when the body exits the shot", () => {
		const leg = createLeg({ x: 0.03 });
		const { sample } = draw({
			frame: { time: 0, right: { ...leg, ankle: { ...leg.ankle, y: 1.25 } } },
		});
		expect(sample({ x: 0, y: 96 })).toEqual([0, 96, 140, 255]);
		expect(sample({ x: 11, y: 96 })[1]).toBeGreaterThan(96);
		expect(sample({ x: 10, y: 239 })).toEqual([10, 239, 140, 255]);
	});
});
