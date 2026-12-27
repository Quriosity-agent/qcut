import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	eraserResolution,
	eraseForeground,
} from "../qcut-independent-effect/portrait-eraser.js";
import {
	liftAnchor,
	paperVisibility,
} from "../qcut-independent-effect/portrait-lift.js";
import { PORTRAIT_ERASERS } from "../qcut-independent-effect/portrait-eraser-presets.js";
import {
	requiresBodyCamera,
	matteOptions,
} from "../qcut-independent-effect/vision-capture.js";

const faceAt = ({ x, y }: { x: number; y: number }) => ({
	points: Array.from({ length: 106 }, (_, index) => ({
		x,
		y: index === 16 ? y + 40 : y,
	})),
});

describe("Portrait clean plate", () => {
	it("uses the last background for exactly one frame of matte loss", () => {
		const bytes = new Uint8Array(2);
		const visibility = paperVisibility({
			readMask: () => ({ width: 2, height: 1, orientation: "top-left", bytes }),
		});
		const actual = [];
		for (const value of [0, 1, 255, 0, 0, 17, 0]) {
			bytes[1] = value;
			actual.push([visibility.foreground(), visibility.background()]);
		}
		expect(actual).toEqual([
			[false, false],
			[true, false],
			[true, true],
			[false, true],
			[false, false],
			[true, false],
			[false, true],
		]);
	});
	it("keeps the contour scans at canvas resolution and restores the final input", () => {
		const size = { width: 1080, height: 1920 };
		const graph = layerGraph(size);
		const shaders = Array.from({ length: 13 }, () =>
			Buffer.from("void main() { gl_FragData[0] = vec4(0.0); }")
		);
		const last = eraseForeground({
			...size,
			graph,
			shaders,
			quality: 0.1,
			stretch: 0.2,
		});
		expect(last).toBe(19);
		expect(graph.passes[0]).toMatchObject({
			width: 108,
			height: 192,
			inputs: { u_mattingTex: -1 },
		});
		expect(graph.passes[8]).toMatchObject({ width: 1, height: 1920 });
		expect(graph.passes[9]).toMatchObject({ width: 1080, height: 1 });
		expect(graph.passes[10]).toMatchObject({
			width: 216,
			height: 384,
			inputs: { u_stretchPos1: 9, u_stretchPos2: 10 },
		});
		expect(graph.passes.at(-1)).toMatchObject({
			...size,
			inputs: { u_inputRT: 0 },
			uniforms: { flag: 1 },
		});
	});
	it("truncates fractional texture dimensions and keeps tiny stages drawable", () => {
		expect(eraserResolution({ width: 377, height: 7, ratio: 0.1 })).toEqual({
			width: 37,
			height: 1,
		});
	});
	it("requests face tracking, foreground and the complete hand animation", () => {
		const profile = PORTRAIT_ERASERS.find((p) => p.layout === "paper");
		if (!profile) throw new Error("Missing lift profile.");
		expect(profile.effectId).toBe("7553115444320685322");
		expect(profile.streams[0].strips[0]).toMatchObject({
			frames: 70,
			startIndex: 30,
		});
		expect(requiresBodyCamera({ profile })).toBe(true);
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait-effect",
			short: 360,
		});
	});
	it("does not center on the first of two visible subjects", () => {
		const sample = faceAt({ x: 10, y: 70 });
		const anchor = liftAnchor({ width: 100, height: 100 });
		expect(anchor({ face: { ...sample, secondary: sample } })).toEqual([0, 0]);
	});
	it("follows upward and rightward movement by half, snaps back and reacquires across cuts", () => {
		const anchor = liftAnchor({ width: 100, height: 100 });
		expect(anchor({ face: faceAt({ x: 50, y: 90 }) })).toEqual([0, 0]);
		const moved = anchor({ face: faceAt({ x: 60, y: 85 }) });
		expect(moved[0]).toBeCloseTo(0.05);
		expect(moved[1]).toBeCloseTo(0.025);
		const held = anchor({ face: null });
		expect(held[0]).toBeCloseTo(0.075);
		expect(held[1]).toBeCloseTo(0.0375);
		expect(anchor({ face: faceAt({ x: 50, y: 90 }) })).toEqual([0, 0]);
		expect(anchor({ face: faceAt({ x: 90, y: 90 }) })[0]).toBeCloseTo(0.4);
	});
});
