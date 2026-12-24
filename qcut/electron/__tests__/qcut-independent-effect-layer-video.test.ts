// @vitest-environment node
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openVideoTexture } from "../qcut-independent-effect/video-texture.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";
import {
	hasAcceleratedLumiRenderer,
	lumiBinary,
} from "../qcut-independent-effect/lumi-host.js";
import { createPlateSampler } from "../qcut-independent-effect/plate-sampler.js";
import * as media from "../native-pipeline/filters/filter-lab-media.js";

function controlled() {
	const controller = new AbortController();
	const child = Object.assign(new EventEmitter(), {
		stdin: new PassThrough(),
		stdout: new PassThrough(),
		kill: vi.fn(() => child.emit("close", null)),
	});
	const start = vi.spyOn(media, "startFilterLabFfmpeg").mockReturnValue({
		process: child as unknown as ReturnType<
			typeof media.startFilterLabFfmpeg
		>["process"],
		completion: Promise.resolve(),
	});
	const options = {
		filename: "test.mp4",
		active: controller.signal,
		count: 3,
		frameBytes: 4,
		cacheBytes: 4,
	};
	return { controller, options, start, child };
}
afterEach(() => {
	vi.restoreAllMocks();
});
describe("streamed layer frames", () => {
	it("survives partial reads and a cached loop without desynchronizing the decoder", async () => {
		const { controller, options, child } = controlled();
		const clip = openVideoTexture(options);
		try {
			child.stdout.write(Buffer.of(1, 2));
			child.stdout.write(Buffer.of(3, 4, 5, 6, 7, 8, 9, 10, 11, 12));
			expect(await clip.read({ index: 0 })).toEqual(Buffer.of(1, 2, 3, 4));
			expect(await clip.read({ index: 1 })).toEqual(Buffer.of(5, 6, 7, 8));
			expect(await clip.read({ index: 0 })).toEqual(Buffer.of(1, 2, 3, 4));
			expect(await clip.read({ index: 2 })).toEqual(Buffer.of(9, 10, 11, 12));
			expect(() => clip.read({ index: 3 })).toThrow(RangeError);
		} finally {
			controller.abort();
			await clip.completion;
		}
		expect(child.kill).toHaveBeenCalledOnce();
		expect(() => clip.read({ index: 0 })).toThrow();
	});
	it("rejects malformed dimensions and cancelled work before spawning", () => {
		const { controller, options, start } = controlled();
		expect(() => openVideoTexture({ ...options, frameBytes: 1.5 })).toThrow();
		expect(() => openVideoTexture({ ...options, count: 0 })).toThrow();
		controller.abort();
		expect(() => openVideoTexture(options)).toThrow();
		expect(start).not.toHaveBeenCalled();
	});
	it("fails explicitly on a truncated final plane", async () => {
		const { controller, options, child } = controlled();
		const clip = openVideoTexture(options);
		child.stdout.end(Buffer.of(1, 2, 3));
		try {
			await expect(clip.read({ index: 0 })).rejects.toThrow(
				/end of video texture/
			);
		} finally {
			controller.abort();
			await clip.completion;
		}
	});
});
describe.skipIf(process.platform !== "darwin")("planar video textures", () => {
	it.each([
		{ packed: true, textureWidth: 12 },
		{ packed: false, textureWidth: 12 },
		{ packed: false, textureWidth: 700 },
		{ packed: false, textureWidth: 1000 },
	])("samples a $textureWidth-wide clip with packed alpha $packed", async ({
		packed,
		textureWidth,
	}) => {
		const height = textureWidth === 1000 ? 10 : 6,
			width = packed ? textureWidth / 2 : textureWidth;
		const yuv = Buffer.from(
			Array.from(
				{ length: textureWidth * height * 1.5 },
				(_, j) => 17 + ((17 * j) % 212)
			)
		);
		if (textureWidth === 1000) {
			yuv.fill(128);
			for (let i = 0; i < textureWidth * height; i++) yuv[i] = i % 2 ? 235 : 16;
		}
		const expected = createPlateSampler({
			width,
			height,
			textureWidth,
			textureHeight: height,
			packed,
		})({ yuv });
		const source = `#version 410 core
uniform sampler2D clip;
in vec2 vUv;
out vec4 pixel;
void main(){pixel=texture(clip,vec2(vUv.x,1.-vUv.y));}`;
		const signal = new AbortController().signal;
		const worker = openFrameWorker({
			width,
			height,
			signal,
			file: await lumiBinary(),
			material: {
				textures: [
					{ width: textureWidth, height, stream: true, yuv420p: true, packed },
				],
				passes: [{ source, inputs: { clip: -1 }, uniforms: {} }],
			},
			pixels: [],
			prepare: async ({ seconds }) =>
				seconds ? [Buffer.alloc(17)] : [Buffer.alloc(16), Buffer.of(1), yuv],
		});
		const input = Buffer.alloc(width * height * 4);
		try {
			const out = await worker.draw({ input, seconds: 0, duration: 1 });
			expect(
				Math.max(...Array.from(out, (v, j) => Math.abs(v - expected[j])))
			).toBeLessThanOrEqual(1);
			if (textureWidth === 1000 && process.arch === "arm64") {
				// With tight row strides these opposing high-contrast edges round the other way.
				expect(out[396 * 4]).toBe(102);
				expect(out[896 * 4]).toBe(229);
				// Apple's software rasterizer rounds the lower triangle at x=520, the GPU at x=521.
				const accelerated = await hasAcceleratedLumiRenderer();
				const bottom = (height - 1) * width;
				expect(out[520 * 4]).toBe(133);
				expect(out[521 * 4]).toBe(123);
				expect(out[(bottom + 520) * 4]).toBe(accelerated ? 133 : 134);
				expect(out[(bottom + 521) * 4]).toBe(accelerated ? 122 : 123);
			}
			expect(await worker.draw({ input, seconds: 0.5, duration: 1 })).toEqual(
				out
			);
		} finally {
			await worker.close();
		}
	}, 90000);
});
