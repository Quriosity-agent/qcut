// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	fanTime,
	portraitCloneGraph,
} from "../qcut-independent-effect/portrait-clone.js";
import { lowerAnchor } from "../qcut-independent-effect/portrait-radial.js";
import { PORTRAIT_CLONES } from "../qcut-independent-effect/portrait-clone-presets.js";

function bottomRow({ x }: { x: number }) {
	const points = Array<number>(20).fill(0);
	for (const [idx, y] of [11, 9, 1].entries()) {
		points[2 + 8 * idx] = idx === 1 ? 100 : x;
		points[3 + 8 * idx] = y;
	}
	return { points, minX: x, maxX: 100, minY: 1, maxY: 11 };
}

describe("tracked portrait copies", () => {
	it("keeps normalized row ties out of the radial pivot and damps movement", () => {
		const size = { width: 128, height: 224 };
		const first = lowerAnchor({ ...size, subject: bottomRow({ x: 32 }) });
		expect(first).toEqual([0.25, Math.fround(1 - 11 / 224)]);
		const next = lowerAnchor({
			...size,
			subject: bottomRow({ x: 64 }),
			previous: first,
		});
		expect(next[0]).toBe(Math.fround(0.325));
		const fallback = lowerAnchor({ ...size, previous: next });
		expect(fallback[0]).toBe(0.5);
		expect(fallback[1]).toBeCloseTo(33 / 1350, 7);
	});
	it("opens, zooms, then retracts on the authored clock", () => {
		const at = ({ seconds }: { seconds: number }) =>
			fanTime({ seconds, speed: 0.5 });
		expect(at({ seconds: 0 })).toEqual({ progress: 0, zoom: 0 });
		expect(at({ seconds: 0.18 }).progress).toBeCloseTo(0.5, 6);
		expect(at({ seconds: 0.4185 }).progress).toBe(1);
		expect(at({ seconds: 0.4185 }).zoom).toBeCloseTo(0.5, 6);
		const release = at({ seconds: 0.657 });
		expect(release.progress).toBeCloseTo(0.5, 6);
		expect(release.zoom).toBeCloseTo(0.5, 6);
		expect(at({ seconds: 0.837001 }).progress).toBeLessThan(0.001);
	});
	it("retains slider precision when long clips land on integer blur taps", () => {
		const phase = fanTime({ seconds: 297 / 24, speed: 0.55 });
		expect(phase.progress).toBeCloseTo(0.29999970942736, 10);
		expect(Math.floor((1 - phase.progress) * 50)).toBe(35);
		const later = fanTime({ seconds: 1188 / 24, speed: 0.55 });
		expect(later.zoom).toBeCloseTo(0.61538107085, 8);
	});
	it("clears fan history on reverse seeks and writes the same phase to each pass", () => {
		const profile = PORTRAIT_CLONES.find((item) => item.layout === "fan")!;
		const source = Buffer.from("void main(){gl_FragColor=vec4(0.);}");
		const graph = portraitCloneGraph({
			profile,
			width: 640,
			height: 480,
			maskWidth: 8,
			maskHeight: 4,
			shaders: [source, source, source],
			values: [0.3, 0.62, 0.4, 0.5],
			script: Buffer.alloc(0),
		});
		const render = ({ seconds, col }: { seconds: number; col: number }) => {
			const bytes = new Uint8Array(32);
			bytes[8 + col] = 255;
			const frame = { seconds, duration: 3, time: seconds };
			graph.update({ ...frame, bytes });
			const timing = graph.timing(frame);
			return graph.passes.map((pass) =>
				timing.readFloatLE(32 * pass.clockSlot)
			);
		};
		const first = render({ seconds: 0, col: 2 });
		expect(first).toEqual([0.25, 50, 1]);
		const moving = render({ seconds: 0.4185, col: 7 });
		expect(moving[0]).toBeLessThan(0.26);
		expect(moving[1]).toBe(0);
		expect(moving[2]).toBeCloseTo(1.25, 5);
		expect(render({ seconds: 0, col: 7 })).toEqual([0.875, 50, 1]);
	});
	it("pins the capture size, controls and material passes independently", () => {
		const layouts = PORTRAIT_CLONES.map((p) => [
			p.layout,
			p.short,
			p.shaders.length,
			p.extraControls.length + 2,
		]);
		expect(layouts).toEqual(
			expect.arrayContaining([
				["slide", 128, 4, 5],
				["fan", 360, 3, 5],
				["radial", 128, 3, 6],
			])
		);
	});
});
