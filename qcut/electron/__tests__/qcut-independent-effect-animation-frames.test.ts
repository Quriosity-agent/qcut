import { describe, expect, it } from "vitest";
import { sampledAnimation } from "../qcut-independent-effect/animation-frames.js";

const text = `local AE = {
	frameRate=2.5,
	layer0={
		frameCount=3,
		position={{x=1,y=-1},{x=3,y=2},{x=5,y=10}},
		separate={x={1,3,5},y={-1,2,10}},
		camera={{x=0,y=1,z=-4},{x=1,y=2,z=4},{x=-1,y=5,z=8}},
		angle={0,360,90},
	},
}`;

describe("sampled AE transforms", () => {
	it("interpolates at the composition rate and holds both endpoints", () => {
		const select = sampledAnimation({ text, name: "AE" });
		for (const key of ["position", "separate"]) {
			const track = select({ key, dimensions: 2 });
			expect(track({ seconds: -3 })).toEqual([1, -1]);
			expect(track({ seconds: 0.2 })).toEqual([2, 0.5]);
			expect(track({ seconds: 0.4 })).toEqual([3, 2]);
			expect(track({ seconds: 0.6 })).toEqual([4, 6]);
			expect(track({ seconds: 4 })).toEqual([5, 10]);
		}
		expect(select({ key: "camera", dimensions: 3 })({ seconds: 0.2 })).toEqual([
			0.5, 1.5, 0,
		]);
		expect(select({ key: "angle", dimensions: 1 })({ seconds: 0.2 })).toEqual([
			180,
		]);
	});
	it("rejects wrong lengths, mixed axes, expressions and nonfinite positions", () => {
		const read = ({ source }: { source: string }) =>
			sampledAnimation({ text: source, name: "AE" })({
				key: "position",
				dimensions: 2,
			});
		for (const source of [
			text.replace("frameRate=2.5", "frameRate=0"),
			text.replace("frameCount=3", "frameCount=2"),
			text.replace("y=2", "z=0,y=2"),
			text.replace("y=-1", "y='unknown'"),
			text.replace("x=3", "x=run()"),
		])
			expect(() => read({ source })).toThrow();
		const select = sampledAnimation({ text, name: "AE" });
		expect(() => select({ key: "position", dimensions: 1 })).toThrow();
		expect(() => select({ key: "absent", dimensions: 2 })).toThrow();
		expect(() => read({ source: text })({ seconds: Number.NaN })).toThrow();
	});
});
