import { describe, expect, it } from "vitest";
import { goldGlitter } from "../qcut-independent-effect/face-kira.js";
import { loveGlitter } from "../qcut-independent-effect/face-kira-love.js";
import { fishGlitter } from "../qcut-independent-effect/face-kira-fish.js";
import {
	kiraSurface,
	openKiraPoints,
} from "../qcut-independent-effect/face-kira-points.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { MASK_PROFILES } from "../qcut-independent-effect/face-mask-presets.js";
import { effectControls } from "../qcut-independent-effect/profiles.js";

function canvas({ width = 48, height = 32, fish = false } = {}) {
	const input = Buffer.alloc(width * height * 4);
	const scan = openKiraPoints({ width, height, fish });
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
	it("applies the fish-eye quota per band and rejects malformed input", () => {
		const { square, read } = canvas({ fish: true });
		for (let i = 0; i < 5; i++) square({ x: 3 + i * 6, y: 4, light: 150 });
		expect(read().count).toBe(8);
		expect(() => openKiraPoints({ width: 0, height: 1 })).toThrow(RangeError);
		const scan = openKiraPoints({ width: 480, height: 640 });
		expect(() => scan({ input: Buffer.alloc(4) })).toThrow(RangeError);
	});
});

describe("Kira materials", () => {
	for (const [layout, render] of [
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
