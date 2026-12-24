// @vitest-environment node
import { describe, expect, it } from "vitest";
import { panelGraph } from "../qcut-independent-effect/layer-panels.js";

const keys = [0, 1, 2, 3].map(
	(index) =>
		"['LumiLayer_" +
		(1675 + index) +
		"-trs-blend#opacity#number']={{{0,0,1,1},{0,1},{{0},{" +
		(index + 1) * 20 +
		"}},{6417},{1}}}"
);
const quad = {
	kind: "color-quad",
	width: 3840,
	height: 2160,
	values: [],
	materials: Array.from({ length: 5 }, () => Buffer.from("varying vec2 v_p;")),
	animation: Buffer.from("local ae_keyframes = {" + keys.join(",") + "}"),
} as const;

function colorClock({ value, time = 1 }: { value?: number; time?: number }) {
	const graph = panelGraph({ ...quad, values: [0.5, value] });
	const packet = graph.timing({ time, seconds: time, duration: 3 });
	const slot = graph.passes.at(-2)?.clockSlot;
	if (slot === undefined) throw new Error("Missing quad color pass.");
	return Array.from({ length: 4 }, (_, i) =>
		packet.readFloatLE(slot * 32 + i * 4)
	);
}

describe("Lumi soft-light quadrants", () => {
	it("shares the blur and masks within the texture budget for 4K", () => {
		const { passes } = panelGraph(quad);
		const bytes = passes.reduce(
			(total, pass) =>
				total + 4 * (pass.width ?? quad.width) * (pass.height ?? quad.height),
			quad.width * quad.height * 4
		);
		expect(bytes).toBeLessThan(512 * 1024 * 1024);
		expect(passes.map((p) => p.uniforms.u_dir).filter(Boolean)).toEqual([
			[1, 0],
			[0, 1],
		]);
		expect(passes.at(-2)?.inputs).toEqual({ base: 7, shade: 6, image: 1 });
		expect(passes.at(-1)?.inputs).toEqual({ original: 0, rendered: 8 });
	});
	it("uses the shorter canvas edge for feather and distance", () => {
		const wide = panelGraph(quad);
		const tall = panelGraph({ ...quad, width: 1080, height: 1920 });
		expect(wide.passes[5].uniforms.u_screenSize).toEqual([1920, 1080]);
		expect(tall.passes[5].uniforms.u_screenSize).toEqual([1080, 1920]);
		expect(wide.passes[5].uniforms.u_distance).toBe(10);
		expect(tall.passes[5].uniforms.u_distance).toBe(5);
		expect(tall.passes[0].uniforms.u_radius).toBe((30 * 1080) / 512);
	});
	it("keeps independent tracks and clamps the additive filter slider", () => {
		const defaultColor = colorClock({});
		expect(defaultColor).toEqual(colorClock({ value: 0.5 }));
		expect(defaultColor).toEqual(
			Array.from(new Float32Array([0.2, 0.4, 0.6, 0.8]))
		);
		expect(colorClock({ value: 0 })).toEqual([0, 0, 0, 0]);
		expect(colorClock({ value: 1 })).toEqual([1, 1, 1, 1]);
		expect(colorClock({ time: 0.2 })).not.toEqual(defaultColor);
	});
	it("fails on a missing quadrant", () => {
		const animation = Buffer.from(
			"local ae_keyframes = {" + keys.slice(0, 3).join(",") + "}"
		);
		expect(() => panelGraph({ ...quad, animation })).toThrow();
	});
});
