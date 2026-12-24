// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	toggleGraph,
	toggleLayout,
	toggleImages,
	isToggle,
} from "../qcut-independent-effect/layer-toggle.js";
import { layerCycle } from "../qcut-independent-effect/layer-session.js";
import { LAYER_TOGGLE_PRESETS } from "../qcut-independent-effect/layer-toggle-presets.js";
const animation = Buffer.from(`local ae_keyframes={
 ["LumiGlow_276-effect0#threshold#number"]={{{0,0,1,1},{0,3},{{0},{1}}}},
 ["LumiDirectionalBlurs_276-effect1#blurIntensity#number"]={{{0,0,1,1},{0,3},{{300},{0}}}},
 ["LumiLayer_276-trs-blend#scale#vector"]={{{0,0,1,1},{0,3},{{175},{200}}}}
}`);
const transform = Buffer.from(
	[
		"uniform mat4 u_mvMat; uniform mat4 u_pMat;",
		"vec3 _404 = _p3 - _p2; vec3 _408 = _p4 - _p2;",
		...[0, 1, 2, 3].map((i) => "vec4 _t2" + i + " = _f7(o, r, v, a, b);"),
	].join("\n")
);
function example() {
	const graph = toggleGraph({
		width: 160,
		height: 160,
		animation,
		stages: [...Array.from({ length: 6 }, () => Buffer.alloc(0)), transform],
	});
	const sample = ({
		time,
		slot,
		channel = 0,
	}: {
		time: number;
		slot: number;
		channel?: number;
	}) =>
		graph
			.timing({ time, seconds: time, duration: 4 })
			.readFloatLE(32 * slot + 4 * channel);
	return { ...graph, sample };
}
describe("fullscreen switch", () => {
	it("selects the authored layout and handles the paired image durations", () => {
		const profile = LAYER_TOGGLE_PRESETS[0];
		expect(isToggle(profile.kind)).toBe(true);
		expect(layerCycle(profile)).toBeCloseTo(2.99999, 6);
		expect(toggleLayout({ aspect: 16 / 9 })).toMatchObject({
			mask: 0.65,
			button: 1,
			edge: 0,
		});
		expect(toggleLayout({ aspect: 9 / 19.5 })).toMatchObject({
			mask: 1,
			button: 0.842,
		});
		expect(toggleLayout({ aspect: 2.35 })).toMatchObject({
			mask: 0.54,
			edge: 3,
		});
		expect(() => toggleLayout({ aspect: 0 })).toThrow();
		expect(toggleImages({ time: 1.96 })).toEqual([49, 49]);
		expect(toggleImages({ time: 2 })).toEqual([50, 0]);
		expect(toggleImages({ time: 2.9999 })).toEqual([74, 0]);
	});
	it("uses a quantized diagonal without sampling a mirrored border", () => {
		const { passes, sample } = example();
		expect(passes[1].width).toBe(19);
		expect(passes[3].sourceAlpha).toBe(true);
		expect(passes[6].uniforms.u_mirrorEdge).toBe(0);
		expect(passes[6].source).toContain("vec3(qClock.xy,0.)");
		expect(sample({ slot: 6, time: 2, channel: 3 })).toBeLessThan(-1.9);
	});
	it("keeps downsampling at zero blur, then restores the smaller target on rewind", () => {
		const { passes, sample } = example();
		expect(passes[4].clockSize).toBe(true);
		expect(
			[0.5, 1.5, 3, 0.5].map((time) => sample({ time, slot: 4, channel: 6 }))
		).toEqual([40, 80, 128, 40]);
		expect(sample({ time: 3, slot: 5, channel: 2 })).toBe(0);
	});
	it("expires the button input one boundary before the layer", () => {
		const { passes, sample } = example();
		const slot = passes[passes.length - 1].clockSlot;
		expect(
			[1.999999, 2, 2.00001, 2].map((time) => sample({ time, slot }))
		).toEqual([0, 1, 0, 1]);
		expect(passes[6].enabledSlot).toBe(7);
		expect(sample({ time: 1.879, slot: 7 })).toBe(0);
		expect(sample({ time: 1.88, slot: 7 })).toBe(1);
		expect(sample({ time: 1.92, slot: 8, channel: 7 })).toBe(0);
	});
});
