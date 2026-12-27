// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	cameraCube,
	cameraSkinBackend,
	cameraSkinOptions,
	cameraSkinLayout,
	usesCameraSkin,
} from "../qcut-independent-effect/camera-skin.js";
import { PORTRAIT_BETAMAX } from "../qcut-independent-effect/portrait-betamax-presets.js";
import { PORTRAIT_NINETIES } from "../qcut-independent-effect/portrait-nineties-presets.js";
import {
	ninetiesGraph,
	ninetiesControls,
} from "../qcut-independent-effect/portrait-nineties.js";
import { updatePortraitMask } from "../qcut-independent-effect/portrait-cutout.js";
import { PORTRAIT_C300 } from "../qcut-independent-effect/portrait-c300-presets.js";
import { PORTRAIT_VHS } from "../qcut-independent-effect/portrait-vhs-presets.js";
import {
	c300Controls,
	c300Graph,
} from "../qcut-independent-effect/portrait-c300.js";
import {
	vhsCameraGraph,
	tapeDropout,
} from "../qcut-independent-effect/portrait-vhs.js";
import { vhsClock } from "../qcut-independent-effect/vhs-clock.js";

const size = { width: 480, height: 640 };
const portrait = { width: 1080, height: 1920 };
const wide = { width: 1920, height: 1080 };
const clock = { ...portrait, speed: 0.33, frameRate: 24 };
const shaders = Array.from({ length: 22 }, () => Buffer.from("void main(){}"));
const vhs = {
	...size,
	frameRate: 4,
	shaders,
	values: [0.4, 0.5, 1, 1, 0.5, 0.33],
};
const c300 = {
	...size,
	shaders: shaders.slice(0, 17),
	values: [0.8, 0.4, 0.2, 0.3, 0.55],
};

describe("camera skin grading", () => {
	it("refuses a host skin backend and selects the requested independent worker", () => {
		const resolve = ({ backend }: { backend: string }) =>
			cameraSkinBackend({
				environment: { QCUT_FILTER_SKIN_BACKEND: backend },
			});
		expect(resolve({ backend: "jianying-local" })).toBeUndefined();
		expect(resolve({ backend: "independent" })).toBe("cpu");
		expect(resolve({ backend: "independent-coreml" })).toBe("coreml");
	});
	it("uses the common 360 blit and restricts top-down inference to Core ML", () => {
		const options = ({ backend }: { backend: string }) =>
			cameraSkinOptions({
				environment: { QCUT_FILTER_SKIN_BACKEND: backend },
			});
		expect(() => options({ backend: "jianying-local" })).toThrow(/unavailable/);
		expect(options({ backend: "independent" })).toEqual({
			backend: "cpu",
			short: 360,
			swing: false,
		});
		expect(options({ backend: "independent-coreml" })).toEqual({
			backend: "coreml",
			short: 360,
			swing: true,
		});
	});
	it("selects skin segmentation only for cameras using a skin mask", () => {
		for (const profile of [
			...PORTRAIT_C300,
			...PORTRAIT_BETAMAX,
			...PORTRAIT_NINETIES,
			...PORTRAIT_VHS,
		]) {
			expect(profile.requiresMatte).toBe(true);
			expect(usesCameraSkin(profile)).toBe(true);
		}
		expect(usesCameraSkin({ kind: "portrait-digital" })).toBe(false);
	});
	it("flips bottom-up coverage without mutating the original plane", () => {
		const bytes = Uint8Array.of(0, 128, 42, 255);
		const expanded = new Uint32Array(4);
		const first = [0, 0x80808080],
			last = [0x2a2a2a2a, 0xffffffff];
		updatePortraitMask({ bytes, expanded, bottomUpStride: 2 });
		expect([...expanded]).toEqual([...last, ...first]);
		updatePortraitMask({ bytes, expanded });
		expect([...expanded]).toEqual([...first, ...last]);
		for (const bottomUpStride of [-1, 0, 1.5, 3])
			expect(() =>
				updatePortraitMask({ bytes, expanded, bottomUpStride })
			).toThrow(/stride/);
	});
	it("aligns the skin input after the 360 by 640 blit and keeps the orientation", () => {
		expect(cameraSkinLayout(size)).toMatchObject({
			input: size,
			mask: { width: 128, height: 176 },
		});
		expect(cameraSkinLayout(portrait).mask).toEqual({
			width: 128,
			height: 224,
		});
		expect(cameraSkinLayout(wide).mask).toEqual({ width: 224, height: 128 });
		expect(cameraSkinLayout({ width: 1024, height: 1024 }).mask).toEqual({
			width: 128,
			height: 128,
		});
		expect(cameraSkinLayout({ width: 4096, height: 240 }).mask).toEqual({
			width: 256,
			height: 128,
		});
	});
	it("orders Adobe color rows for a floating-point cube and rejects truncated data", () => {
		const rows = Array.from({ length: 8 }, (_, index) =>
			[index >> 2, (index >> 1) & 1, index & 1].map((x) => x * 4095).join(" ")
		);
		const text = ["0 1023", ...rows].join("\n");
		const { texture, pixels } = cameraCube({ bytes: Buffer.from(text) });
		expect(texture).toEqual({ width: 2, height: 2, rgbCube: true });
		expect(pixels.length).toBe(8 * 3 * 4);
		expect([0, 4, 8].map((offset) => pixels.readFloatLE(12 + offset))).toEqual([
			1, 0, 0,
		]);
		expect(() => cameraCube({ bytes: Buffer.from("0 1023\n0 0 0") })).toThrow(
			/Incomplete/
		);
	});
});

describe("VHS camera", () => {
	it("holds dropout values until a tick and advances the strip after the update", () => {
		const at = vhsClock(clock);
		expect(at({ seconds: 0 })).toMatchObject({
			time: 0.2,
			index: 0,
			width: 385,
			height: 685,
		});
		expect(at({ seconds: 1 / 24 })).toMatchObject({
			time: 0.2,
			index: 1,
			width: 915,
			height: 1627,
		});
		const next = at({ seconds: 2 / 24 });
		expect(next).toMatchObject({
			time: 0.283333,
			index: 1,
			width: 881,
			height: 1567,
		});
		expect(next.alpha).toBeCloseTo(0.837595, 5);
		expect(at({ seconds: 3 / 24 })).toMatchObject({ time: 0.283333, index: 2 });
		expect(at({ seconds: 2 / 24 })).toEqual(next);
	});
	it("keeps zero speed static while noise follows its own ten-second cycle", () => {
		const at = vhsClock({ ...clock, ...size, speed: 0 });
		expect(at({ seconds: 0.25 })).toEqual({
			time: 0,
			alpha: 1,
			index: 0,
			width: 406,
			height: 542,
			noiseTime: 2 / 9.001,
		});
		expect(at({ seconds: 10 }).noiseTime).toBe(0);
		expect(() => vhsClock({ ...clock, frameRate: 0 })).toThrow(/playback/);
		expect(() => vhsClock({ ...clock, speed: Number.NaN })).toThrow(/playback/);
	});
	it("limits the sequence to one step per draw at low frame rates and loops after 19 masks", () => {
		const at = vhsClock({ ...clock, speed: 1, frameRate: 4 });
		expect(at({ seconds: 0.25 }).index).toBe(1);
		expect(at({ seconds: 19 / 4 }).index).toBe(0);
	});
	it("rotates the chromatic offsets with the VHS light streak", () => {
		for (const [rotate, x, y] of [
			[0, 0, -5],
			[0.5, 5, 0],
			[1, 0, 5],
		]) {
			const { passes } = vhsCameraGraph({
				...vhs,
				values: [1, 1, 1, 1, rotate],
			});
			expect(passes.at(-4)?.uniforms.u_Angle).toBe(90 - 180 * rotate);
			expect(passes.at(-3)?.uniforms.u_RGBSplitH).toBeCloseTo(x, 6);
			expect(passes.at(-3)?.uniforms.u_RGBSplitV).toBeCloseTo(y, 6);
		}
	});
	it("selects aspect-dependent distortion textures and preserves the grade order", () => {
		expect(tapeDropout(portrait)).toBe(-4);
		expect(tapeDropout(wide)).toBe(-4);
		expect(tapeDropout(size)).toBe(-3);
		expect(tapeDropout({ width: 800, height: 800 })).toBe(-2);
		const { passes } = vhsCameraGraph(vhs);
		expect(passes[0].clockSize).toBe(true);
		expect(passes[3].uniforms.u_Alpha).toBe(0.5);
		expect(passes[4].inputs).toMatchObject({ _MainTex: -3, u_GlitchTex: -7 });
		expect(passes[6]).toMatchObject({ width: 240, height: 320 });
		expect(passes[7].inputs).toEqual({ inputImageTexture: 7, noiseTex: 6 });
		expect(passes[11]).toMatchObject({ width: 330, height: 440 });
		expect(passes.at(-2)?.inputs).toMatchObject({
			ganTexture: -1,
			u_albedo: -5,
			u_albedo1: -6,
		});
		expect(() => vhsCameraGraph({ ...vhs, shaders: [] })).toThrow(/Incomplete/);
	});
});

describe("C300 camera", () => {
	it("separates the blur grid from the edge camera and handles landscape gains", () => {
		const controls = c300Controls(c300);
		expect(controls.sensor).toEqual({ width: 960, height: 1280 });
		expect(controls.blur).toMatchObject({ inputWidth: 720, inputHeight: 960 });
		expect(controls.sharpen).toBe(3.75);
		expect(c300Controls({ ...c300, ...wide }).sharpen).toBeCloseTo(2.25);
		expect(c300Controls({ ...size, values: [] }).filter).toBeCloseTo(0.675);
		expect(c300Controls({ ...size, values: [0, 0, 0, 0, 0] })).toMatchObject({
			filter: 0,
			soft: 0,
			sharpen: 0,
			noise: 0,
			blur: { blurSize: 0 },
		});
	});
	it("preserves the half-size bloom layers, portrait sharpness pass and final noise sampling", () => {
		const { passes } = c300Graph({ ...c300, ...wide });
		expect(passes[0].inputs.skinMaskTexture).toBe(-1);
		expect(passes[2]).toMatchObject({
			width: 640,
			height: 360,
			uniforms: { edgeRange: 1 },
		});
		expect(passes[7]).toMatchObject({ width: 640, height: 360 });
		expect(passes.slice(8, 12).map((p) => p.uniforms.blurRange)).toEqual([
			1.5, 1.5, 0.75, 0.75,
		]);
		expect(passes[12].uniforms.geInt).toBe(0.4);
		expect(passes[17]).toMatchObject({ width: 720, height: 1280 });
		expect(passes[19].uniforms.u_angle).toBe(0);
		expect(c300Graph(c300).passes[19].uniforms.u_angle).toBe(90);
		expect(() => c300Graph(vhs)).toThrow(/Incomplete/);
	});
});

describe("90s camera", () => {
	const camera = {
		...size,
		values: [0.2, 0.5, 0.52, 0.4, 0.6],
		shaders: shaders.slice(0, 11),
	};
	it("uses the magnitude of signed glint luminance before fractional gamma", () => {
		const shaders = [...camera.shaders];
		shaders[8] = Buffer.from(
			"void main(){float gray=-.25;float light=pow(gray,.5);}"
		);
		const { passes } = ninetiesGraph({ ...camera, shaders });
		expect(passes[14].source).toContain("pow(abs(gray),.5)");
	});
	it("keeps the coarse blur separate from the softening and chromatic controls", () => {
		const defaults = ninetiesControls({ ...size, values: [] });
		expect(defaults).toMatchObject({
			detail: { sharpness: 0, blurStrength: 0 },
			soft: 0.2,
			sharpen: 3,
			shifts: { xOffset: 14.8, yOffset: -3.4 },
		});
		const settings = ninetiesControls({ ...wide, values: [1, 1, 0, 1, 0] });
		expect(settings).toMatchObject({
			filter: 0,
			detail: { sharpness: 1.5, blurStrength: 1 },
			grid: { inputWidth: 1280, inputHeight: 720 },
			shifts: { xOffset: -10, yOffset: 10 },
		});
	});
	it("uses skin coverage only for the chromatic offsets and keeps grain after the glints", () => {
		const { passes } = ninetiesGraph(camera);
		expect(passes[0].inputs).toEqual({ inputTexture: 0, filterBgTexture: -2 });
		expect(
			passes.slice(1, 4).map(({ uniforms }) => uniforms.blurStrength)
		).toEqual([0.5, 0.5, 0.5]);
		expect(passes[1]).toMatchObject({ width: 330, height: 440 });
		expect(passes[4].uniforms.low_intensity).toBe(1);
		expect(passes[9].inputs.skinSegTexture).toBe(-1);
		expect(passes[9].uniforms.xOffset).toBeCloseTo(0.4);
		expect(passes[9].uniforms.yOffset).toBeCloseTo(-2);
		expect(passes[14].inputs.kiraTexture).toBe(-3);
		expect(passes.at(-2)?.inputs._MainTex).toBe(-4);
		const { passes: landscape } = ninetiesGraph({ ...camera, ...wide });
		expect(landscape[3]).toMatchObject({ width: 929, height: 522 });
		expect(() => ninetiesGraph({ ...camera, shaders: [] })).toThrow(
			/Incomplete/
		);
	});
});
