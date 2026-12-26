import { describe, it, expect } from "vitest";
import { shakeCamera } from "../qcut-independent-effect/shake-camera.js";

function motion({ index }: { index: number }) {
	const x = index === 3 ? 540 : 50;
	const y = index === 3 ? 960 : 50;
	const offset = index === 1 ? 30 : 0;
	return `local AE_Motion${index}={frameRate=1,layer0={frameCount=2,
	position={{x=${x},y=${y}},{x=${x + offset},y=${y}}},
	scale={{x=100,y=100},{x=100,y=100}}, rotate={0,0}}}`;
}

const animation = Buffer.from(
	[
		...[1, 2, 3].map((index) => motion({ index })),
		'local AE_Exposure={["ADBE IE-5a1ff1b7caffac514aaba44-0001_2"]={d=1,k={{0,2}},s={}}}',
		'local AE_Blur={["BCC Fast Lens Blur-9961714_10"]={d=1,k={{0,5}},s={}}}',
	].join("\n")
);

function sample({
	wide = false,
	shutter = 1,
}: {
	wide?: boolean;
	shutter?: number;
} = {}) {
	return shakeCamera({
		width: wide ? 1920 : 1080,
		height: wide ? 1080 : 1920,
		values: [1 / 3, 1, shutter, 1, 1],
		animation,
	});
}

describe("shake camera", () => {
	it("brackets a frame with 33 shutter poses and changes axes in landscape", () => {
		const stamp = { seconds: 0.5, duration: 10 };
		const g = sample();
		expect(g.screen).toEqual([1080, 1920]);
		expect(g.count).toBe(99);
		const poses = g.matrices(stamp);
		expect([poses[6], poses[16 * 9 + 6], poses[32 * 9 + 6]]).toEqual([
			-14, -15, -16,
		]);
		const horizontal = sample({ wide: true, shutter: 0 }).matrices(stamp);
		expect(horizontal[6]).toBe(0);
		expect(horizontal[7]).toBe(15);
		expect(horizontal.slice(0, 9)).toEqual(horizontal.slice(-9));
	});
	it("fades according to the clip, independently of the motion loop", () => {
		const g = sample({ shutter: 0 });
		expect(g.tone({ seconds: 0, duration: 2 })).toEqual([0.2, 1, 5, 2]);
		expect(g.tone({ seconds: 1.9, duration: 2 })[1]).toBe(1);
		expect(g.tone({ seconds: 8, duration: 10 })[1]).toBe(1);
		expect(g.tone({ seconds: 9.85, duration: 10 })[1]).toBeCloseTo(0.5);
		expect(g.matrices({ seconds: 9.85, duration: 10 })[6]).toBeCloseTo(-12.75);
		expect(g.matrices({ seconds: 8, duration: 10 })[6]).toBe(-30);
		expect(g.tone({ seconds: 10, duration: 10 })).toEqual([0.2, 0, 1, 0]);
	});
});
