// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	ccdBorder,
	lowCcdGraph,
} from "../qcut-independent-effect/seek-low-ccd.js";
import { SEEK_LOW_CCD_PRESETS } from "../qcut-independent-effect/seek-low-ccd-presets.js";

const size = { width: 480, height: 640 };
const shaders = Array.from({ length: 28 }, () => Buffer.from("void main(){}"));
const camera = { ...size, shaders, values: [0.35, 0.8, 0.05, 0.6, 1] };

describe("low resolution CCD", () => {
	it("pins the edge sequence and all five viewfinder aspect ratios", () => {
		const [vignette, borders] = SEEK_LOW_CCD_PRESETS[0].streams;
		expect(vignette.fps).toBe(16);
		expect(vignette.strips[0].frames).toBe(10);
		expect(borders.strips.map((strip) => strip.startIndex)).toEqual([
			2, 1, 3, 0, 4,
		]);
		for (const strip of borders.strips) {
			const frame = ccdBorder(strip);
			expect(frame.u_dst_border).toEqual(frame.u_src_border);
		}
		const [x, y] = ccdBorder({ width: 2000, height: 1000 }).u_dst_border;
		expect(x).toBeCloseTo((0.499 * 8) / 9);
		expect(y).toBe(0.499);
		expect(ccdBorder({ width: 1000, height: 2000 }).u_dst_border).toEqual([
			y,
			x,
			y,
			x,
		]);
	});
	it("retains distinct sensor, detail and screen grids", () => {
		const { passes } = lowCcdGraph(camera);
		expect(passes).toHaveLength(44);
		expect(passes[0]).toMatchObject({
			width: 348,
			height: 619,
			uniforms: { imageWidth: 720, imageHeight: 960 },
		});
		expect(passes[3].uniforms).toMatchObject({
			imageWidth: 720,
			imageHeight: 1280,
			uniAlpha: 0.65,
		});
		expect(passes[7].uniforms.amount).toBe(0.35);
		expect(passes[8].uniforms.lightNoise).toBe(23);
		expect(passes[9]).toMatchObject({ width: 360, height: 480 });
		expect(passes[11].uniforms).toMatchObject({
			imageWidth: 570,
			imageHeight: 1013,
		});
		expect(passes[12].uniforms.imageHeight).toBe(960);
		expect(passes[13].uniforms.u_angle1).toBe(90);
		expect(passes[15].uniforms.uniAlpha).toBe(0.3);
		const wide = lowCcdGraph({ ...camera, width: 1920, height: 1080 }).passes;
		expect(wide[13].uniforms.u_angle1).toBe(0);
		expect(wide[13].uniforms.u_screen_size).toEqual([1280, 720]);
	});
	it("extracts highlights before edge diffusion and overlays them after it", () => {
		const { passes } = lowCcdGraph(camera);
		expect(passes[27]).toMatchObject({
			width: 144,
			height: 192,
			inputs: { inputImageTexture: 16 },
			uniforms: { treshold1: 0.8 },
		});
		expect([30, 32, 34, 36].map((i) => passes[i].uniforms.blurVec)).toEqual([
			[1, 0],
			[0, 1],
			[1, 1],
			[-1, 1],
		]);
		expect(passes[41].inputs).toEqual({
			inputXX: 32,
			inputYY: 34,
			inputXY: 36,
			inputYX: 38,
			inputLight: 41,
			oriTex: 27,
		});
		expect(passes[42].inputs).toEqual({ u_base: 42, u_src1: -5 });
		expect(passes[43].inputs).toEqual({ original: 0, rendered: 43 });
	});
	it("keeps untouched material defaults distinct from zero and skips the inactive signal conversion", () => {
		const empty = lowCcdGraph({ ...camera, values: [] }).passes;
		expect(empty[7].uniforms.amount).toBe(1);
		expect(empty[12].uniforms.Alpha).toBe(0.6);
		expect(empty[15].uniforms.uniAlpha).toBe(1);
		const off = lowCcdGraph({ ...camera, values: [0, 0, 0, 0, 0] }).passes;
		expect(off).toHaveLength(41);
		expect(off[9].uniforms.Alpha).toBe(0);
		expect(off[12].uniforms.uniAlpha).toBe(0);
		expect(off[24].uniforms.treshold1).toBe(1);
		expect(off[39].uniforms.u_opacity1).toBe(0);
	});
	it("bounds downsampled dimensions and rejects missing materials", () => {
		const tiny = lowCcdGraph({ ...camera, width: 1, height: 1 }).passes;
		expect(tiny[27]).toMatchObject({ width: 1, height: 1 });
		expect(() => lowCcdGraph({ ...camera, shaders: shaders.slice(1) })).toThrow(
			/Incomplete/
		);
	});
});
