// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	rainbowControls,
	rainbowMotion,
} from "../qcut-independent-effect/portrait-rainbow-motion.js";
import { rainbowGraph } from "../qcut-independent-effect/portrait-rainbow.js";
import { PORTRAIT_RAINBOW } from "../qcut-independent-effect/portrait-rainbow-presets.js";
import { portraitTemporalGraph } from "../qcut-independent-effect/portrait-temporal-graph.js";

const [profile] = PORTRAIT_RAINBOW;
const values = [0.5, 0.8, 0.5, 0.5, 0.9, 0.33];
function track({
	name,
	start,
	end = start,
}: {
	name: string;
	start: number[];
	end?: number[];
}) {
	return (
		'["' +
		name +
		'"]={{{0,0,1,1},{0,89},{{' +
		start.join(",") +
		"},{" +
		end.join(",") +
		"}}}}"
	);
}
const script = Buffer.from(
	"local ae_attribute={" +
		[
			track({ name: "ADBE_Position_3_4", start: [540], end: [0] }),
			track({ name: "ADBE_Position_2_2", start: [540], end: [1080] }),
			track({ name: "ADBE_Motion_Blur_0002_1_1", start: [111], end: [0] }),
			track({ name: "ADBE_Position_0_0", start: [540, 960], end: [810, 480] }),
			track({ name: "ADBE_Scale_0_1", start: [100, 100], end: [100, 125] }),
		].join(",") +
		"}"
);
const shaders = Array.from({ length: 21 }, () => Buffer.from("void main(){}"));
shaders[18] = Buffer.from(
	"uniform sampler2D inputImageTextureLast,bgMask; void main(){gl_FragColor=texture2D(inputImageTextureLast,vec2(0.));}"
);
shaders[19] = Buffer.from(
	"uniform sampler2D noiseTex,sourceTex1;void main(){}"
);
const options = { width: 480, height: 640, script, values, shaders };
describe("rainbow fluid", () => {
	it("pins the color filters, animation and solver", () => {
		expect(profile.effectId).toBe("7399497649155525923");
		expect(profile.images).toHaveLength(5);
		expect(profile.shaders).toHaveLength(shaders.length);
		expect([
			profile.defaultValue,
			profile.secondaryDefault,
			...profile.extraControls.map(({ defaultValue }) => defaultValue),
		]).toEqual(values);
		for (const file of [
			profile.controller,
			profile.script,
			...profile.images,
			...profile.shaders,
		])
			expect(file.sha256).toMatch(/^[a-f0-9]{64}$/);
	});
	it("distinguishes package defaults from explicit controls and holds the final animation pose", () => {
		expect(rainbowControls({ values: [] })).toMatchObject({
			speed: 1,
			light: 0,
			strength: 0.4,
			size: 40,
			color: 1,
		});
		const controls = rainbowControls({ values });
		expect(controls).toMatchObject({
			speed: 0.995,
			light: 4,
			distortion: 0.3,
			size: 25,
		});
		const clock = rainbowMotion({ ...options, controls });
		const last = clock({ seconds: 3, duration: 3, time: 72 });
		expect(last.fade).toBeCloseTo(0);
		expect(clock({ seconds: 85 / 24, duration: 4, time: 85 }).fade).toBe(1);
		expect(clock({ seconds: 3.75, duration: 4, time: 90 }).fade).toBeCloseTo(
			5 / 6,
			6
		);
		expect(
			clock({ seconds: 3.958333, duration: 4, time: 95 }).fade
		).toBeCloseTo(0.041667 / 0.3, 6);
		expect(clock({ seconds: 2.66, duration: 2.75, time: 64 }).fade).toBeCloseTo(
			0.5,
			6
		);
		expect(clock({ seconds: 1.75, duration: 2, time: 7 }).fade).toBe(1);
		expect(last.move).toEqual([-0.5, 0.5]);
		expect(last.motion).toEqual([0, 0, 0, 0, 0, 0, 480, 640]);
		expect(last.transform).toEqual([0.5, 0.5, 1.25, 1]);
		const off = rainbowMotion({
			...options,
			controls: rainbowControls({ values: [0, 0] }),
		});
		const frozen = off({ seconds: 1, duration: 4, time: 24 });
		expect(frozen.move.every((value) => value === 0)).toBe(true);
		expect(frozen.transform.slice(0, 2)).toEqual([0, 0]);
	});
	it("keeps the trail separate from the smoke history and reinitializes on seeks", () => {
		const graph = portraitTemporalGraph({
			...options,
			profile,
			frameRate: 24,
			maskWidth: 128,
			maskHeight: 176,
			textures: profile.images,
		});
		if (!graph) throw new Error("Missing rainbow graph");
		expect(graph.passes).toHaveLength(25);
		expect(graph.history.map(({ source }) => source)).toEqual([25, 23, 24, 2]);
		expect(graph.passes[0]).toMatchObject({
			width: 240,
			height: 320,
			history: { lastPoitTex: { cache: 3, age: 1 } },
		});
		expect(graph.passes[14].inputs.filterTex).toBe(-4);
		expect(graph.passes[15].clockSize).toBe(true);
		expect(graph.passes[20]).toMatchObject({
			width: 360,
			height: 640,
			inputs: { inputImageTexture: 20 },
		});
		expect(graph.passes[21].inputs).toMatchObject({
			noiseTex: -2,
			colorTex: -3,
		});
		const zero = { seconds: 0, duration: 3, change: 0 };
		const first = graph.historyTiming(zero);
		expect(first.readFloatLE(0)).toBe(1);
		expect(first.readFloatLE(21 * 32 + 4)).toBe(0);
		const stamp = { ...zero, seconds: 1 / 24, change: 2 };
		const next = graph.historyTiming(stamp);
		expect(next.readFloatLE(0)).toBe(0);
		expect(next.readFloatLE(21 * 32 + 4)).toBe(1);
		expect(graph.historyTiming({ ...stamp, change: 1 })).toEqual(next);
		expect(graph.historyTiming(zero)).toEqual(first);
	});
	it("rejects bad sizes, controls, motion data and solver bindings", () => {
		expect(() => rainbowControls({ values: [NaN] })).toThrow();
		expect(() => rainbowControls({ values: [0, 2] })).toThrow();
		expect(() => rainbowGraph({ ...options, width: 1 })).toThrow();
		expect(() =>
			rainbowGraph({ ...options, shaders: shaders.slice(1) })
		).toThrow();
		expect(() =>
			rainbowGraph({
				...options,
				script: Buffer.from("local ae_attribute=call()"),
			})
		).toThrow();
		expect(() =>
			rainbowGraph({
				...options,
				shaders: shaders.map((bytes, i) =>
					i === 19 ? Buffer.from("void main(){}") : bytes
				),
			})
		).toThrow();
	});
});
