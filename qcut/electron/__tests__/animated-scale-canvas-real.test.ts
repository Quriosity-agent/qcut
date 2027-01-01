import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getFFmpegPath } from "../ffmpeg/paths";
import { buildScaleCanvasFilter } from "../ffmpeg/scale-canvas";

const ffmpeg = getFFmpegPath();
const canvas = buildScaleCanvasFilter({
	peakWidth: 24,
	peakHeight: 16,
	pulseAmplitude: 0,
});

describe.skipIf(!existsSync(ffmpeg))(
	"animated scale on a transparent canvas",
	() => {
		it.each([
			{ filter: "rotate=0:c=none", width: 24, alpha: 255 },
			{ filter: "transpose=clock", width: 16, alpha: 255 },
			{
				filter: "geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*0.5'",
				width: 24,
				alpha: 127,
			},
		])("keeps each frame centered through $filter", ({
			filter,
			width,
			alpha,
		}) => {
			const result = spawnSync(
				ffmpeg,
				[
					"-v",
					"error",
					"-filter_threads",
					"1",
					"-f",
					"lavfi",
					"-i",
					"color=red:s=24x16:r=4:d=1,format=rgba",
					"-vf",
					["scale=w='8+16*t':h='4+16*t':eval=frame", canvas, filter].join(","),
					"-frames:v",
					"3",
					"-threads:v",
					"1",
					"-pix_fmt",
					"rgba",
					"-f",
					"rawvideo",
					"-",
				],
				{ timeout: 20_000 }
			);
			expect(
				result.status,
				result.error?.message ?? result.stderr?.toString()
			).toBe(0);

			const pixels = 24 * 16;
			const height = pixels / width;
			expect(result.stdout.length).toBe(3 * pixels * 4);
			for (const frame of [0, 1, 2]) {
				const insetX = (width === 24 ? 8 : 6) - 2 * frame;
				const insetY = (width === 24 ? 6 : 8) - 2 * frame;
				const actual = result.stdout.subarray(
					frame * pixels * 4,
					(frame + 1) * pixels * 4
				);
				const expected = Buffer.alloc(pixels);
				for (let y = insetY; y < height - insetY; y++) {
					expected.fill(alpha, y * width + insetX, (y + 1) * width - insetX);
				}
				expect(actual.filter((_, index) => index % 4 === 3)).toEqual(expected);
			}
		}, 30_000);
	}
);
