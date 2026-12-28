import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { panelSlotCount } from "../qcut-independent-effect/effect-landmarks.js";
import { eyeMakeupGraph } from "../qcut-independent-effect/face-makeup.js";
import { FACE_BOOTHS } from "../qcut-independent-effect/face-booth-presets.js";
import {
	boothAssets,
	boothFinish,
	boothStreams,
} from "../qcut-independent-effect/face-booth.js";
import {
	faceSlots,
	vertexCount,
} from "../qcut-independent-effect/tint-surface.js";
import {
	mouthChoice,
	boothContour,
	boothPixels,
	boothDistortion,
} from "../qcut-independent-effect/face-booth-paint.js";

describe("Independent portrait booth", () => {
	it.each([
		"hearts",
		"kitten",
	] as const)("grades the input before makeup and attaches %s art after both warps", (layout) => {
		const triangle = {
			points: Buffer.alloc(48),
			indices: Buffer.from([0, 0, 1, 0, 2, 0]),
		};
		const { graph } = eyeMakeupGraph({
			width: 1080,
			height: 1920,
			values: [0.9, 0.6, 0.12, 0.75],
			assets: {
				art: FACE_BOOTHS[0].images,
				images: [],
				eye: triangle,
				mask: triangle,
				placement: undefined,
				booth: {
					layout,
					placements: [],
					pupil: { iris: triangle, mask: triangle },
					shaders: Array.from({ length: 9 }, () =>
						Buffer.from("void main(){gl_FragColor=vec4(1.);}")
					),
				},
				warp: {
					actions: new Float32Array(9),
					indices: new Uint16Array([0, 1, 2]),
					contour: triangle.indices,
					triples: new Uint16Array(3),
					heart: undefined,
					stretch: undefined,
					secondary: undefined,
				},
			},
		});
		const { passes } = graph;
		expect(passes[0].inputs).toEqual({ u_inputTexture: 0 });
		const grade = passes.findIndex(({ inputs }) => inputs.u_lut === -10);
		expect(grade).toBeGreaterThan(0);
		expect(passes[grade].uniforms).toMatchObject({
			LutIntensity: 0.75,
			SharpenIntensity: 0.6,
		});
		expect(passes[grade + 1].inputs).toMatchObject({
			base: grade + 1,
			art: -12,
		});
		const attachment = passes.length - 2;
		const start = attachment - 2 * panelSlotCount;
		for (let i = start; i < attachment; i++) {
			expect(passes[i].inputs).toEqual({
				original: i,
				surface: i < start + panelSlotCount ? -4 : -3,
			});
		}
		expect(passes[attachment].inputs.base).toBe(attachment);
		if (layout === "kitten") {
			expect(passes[attachment].vectorTracks).toMatchObject([
				{ count: 6 * panelSlotCount, width: 3 },
			]);
		}
		expect(passes[attachment + 1].inputs).toEqual({
			base: attachment + 1,
			bottomArt: -7,
			topArt: -8,
		});
	});

	it("attaches whiskers and bows to their own cameras and clears vacant slots", () => {
		const width = 480,
			height = 640;
		const graph = layerGraph({ width, height });
		const triangle = { points: Buffer.alloc(48), indices: Buffer.alloc(6) };
		const update = boothFinish({
			graph,
			width,
			height,
			source: 0,
			values: [],
			assets: {
				layout: "kitten",
				shaders: [],
				pupil: { iris: triangle, mask: triangle },
				placements: [
					{ space: "face", offset: [0, 0, 0], scale: [2, 2] },
					{ space: "face", offset: [0, 1, 0], scale: [2, 2] },
				],
			},
		});
		const left = {
			points: [],
			camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, -2, 0, -25],
		};
		const right = { ...left, camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, 2, 0, -25] };
		const stride = 2 * 9 * Float32Array.BYTES_PER_ELEMENT;
		const read = () =>
			graph
				.timing({ time: 0, seconds: 0, duration: 1 })
				.subarray(-panelSlotCount * stride);
		update({ sample: { ...left, peers: [right] } });
		const pair = read();
		expect(
			pair.subarray(0, stride).equals(pair.subarray(stride, 2 * stride))
		).toBe(false);
		update({ sample: right });
		const one = read();
		expect(
			one.subarray(0, stride).equals(pair.subarray(stride, 2 * stride))
		).toBe(true);
		expect(one.subarray(stride).some(Boolean)).toBe(false);
		update({ sample: null });
		expect(read().some(Boolean)).toBe(false);
	});
	it.each(
		FACE_BOOTHS
	)("selects linked border sequences for $name without changing the center layers", ({
		streams,
		booth,
	}) => {
		const landscape = boothStreams({ streams, width: 1920, height: 1080 });
		expect(landscape).toEqual([streams[0], streams[1], streams[4], streams[5]]);
		for (const width of [1080, 1920])
			expect(boothStreams({ streams, width, height: 1920 })).toEqual(
				streams.slice(0, 4)
			);
		if (!booth) throw new Error("No booth spec");
		expect(() => boothAssets({ spec: booth, files: [] })).toThrow(/materials/);
	});
	it("preserves unwarped UVs and scales geometry without changing the tracked surface", () => {
		const raw = Float32Array.of(0.7, 0.1, 0.25, 0.625);
		const buffer = Buffer.from(raw.buffer);
		const bypassed = boothContour({ buffer, distortion: 0 });
		expect(bypassed.readFloatLE(0)).toBe(-0.5);
		expect(bypassed.readFloatLE(4)).toBe(0.25);
		expect(boothContour({ buffer, distortion: 1 })).toBe(buffer);
		const scaled = boothContour({ buffer, distortion: 0.5 });
		expect(scaled.readFloatLE(0)).toBeCloseTo(0.1);
		expect(scaled.subarray(8)).toEqual(buffer.subarray(8));
		expect(buffer.readFloatLE(0)).toBeCloseTo(0.7);
		expect(() =>
			boothContour({ buffer: buffer.subarray(2), distortion: 0.5 })
		).toThrow();
	});
	it("adjusts every action's gain without mutating its neighbors or the profile", () => {
		const actions = Float32Array.from({ length: 18 }, (_, i) => i + 1);
		const adjusted = boothDistortion({ actions, distortion: 0.5 });
		expect([...adjusted]).toEqual([
			1, 2, 3, 4, 5, 6, 7, 8, 4.5, 10, 11, 12, 13, 14, 15, 16, 17, 9,
		]);
		expect(actions[17]).toBe(18);
	});
	it("preserves the LUT and lights when packing the eight makeup layers into a single atlas", () => {
		const images = Array.from({ length: 12 }, (_, i) => ({
			width: i === 2 ? 2 : 1,
			height: 1,
		}));
		const pixels = images.map(({ width }, index) =>
			Buffer.alloc(width * 4, index)
		);
		const result = boothPixels({ images, pixels });
		expect(result.textures).toEqual([
			images[0],
			{ width: 2, height: 8 },
			...images.slice(9),
		]);
		expect(result.pixels[0]).toBe(pixels[0]);
		expect(result.pixels[1].subarray(8, 16)).toEqual(pixels[2]);
		expect(result.pixels[4]).toBe(pixels[11]);
		expect(() =>
			boothPixels({ images, pixels: pixels.map(() => Buffer.alloc(1)) })
		).toThrow();
	});
	it("keeps each mouth state in its own hysteresis band", () => {
		const surface = Buffer.alloc(faceSlots * vertexCount * 8);
		surface.writeFloatLE(-1, 192 * 8);
		surface.writeFloatLE(0.2, 225 * 8);
		surface.writeFloatLE(1.2, 240 * 8);
		for (const previous of [true, false])
			expect(mouthChoice({ surface, previous, slot: 0 })).toBe(previous);
		expect(mouthChoice({ surface, previous: false, slot: 1 })).toBe(true);
		expect(() =>
			mouthChoice({ surface, previous: false, slot: faceSlots })
		).toThrow();
	});
});
