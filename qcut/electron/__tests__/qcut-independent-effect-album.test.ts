// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	albumGraph,
	focusRadius,
	hitLayout,
	isAlbum,
	seagullAspect,
	type AlbumKind,
} from "../qcut-independent-effect/seek-album.js";
import { SEEK_ALBUM_PRESETS } from "../qcut-independent-effect/seek-album-presets.js";
import { streamIndex } from "../qcut-independent-effect/seek-stream.js";

function graph({
	kind,
	values = [],
	width = 1920,
	height = 1080,
}: {
	kind: AlbumKind;
	values?: number[];
	width?: number;
	height?: number;
}) {
	const preset = SEEK_ALBUM_PRESETS.find((p) => p.kind === kind);
	if (!preset) throw new Error("Missing album preset.");
	return albumGraph({
		width,
		height,
		kind,
		values,
		fragments: [preset.fragment, ...preset.stages].map(() =>
			Buffer.from(
				"varying vec2 sucaiUV; varying highp vec2 blurCoordinates[9]; uniform vec2 direction; uniform float timer; void main(){ vec2 uv=blurCoordinates[8]; }"
			)
		),
	});
}

describe("independent Seek photo sequences", () => {
	it.each(
		SEEK_ALBUM_PRESETS
	)("binds $name using prior layers and verified strips", ({
		kind,
		streams,
		textures,
	}) => {
		expect(isAlbum(kind)).toBe(true);
		const { passes } = graph({ kind });
		for (const [index, { inputs }] of passes.entries()) {
			for (const slot of Object.values(inputs)) {
				expect(Number.isInteger(slot)).toBe(true);
				expect(slot).toBeLessThanOrEqual(index);
				expect(slot).toBeGreaterThanOrEqual(
					-(kind === "seagull-camera" ? 3 : textures.length) - streams.length
				);
			}
		}
		for (const stream of streams) {
			const { frames, sha256 } = stream.strips[0];
			expect(sha256).toMatch(/^[a-f0-9]{64}$/);
			if ("hold" in stream && stream.hold) {
				expect(
					streamIndex({ fps: stream.fps, frames, seconds: 60, hold: true })
				).toBe(frames - 1);
			}
		}
	});
	it("uses independent focus timing and holds the final frame", () => {
		expect(focusRadius({ seconds: 0 })).toBe(0);
		expect(focusRadius({ seconds: 10 / 30 })).toBeCloseTo(1.2);
		expect(focusRadius({ seconds: 66 / 30 })).toBeCloseTo(1.8);
		expect(focusRadius({ seconds: 91 / 30 })).toBe(0);
		const kind = "backlight-focus";
		const idle = graph({ kind });
		expect(idle.clock({ seconds: 0.5 })).toEqual([1, 0]);
		const moved = graph({ kind, values: [0, 0, 1] });
		expect(moved.streamSpeed).toBe(0.5);
		expect(moved.clock({ seconds: 5 })[1]).toBeGreaterThan(0);
		expect(moved.clock({ seconds: 7 })).toEqual([3.5, 0]);
		expect(moved.passes[3].source).not.toContain("blurCoordinates");
		expect(moved.passes[5].sourceAlpha).toBe(true);
	});
	it("samples the hit shake in microseconds and restarts on a reverse seek", () => {
		const { clock, passes } = graph({ kind: "bullet-hit" });
		expect(passes[0]).toMatchObject({
			width: 720,
			height: 1280,
			sourceAlpha: true,
		});
		expect(passes[1].width).toBeUndefined();
		expect(clock({ seconds: 1 / 3 })).toEqual([0, 0]);
		expect(clock({ seconds: 1 / 3 + 0.000001 })).toEqual([-0.016, -0.016]);
		expect(clock({ seconds: 1 })).toEqual([-0.016, -0.016]);
		expect(clock({ seconds: 1.1 })).toEqual([0, 0]);
		expect(clock({ seconds: 1 / 3 })).toEqual([0, 0]);
		expect(passes.slice(2, 4).map((p) => p.inputs._MainTex)).toEqual([-2, -3]);
		expect(passes[4].inputs).toMatchObject({
			inputImageTexture: 1,
			u_albedo: 4,
		});
		const [impact, bar] = hitLayout({ width: 720, height: 1280 });
		expect(impact[1]).toBeCloseTo(0.17);
		expect(bar[1]).toBeCloseTo(0.9475);
	});
	it("keeps the bubbles' unsent controls distinct from explicit zero", () => {
		const kind = "summer-bubbles";
		const idle = graph({ kind });
		expect(idle.passes[0]).toMatchObject({
			width: 2400,
			height: 1350,
			uniforms: { intensity: 0 },
		});
		expect(idle.passes[3].uniforms.alpha).toBe(1);
		const moved = graph({ kind, values: [0, 0, 0, 0] });
		expect(moved.passes[3].uniforms.alpha).toBe(0);
		expect(moved.passes[4].uniforms).toMatchObject({
			lightNoise: 1,
			darkNoise: 1,
		});
		expect(moved.passes[5].uniforms.alphaFactor).toBe(0);
		expect(moved.streamSpeed).toBe(0.5);
		expect(moved.passes[6].inputs).toEqual({ original: 0, rendered: 6 });
	});
	it("uses one selected border with the camera's fixed sampling grid", () => {
		expect(
			[1, 0.75, 4 / 3, 9 / 16, 16 / 9, 2.35].map((width) =>
				seagullAspect({ width, height: 1 })
			)
		).toEqual([0, 1, 2, 3, 4, 5]);
		const { passes } = graph({
			kind: "seagull-camera",
			values: [0.5, 0, 0, 1],
		});
		expect(passes[1].uniforms).toMatchObject({
			imageWidth: 720,
			imageHeight: 1280,
			blurStep: [2, 0],
		});
		expect(passes[4].uniforms.sharpness).toBe(0);
		expect(passes[5].inputs.bk).toBe(-3);
		expect(passes[6].inputs._MainTex).toBe(-4);
		expect(passes[6].uniforms.leftupScale).toBe(0.5);
		expect(passes[7].uniforms.alphaFactor).toBe(0);
	});
});
