import { butterflyGlitter } from "../qcut-independent-effect/face-kira-butterfly.js";
import {
	bubbleGlitter,
	bubbleGrid,
} from "../qcut-independent-effect/face-kira-bubble.js";
import { describe, expect, it } from "vitest";
import { goldGlitter, kiraBlur } from "../qcut-independent-effect/face-kira.js";
import { loveGlitter } from "../qcut-independent-effect/face-kira-love.js";
import {
	fishGlitter,
	fishLensClock,
} from "../qcut-independent-effect/face-kira-fish.js";
import {
	kiraSurface,
	openKiraPoints,
} from "../qcut-independent-effect/face-kira-points.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { MASK_PROFILES } from "../qcut-independent-effect/face-mask-presets.js";
import { effectControls } from "../qcut-independent-effect/profiles.js";

function canvas({
	width = 48,
	height = 32,
	pattern,
}: {
	width?: number;
	height?: number;
	pattern?: Parameters<typeof openKiraPoints>[0]["pattern"];
} = {}) {
	const input = Buffer.alloc(width * height * 4);
	const scan = openKiraPoints({ width, height, pattern });
	function square({
		x,
		y,
		light,
		side = 3,
	}: {
		x: number;
		y: number;
		light: number;
		side?: number;
	}) {
		for (let row = y; row < y + side; row++) {
			const start = (row * width + x) * 4;
			input.fill(light, start, start + side * 4);
		}
	}
	return { input, square, read: () => scan({ input }) };
}

describe("Kira point atlas", () => {
	it("orders external contours within each inclusive brightness group and suppresses holes", () => {
		const { square, read, input } = canvas();
		square({ x: 4, y: 4, light: 180, side: 11 });
		square({ x: 5, y: 5, light: 0, side: 9 });
		square({ x: 8, y: 8, light: 255 });
		square({ x: 21, y: 20, light: 255 });
		square({ x: 36, y: 4, light: 138 });
		square({ x: 40, y: 14, light: 179 });
		const { bytes, count } = read();
		expect(count).toBe(4);
		expect(bytes.length).toBe(kiraSurface.width * kiraSurface.height * 4);
		const coords = Array.from({ length: count }, (_, j) => {
			const i = j * 8;
			return [
				Math.round((bytes[i] / 255 + bytes[i + 1] / 65025) * 48),
				Math.round((1 - bytes[i + 2] / 255 - bytes[i + 3] / 65025) * 32),
			];
		});
		expect(coords).toEqual([
			[9, 9],
			[22, 21],
			[37, 5],
			[37, 5],
		]);
		input.fill(0);
		expect(read().count).toBe(0);
		expect(bytes.every((value) => value === 0)).toBe(true);
	});
	it("rejects zero-area or oversized contours and caps the packed stream", () => {
		const { square, read } = canvas({ width: 300, height: 300 });
		square({ x: 1, y: 1, light: 255, side: 52 });
		square({ x: 60, y: 60, light: 255, side: 1 });
		expect(read().count).toBe(0);
		for (let y = 54; y < 298; y += 3) {
			for (let x = 1; x < 298; x += 3) square({ x, y, light: 240, side: 2 });
		}
		expect(read().count).toBe(4096);
	});
	it("keeps half of each angel brightness band independently, including the shared endpoints", () => {
		const { square, read } = canvas({ pattern: "angel" });
		for (const [index, light] of [
			100, 135, 150, 170, 200, 215, 255,
		].entries()) {
			square({ x: 2 + index * 6, y: 5, light, side: (index % 3) + 2 });
		}
		const { bytes, count } = read();
		expect(count).toBe(3);
		for (const index of [0, 1, 2]) {
			expect(bytes[index * 8 + 6]).toBe(255);
			expect(bytes[index * 8 + 7]).toBe(0);
		}
		expect(bytes.subarray(24).every((v) => v === 0)).toBe(true);
	});
	it("applies the fish-eye quota per band and rejects malformed input", () => {
		const { square, read } = canvas({ pattern: "fish" });
		for (let i = 0; i < 5; i++) square({ x: 3 + i * 6, y: 4, light: 150 });
		expect(read().count).toBe(8);
		expect(() => openKiraPoints({ width: 0, height: 1 })).toThrow(RangeError);
		const scan = openKiraPoints({ width: 480, height: 640 });
		expect(() => scan({ input: Buffer.alloc(4) })).toThrow(RangeError);
	});
});

describe("Kira materials", () => {
	it.each([
		"srcTex",
		"inputImageTexture",
	] as const)("threads a two-radius blur through %s with odd frame sizes", (sampler) => {
		const graph = layerGraph({ width: 481, height: 641 });
		const result = kiraBlur({
			graph,
			plate: 0,
			range: 1.5,
			grid: { width: 241, height: 321 },
			step: { recScreenWidth: 2 / 481, recScreenHight: 2 / 641 },
			sampler,
			kernel: { source: "void main(){}", vertex: "void main(){}" },
		});
		expect(result).toBe(4);
		expect(graph.passes).toHaveLength(4);
		for (const [index, stage] of graph.passes.entries()) {
			expect(stage.inputs).toEqual({ [sampler]: index });
			expect([stage.width, stage.height]).toEqual([241, 321]);
			expect(stage.uniforms).toMatchObject({
				blurRange: index < 2 ? 3 : 1.5,
				recScreenWidth: index % 2 === 0 ? 2 / 481 : 0,
				recScreenHight: index % 2 === 0 ? 0 : 2 / 641,
			});
		}
	});
	for (const [layout, render] of [
		["kira-butterfly", butterflyGlitter],
		["kira-fish", fishGlitter],
		["kira-gold", goldGlitter],
		["kira-love", loveGlitter],
	] as const) {
		it(`binds ${layout} to the shared atlas before optional streams`, () => {
			const profile = MASK_PROFILES.find((p) => p.layout === layout);
			if (!profile) throw new Error("Missing sparkle profile.");
			const graph = layerGraph({ width: 480, height: 640 });
			const controls = effectControls({ profile }).map((p) => p.defaultValue);
			const scene = {
				width: 480,
				height: 640,
				graph,
				controls,
				geometry: { points: Buffer.alloc(48), indices: Buffer.alloc(6) },
				active: () => 160,
				current: () => ({
					points: [
						{ x: 0, y: 0 },
						{ x: 200, y: 220 },
					],
				}),
				shaders: profile.shaders.map(() => Buffer.from("void main(){}")),
			};
			expect(() => render({ ...scene, shaders: [] })).toThrow(/Incomplete/);
			render(scene);
			const particles = graph.passes.find((p) => p.depthClear === "particles");
			expect(particles?.mesh?.instances).toBe(4096);
			expect(particles?.inputs.u_KiraTexture).toBe(-3 - profile.images.length);
			const timing = ({ seconds }: { seconds: number }) =>
				graph.timing({ time: seconds, seconds, duration: 4 });
			expect(
				timing({ seconds: 1 }).readFloatLE((particles?.clockSlot ?? 0) * 32)
			).toBe(160);
			const final = graph.passes.at(-1);
			if (layout === "kira-butterfly") {
				expect(final?.inputs._MainTex).toBe(-10);
				expect(final?.uniforms.size).toEqual([0.75, 1]);
				expect(particles?.source).toContain("weight_kira<=.0005");
				expect(particles?.uniforms.numberIntensity).toBeCloseTo(0.7);
				expect(profile.streams[0]).toMatchObject({
					fps: 30,
					strips: [{ frames: 21, digits: 3, startIndex: 0 }],
				});
				const grain = graph.passes.find((p) => p.inputs.grain_texture === -6);
				expect(grain?.uniforms).toMatchObject({
					random_x1: 0.17,
					random_y1: 0.56,
				});
			}
			if (layout === "kira-gold") {
				expect(final?.inputs.u_src0).toBe(-10);
				expect(final?.uniforms.u_angle).toBe(90);
				expect(profile.streams[0]).toMatchObject({
					fps: 16,
					strips: [{ frames: 10 }],
				});
			}
			if (layout === "kira-love") {
				expect(particles?.uniforms.numberIntensity).toBeCloseTo(0.64);
				expect(particles?.uniforms.Rotation).toBeCloseTo(21.6);
			}
			if (layout === "kira-fish") {
				const grade = graph.passes.find(
					(p) => p.inputs.inputImageTexture2 === -8
				);
				const offset = (grade?.clockSlot ?? 0) * 32;
				expect(timing({ seconds: 1.5 }).readFloatLE(offset)).toBeCloseTo(
					-1.5 / 0.8075
				);
				expect(timing({ seconds: 2.5 }).readFloatLE(offset)).toBeCloseTo(0);
			}
		});
	}
});

describe("face-triggered fisheye", () => {
	it("captures the first face above seven percent, holds through loss and retriggers only after three seconds", () => {
		const lens = fishLensClock({ circleSize: 0.8 });
		expect(lens({ seconds: 0, area: 0.07 })).toBeCloseTo(0);
		expect(lens({ seconds: 0.25, area: 0.070004339 })).toBeCloseTo(0);
		expect(lens({ seconds: 0.75, area: 0 })).toBeCloseTo(-1.5 / 0.8);
		expect(lens({ seconds: 3.25, area: 0.3 })).toBeCloseTo(0);
		expect(lens({ seconds: 3.5, area: 0.4 })).toBeCloseTo(0);
		expect(lens({ seconds: 4, area: 0 })).toBeCloseTo(-1.5 / 0.8);
		expect(lens({ seconds: 0.5, area: 0.3 })).toBeCloseTo(-0.75 / 0.8);
		expect(lens({ seconds: 1.5, area: 0.5 })).toBeCloseTo(0);
	});
});
describe("bubble grid", () => {
	it("uses a deterministic jittered grid with four corners per visible cell", () => {
		const grid = bubbleGrid();
		const cells = grid.points.byteLength / 64;
		expect(cells).toBeGreaterThan(2900);
		expect(cells).toBeLessThan(55 * 55);
		expect(grid.indices.byteLength).toBe(cells * 12);
		expect(grid.points.equals(bubbleGrid().points)).toBe(true);
	});
	function scene() {
		const profile = MASK_PROFILES.find((p) => p.layout === "bubble-grid");
		if (!profile) throw new Error("Missing bubble profile.");
		const graph = layerGraph({ width: 480, height: 640 });
		const feedback = bubbleGlitter({
			width: 480,
			height: 640,
			graph,
			frameRate: 4,
			geometry: { points: Buffer.alloc(48), indices: Buffer.alloc(6) },
			shaders: profile.shaders.map(() => Buffer.from("void main(){}")),
			controls: effectControls({ profile }).map((p) => p.defaultValue),
		});
		return { graph, feedback };
	}
	it("keeps the authored minimum span and fades at the end of an extended clip", () => {
		const { graph } = scene();
		const output = graph.passes.find(
			(p) => p.inputs.kira2Texture !== undefined
		);
		if (!output) throw new Error("Missing bubble composite.");
		const offset = output.clockSlot * 32;
		for (const [duration, seconds, progress, total] of [
			[2, 1.4, 0.5, 8],
			[4, 3, 0.25, 8],
			[4, 3.75, 0.0625, 8],
			[12, 11, 1 / 12, 12],
			[12, 13, 0, 12],
		]) {
			const data = graph.timing({ seconds, duration, time: seconds });
			expect(data.readFloatLE(offset)).toBeCloseTo(progress);
			expect(data.readFloatLE(offset + 4)).toBeCloseTo(total);
		}
	});
	it("resets feedback on non-adjacent frames and preserves the live camera plane", () => {
		const { graph, feedback } = scene();
		expect(
			graph.passes.find((p) => p.inputs.kiraTexture1)?.inputs
		).toMatchObject({
			kiraTexture1: -4,
			kiraTexture2: -6,
			kiraTexture3: -5,
		});
		const stage = graph.passes[feedback.history[0].source - 1];
		expect(stage.uniforms.framemerge_rate).toBeCloseTo(0.8245);
		expect(stage.history?.lastKiraTex).toEqual({ cache: 0, age: 1 });
		const timeline = [0, 0.25, 0.25, 1.75].map((seconds) => {
			const frame = { seconds, duration: 2 };
			return [
				feedback.advance(frame),
				graph
					.timing({ ...frame, time: seconds })
					.readFloatLE(stage.clockSlot * 32),
			];
		});
		expect(timeline).toEqual([
			[0, 0],
			[2, 1],
			[1, 1],
			[0, 0],
		]);
	});
});
