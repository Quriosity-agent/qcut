// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	digitalCameraGraph,
	digitalCameraSettings,
} from "../qcut-independent-effect/portrait-digital.js";
import { PORTRAIT_DIGITAL } from "../qcut-independent-effect/portrait-digital-presets.js";
import { faceExposureGraph } from "../qcut-independent-effect/face-exposure.js";
import { exposureMotion } from "../qcut-independent-effect/face-camera-time.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	matteOptions,
	requiresBodyCamera,
	requiresBodyPose,
} from "../qcut-independent-effect/vision-capture.js";

const portrait = { width: 480, height: 640 };
const defaults = [1, 0.8, 0.7, 1, 0.8];
const start = { seconds: 0, time: 0, duration: 3 };
function testStages() {
	const shaders = Array.from({ length: 18 }, (_, i) =>
		Buffer.from(`void main(){gl_FragColor=vec4(${i}.);}`)
	);
	shaders[6] = Buffer.from(
		"void main(){vec4 msk1=vec4(1.);gl_FragColor=vec4(msk1.a);}"
	);
	shaders[13] = Buffer.from(
		"uniform float intensity;void main(){gl_FragColor=vec4(intensity);}"
	);
	return shaders;
}

describe("digital portrait camera", () => {
	it("binds the package to a foreground matte without facial or pose tracking", () => {
		const [profile] = PORTRAIT_DIGITAL;
		expect(profile.effectId).toBe("7399493633394674996");
		expect(profile.packageHash).toBe("64dae88c88ec2a9057dbab47d2c2c5de");
		expect(profile.requiresMatte).toBe(true);
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait",
			short: 128,
		});
		expect(requiresBodyCamera({ profile })).toBe(false);
		expect(requiresBodyPose({ profile })).toBe(false);
		expect([
			profile.defaultValue,
			profile.secondaryDefault,
			...profile.extraControls.map(({ defaultValue }) => defaultValue),
		]).toEqual(defaults);
		expect(profile.shaders).toHaveLength(18);
		expect(profile.images.map(({ width, height }) => [width, height])).toEqual([
			[512, 512],
			[720, 720],
		]);
		for (const asset of [
			profile.script,
			profile.controller,
			...profile.images,
			...profile.shaders,
		]) {
			expect(asset.size).toBeGreaterThan(0);
			expect(asset.sha256).toMatch(/^[a-f0-9]{64}$/);
		}
	});
	it("distinguishes omitted events, explicit zeroes and partial adjustments", () => {
		const fresh = digitalCameraSettings({ ...portrait, values: [] });
		expect(fresh).toMatchObject({
			filter: 1,
			intensity: 0.3,
			softness: 0.1,
			blur: 0,
			light: 1,
			sharpness: 0,
		});
		expect(
			digitalCameraSettings({ ...portrait, values: [0, 0, 0, 0, 0] })
		).toMatchObject({
			filter: 0,
			intensity: 0,
			softness: 0,
			blur: 0,
			light: 0,
			sharpness: 0,
		});
		expect(
			digitalCameraSettings({
				...portrait,
				values: [undefined, 0.5, undefined, 0],
			})
		).toMatchObject({ filter: 0.85, light: 0, intensity: 0.3, sharpness: 0 });
		const settings = digitalCameraSettings({ ...portrait, values: defaults });
		expect(settings).toMatchObject({
			filter: 1.36,
			light: 0.5,
			sharpness: 5,
			inputScale: 1.5,
			preview: { width: 800, height: 1066 },
		});
		expect(settings.blur).toBeCloseTo(0.525);
		expect(settings.stepX).toBeCloseTo(1 / 720, 10);
		expect(settings.stepY).toBeCloseTo(1 / 960, 10);
	});
	it("separates the fixed highlight target, preview copy and glow grid", () => {
		const graph = digitalCameraGraph({
			...portrait,
			shaders: testStages(),
			values: defaults,
		});
		const p = graph.passes;
		expect(p).toHaveLength(19);
		expect(p[1]).toMatchObject({
			width: 720,
			height: 1280,
			uniforms: { inputWidth: 720, inputHeight: 960 },
		});
		expect(p[2]).toMatchObject({
			inputs: {
				inputImageTexture1: 1,
				inputImageTexture2: 2,
				inputImageTexture3: 0,
			},
			uniforms: { strength: 5, inputScale: 1.5 },
		});
		expect(p[6].inputs).toEqual({ inputTexture: 6, filterBgTexture: -2 });
		expect(p[6].source).not.toContain("msk1.a");
		expect(p[7]).toMatchObject({ width: 800, height: 1066 });
		expect(p[9].inputs).toEqual({ u_albedo: 9, u_Paper: -3 });
		expect(p[12]).toMatchObject({
			width: 283,
			height: 378,
			uniforms: { imageWidth: 405, imageHeight: 540, blurStep: [2, 0] },
		});
		expect(p[14].width).toBeUndefined();
		expect(p[14].inputs).toEqual({ inputImageTexture: 12, blurTexture: 14 });
		expect(p[14].source).toContain("qClock.x");
		expect(graph.timing(start).readFloatLE(14 * 32)).toBe(0.5);
		expect(p[16]).toMatchObject({
			width: 283,
			height: 378,
			uniforms: { imageWidth: 283, imageHeight: 378, blurStep: [0, 1] },
		});
		expect(p[18].inputs).toEqual({
			u_InputTex: 12,
			u_OutputTex: 18,
			u_MaskTex: -1,
		});
		expect(graph.timing({ ...start, time: 1.25, seconds: 1.25 })).toEqual(
			graph.timing(start)
		);
	});
	it("uses the landscape sharpening branch at square and truncates fractional dimensions", () => {
		const wide = digitalCameraSettings({
			width: 1920,
			height: 1080,
			values: defaults,
		});
		expect(wide).toMatchObject({
			sharpness: 3,
			inputScale: 1.5,
			detail: { inputWidth: 1280, inputHeight: 720 },
			preview: { width: 1422, height: 800 },
			blurSize: { width: 378, height: 212 },
		});
		const square = digitalCameraSettings({
			width: 1080,
			height: 1080,
			values: defaults,
		});
		expect(square).toMatchObject({
			sharpness: 3,
			preview: { width: 800, height: 800 },
			blurSize: { width: 378, height: 378 },
		});
		const hd = digitalCameraSettings({
			width: 1080,
			height: 1920,
			values: defaults,
		});
		expect(hd).toMatchObject({
			sharpness: 5,
			detail: { inputWidth: 720, inputHeight: 1280 },
			preview: { width: 800, height: 1422 },
			blurSize: { width: 212, height: 378 },
		});
	});
	it("rejects incomplete materials, invalid dimensions and bad controls", () => {
		expect(() =>
			digitalCameraGraph({
				...portrait,
				shaders: testStages().slice(1),
				values: defaults,
			})
		).toThrow(/Incomplete/);
		for (const width of [0, -1, 0.5, Number.NaN, Number.POSITIVE_INFINITY]) {
			expect(() =>
				digitalCameraSettings({ ...portrait, width, values: [] })
			).toThrow(RangeError);
		}
		for (const value of [-0.01, 1.1, Number.NaN, Number.POSITIVE_INFINITY]) {
			expect(() =>
				digitalCameraSettings({ ...portrait, values: [undefined, value] })
			).toThrow(RangeError);
		}
	});
});

describe("shared camera edge glow", () => {
	it("keeps zoom exposure on half-resolution targets with an animated light envelope", () => {
		const graph = layerGraph(portrait);
		const shaders = testStages().slice(0, 10);
		const masked = Buffer.from(
			"void main(){gl_FragColor=vec4(texture2D(maskTex,vUv).g);}"
		);
		shaders[1] = masked;
		shaders[9] = masked;
		const values = [0.5, 0.7, 0.7, 1 / 3];
		faceExposureGraph({ ...portrait, graph, values, coverage: 0, shaders });
		expect(graph.passes).toHaveLength(9);
		const p = graph.passes;
		expect(p[2]).toMatchObject({
			width: 240,
			height: 320,
			uniforms: { imageWidth: 240, imageHeight: 320, blurStep: [2, 0] },
		});
		expect(p[4]).toMatchObject({
			width: 240,
			height: 320,
			inputs: { inputImageTexture: 2, blurTexture: 4 },
		});
		expect(p[5]).toMatchObject({
			width: 240,
			height: 320,
			uniforms: { imageWidth: 168, imageHeight: 224, blurStep: [1, 0] },
		});
		expect(p[7].inputs).toEqual({ inputImageTexture: 2, maskTexture: 7 });
		for (const seconds of [0, 0.25, 2.4, 0.25]) {
			const timing = graph.timing({ ...start, time: seconds, seconds });
			expect(timing.readFloatLE(4 * 32)).toBeCloseTo(
				exposureMotion({ values, seconds }).light,
				6
			);
		}
	});
});
