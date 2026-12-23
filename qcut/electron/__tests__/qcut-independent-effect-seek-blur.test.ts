// @vitest-environment node
import { describe, expect, it } from "vitest";
import { blurGraph, blurTiming } from "../qcut-independent-effect/seek-blur.js";
import { SEEK_BLUR_PRESETS } from "../qcut-independent-effect/seek-blur-presets.js";

describe.each(SEEK_BLUR_PRESETS)("multi-pass blur $kind", (profile) => {
	const { kind } = profile;
	const options = { kind, width: 320, height: 180, values: [] };
	const fragments = [profile.fragment, ...profile.stages].map(() =>
		Buffer.from("void main(){}")
	);
	it("pins every shader and texture", () => {
		for (const entry of [
			profile.fragment,
			...profile.stages,
			...profile.textures,
		]) {
			expect(entry.sha256).toMatch(/^[0-9a-f]{64}$/);
			expect(entry.size).toBeGreaterThan(0);
			expect(entry.file.split("/")).not.toContain("..");
		}
	});
	it("never samples a future pass or a missing texture", () => {
		const graph = blurGraph({ ...options, fragments });
		for (const [index, stage] of graph.entries()) {
			for (const input of Object.values(stage.inputs)) {
				expect(input).toBeLessThanOrEqual(index);
				expect(input).toBeGreaterThanOrEqual(-profile.textures.length);
			}
		}
		expect(graph.at(-1)?.width ?? 320).toBe(320);
		expect(graph.at(-1)?.height ?? 180).toBe(180);
	});
	it("rejects incomplete stages before worker setup", () => {
		expect(() =>
			blurGraph({ ...options, fragments: fragments.slice(1) })
		).toThrow(/Missing blur pass/);
	});
	it("is deterministic across reverse seeks and accepts zero sliders", () => {
		const values = [0, 0, 0, 0, 0, 0];
		const args = { kind, values, duration: 4, seconds: 0.125 };
		const first = blurTiming(args);
		expect(blurTiming({ ...args, seconds: 2 }).every(Number.isFinite)).toBe(
			true
		);
		expect(blurTiming(args)).toEqual(first);
	});
});
describe("blur controls", () => {
	it("holds the tail after the last full cross flash cycle", () => {
		const args = {
			kind: "cross-shake" as const,
			values: [0.2, 1, 1],
			duration: 3.5,
		};
		expect(blurTiming({ ...args, seconds: 2.5 })).toEqual([1, 1]);
		expect(blurTiming({ ...args, seconds: 3 })).toEqual([0, 0]);
	});

	it("holds the midnight blur before the overlay switches", () => {
		const frame = (seconds: number) =>
			blurTiming({ kind: "midnight", values: [], duration: 3, seconds });
		expect(frame(0.75)).toEqual([1.5, 0]);
		expect(frame(1)).toEqual([0, 0]);
		expect(frame(1.01)).toEqual([0, 1]);
	});
	it("uses integer 33% circle-of-confusion buffers and preserves the full-resolution resolve", () => {
		const graph = blurGraph({
			kind: "tilt-shift",
			width: 128,
			height: 72,
			values: [0, 0, 0.4, 0.5],
			fragments: Array(3).fill(Buffer.from("void main(){}")),
		});
		expect(graph[0].uniforms.u_cocSize).toEqual([42, 23]);
		expect(graph[1].uniforms.u_maxCoc).toBe(0);
		expect(graph[2].inputs).toEqual({
			u_src: 0,
			u_coc: 1,
			u_blur: 2,
			u_filter: -1,
		});
	});
	it("keeps the authored intermediate size through a landscape spin", () => {
		const graph = blurGraph({
			kind: "spin-focus",
			width: 128,
			height: 72,
			values: [],
			fragments: Array(5).fill(Buffer.from("void main(){}")),
		});
		expect(graph[3]).toMatchObject({ width: 429, height: 762 });
		expect(
			blurTiming({
				kind: "spin-focus",
				values: [1, 1],
				seconds: 1,
				duration: 4,
			})[0]
		).toBe(2);
		expect(
			blurTiming({
				kind: "spin-focus",
				values: [1, 1],
				seconds: 3,
				duration: 4,
			})[0]
		).toBe(0);
	});
	it("clips the blue scanner independently from its boundary", () => {
		expect(
			blurTiming({ kind: "blue-line", values: [1], seconds: 4, duration: 5 })
		).toEqual([1, -0.02]);
	});
});
