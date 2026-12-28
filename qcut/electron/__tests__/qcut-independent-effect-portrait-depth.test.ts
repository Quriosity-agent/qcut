import { describe, expect, it } from "vitest";
import {
	depthSweepClock,
	portraitDepthGraph,
} from "../qcut-independent-effect/portrait-depth.js";
import { PORTRAIT_DEPTH } from "../qcut-independent-effect/portrait-depth-presets.js";
import { effectControls } from "../qcut-independent-effect/profiles.js";

function fixture() {
	const mask = {
		width: 3,
		height: 2,
		orientation: "top-left" as const,
		bytes: new Uint8Array(6),
	};
	const readMask = () => mask;
	const [profile] = PORTRAIT_DEPTH;
	const shaders = profile.shaders.map(() => Buffer.from("void main(){}"));
	const values = effectControls({ profile }).map(
		({ defaultValue }) => defaultValue
	);
	return { mask, shaders, values, readMask };
}

describe("portrait depth sweep", () => {
	it("changes the foreground and depth timelines only when a silhouette is present", () => {
		const { mask, readMask } = fixture();
		const clock = depthSweepClock({ readMask, speed: 0.6, luminance: 0.7 });
		const [gain, depth, foreground, present] = clock({ seconds: 0.25 });
		expect(gain).toBe(0.7);
		expect(depth).toBeCloseTo(0.098);
		expect(foreground).toBe(depth);
		expect(present).toBe(0);
		mask.bytes[1] = 255;
		const at = clock({ seconds: 0.25 });
		expect(at[1]).toBe(0);
		expect(at[2]).toBeCloseTo(0.196);
		expect(at[3]).toBe(1);
		expect(clock({ seconds: 1.5 })[1]).toBeCloseTo(0.352);
		expect(clock({ seconds: 4 })[0]).toBeCloseTo(0.3024);
		expect(clock({ seconds: 8 })[0]).toBe(0);
		mask.bytes.fill(0);
		expect(clock({ seconds: 0.25 })).toEqual([
			gain,
			depth,
			foreground,
			present,
		]);
	});
	it("uses the two mask planes independently and sizes the blur relative to the short edge", () => {
		const { mask, shaders, readMask, values } = fixture();
		const graph = portraitDepthGraph({
			width: 1080,
			height: 1920,
			shaders,
			values,
			readMask,
		});
		expect(graph.passes).toHaveLength(14);
		expect(graph.passes[1]).toMatchObject({
			width: 360,
			height: 640,
			uniforms: { inputWidth: 720, inputHeight: 1280 },
		});
		const depth = graph.passes[12],
			matte = graph.passes[13];
		expect(depth.inputs.depthTex).toBe(-2);
		expect(matte.inputs.mattingTex).toBe(-1);
		expect(depth.uniforms).toMatchObject({ edgeIns: 0.3, rotateValue: 0.9 });
		expect(matte.uniforms).toMatchObject({ edgeIns: 0.3, rotateVal: 0.9 });
		const stamp = { seconds: 1.5, duration: 5, time: 1.5 };
		mask.bytes[1] = 200;
		const packet = graph.timing(stamp);
		expect(packet.readFloatLE(depth.clockSlot * 32 + 4)).toBeCloseTo(0.352);
		expect(packet.readFloatLE(matte.clockSlot * 32 + 8)).toBeCloseTo(1.176);
		expect(packet.readFloatLE(matte.clockSlot * 32 + 12)).toBe(1);
		mask.bytes.fill(0);
		expect(graph.timing(stamp).readFloatLE(matte.clockSlot * 32 + 12)).toBe(0);
		expect(() =>
			portraitDepthGraph({ width: 1, height: 1, shaders: [], values, readMask })
		).toThrow(/Incomplete/);
	});
});
