// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { retainedHistoryFrames } from "../qcut-independent-effect/editor-history.js";
import { portraitEchoTrailGraph } from "../qcut-independent-effect/portrait-echo-trail.js";
import {
	echoTrailMotion,
	echoTrailSettings,
} from "../qcut-independent-effect/portrait-echo-trail-motion.js";
import { PORTRAIT_ECHO_TRAILS } from "../qcut-independent-effect/portrait-echo-trail-presets.js";
import {
	matteOptions,
	requiresBodyCamera,
	requiresBodyPose,
} from "../qcut-independent-effect/vision-capture.js";

const canvas = { width: 480, height: 640 };
const first = { seconds: 0, duration: 10, time: 0 };
const next = { ...first, seconds: 0.25, time: 1 };
const defaults = { flash: [1, 1, 0.33], radial: [1, 1, 0.8, 0.8, 0.33] };
const face = {
	points: Array.from({ length: 106 }, (_, i) =>
		i === 43 ? { x: 120, y: 160 } : { x: 360, y: 560 }
	),
};

function setup({ layout }: { layout: "flash" | "radial" }) {
	const shaders = Array.from({ length: layout === "flash" ? 9 : 11 }, () =>
		Buffer.from("void main(){}")
	);
	const samples = Array.from(
		{ length: 9 },
		(_, i) => "vec4 c" + i + "=texture2D(pass" + i + ", uv0);"
	);
	shaders[4] = Buffer.from("void main(){" + samples.join("") + "}");
	shaders[1] = Buffer.from("uniform vec2 movement_point;void main(){}");
	shaders[8] = Buffer.from("uniform float showAnim;void main(){}");
	return {
		...canvas,
		layout,
		shaders,
		values: defaults[layout],
		readFace: () => null,
	};
}

describe("portrait echo trail profiles", () => {
	it("pins distinct packages and shares the smoothing and first seven shader stages", () => {
		const [flash, radial] = PORTRAIT_ECHO_TRAILS;
		expect(flash).toMatchObject({
			layout: "flash",
			effectId: "7399499313476341032",
			packageHash: "edf36c7aae657c9e77932048534be3ce",
		});
		expect(radial).toMatchObject({
			layout: "radial",
			effectId: "7399497360776105256",
			packageHash: "23a22325ceee6e06b7f258b6b1f0df64",
		});
		expect(flash.controller.sha256).toBe(radial.controller.sha256);
		expect(flash.script.sha256).not.toBe(radial.script.sha256);
		for (const [i, shader] of flash.shaders.entries()) {
			expect(shader.sha256 === radial.shaders[i].sha256).toBe(i < 7);
		}
		for (const profile of PORTRAIT_ECHO_TRAILS) {
			expect(profile.shaders.length).toBe(profile.layout === "flash" ? 9 : 11);
			for (const pin of [
				profile.controller,
				profile.script,
				...profile.shaders,
			]) {
				expect(pin.sha256).toMatch(/^[a-f0-9]{64}$/);
				expect(pin.size).toBeGreaterThan(0);
			}
			expect([
				profile.defaultValue,
				profile.secondaryDefault,
				...profile.extraControls.map(({ defaultValue }) => defaultValue),
			]).toEqual(defaults[profile.layout]);
		}
	});
	it("keeps the tracked face and foreground active without requiring body pose", () => {
		for (const profile of PORTRAIT_ECHO_TRAILS) {
			expect(profile.requiresMatte).toBe(true);
			expect(requiresBodyCamera({ profile })).toBe(true);
			expect(requiresBodyPose({ profile })).toBe(false);
			expect(matteOptions({ profile })).toEqual({
				backend: "portrait-effect",
				short: 360,
			});
			expect(retainedHistoryFrames({ profile })).toBe(1);
		}
	});
	it("distinguishes authored values, partial updates, explicit zeroes and panel defaults", () => {
		const flash = echoTrailSettings({ layout: "flash", values: [] });
		expect(flash).toMatchObject({ blur: 0, blurStep: 0, intensity: 1 });
		expect(flash.period).toBeCloseTo(4.37313433, 6);
		const radial = echoTrailSettings({ layout: "radial", values: [] });
		expect(radial).toMatchObject({
			blur: 1,
			range: 1,
			intensity: 1,
			period: 7.5,
		});
		expect(radial.shadowScale).toBeCloseTo(0.56);
		expect(
			echoTrailSettings({ layout: "flash", values: [undefined, 0.25, 1] })
		).toMatchObject({ intensity: 1, blurStep: 1, period: 2.5 });
		expect(
			echoTrailSettings({ layout: "radial", values: [0, 0, 0, 0, 0] })
		).toMatchObject({
			blur: 0,
			range: 0,
			intensity: 0,
			period: 7.5,
			shadowScale: 1.02,
		});
		expect(
			echoTrailSettings({ layout: "radial", values: defaults.radial })
				.shadowScale
		).toBeCloseTo(0.6424);
		expect(
			echoTrailSettings({ layout: "flash", values: defaults.flash })
		).toMatchObject({ period: 5, blurStep: 4 });
	});
});

describe("echo trail motion and capture", () => {
	it("moves along the authored triangle at constant speed and loops independently of the frame count", () => {
		const at = echoTrailMotion({
			...canvas,
			readFace: () => null,
			period: 5,
			range: 1,
		});
		expect(at(first)).toMatchObject({
			phase: 0,
			position: [0.5, 0.5],
			show: 0,
		});
		const state = at(next);
		expect(state.phase).toBeCloseTo(0.1, 6);
		expect(state.position[0]).toBeCloseTo(0.4914795, 6);
		expect(state.position[1]).toBeCloseTo(0.4912047, 6);
		expect(state.show).toBeCloseTo(0.2723943, 6);
		expect(at({ ...next, seconds: 1 }).show).toBe(0.5);
		expect(at({ ...next, seconds: 2.5 }).position[1]).toBeLessThan(0.46);
		expect(at({ ...next, seconds: 4.5 }).position[0]).toBeGreaterThan(0.5);
		expect(at({ ...next, seconds: 5 }).position).toEqual([0.5, 0.5]);
	});
	it("wraps the shader phase on the exact fastest-speed boundary", () => {
		const { period, range } = echoTrailSettings({
			layout: "radial",
			values: [1, 1, 1, 1, 1],
		});
		const at = echoTrailMotion({
			...canvas,
			readFace: () => null,
			period,
			range,
		});
		expect(at({ ...next, seconds: 2.5 }).phase).toBe(0);
		expect(at({ ...next, seconds: 5 }).phase).toBe(0);
	});
	it("smooths landmark 43 in bottom-up UVs once per frame and clears the window on a seek", () => {
		const readFace = vi.fn(() => face);
		const at = echoTrailMotion({ ...canvas, readFace, period: 5, range: 1 });
		const start = at(first);
		expect(start.center[0]).toBeCloseTo(0.46875, 6);
		expect(start.center[1]).toBeCloseTo(0.53125, 6);
		expect(start.radius).toBeCloseTo(0.625);
		expect(start.falloff[0]).toBeCloseTo(0.2);
		expect(start.falloff[1]).toBeCloseTo(0.15);
		expect(at(first)).toBe(start);
		expect(readFace).toHaveBeenCalledTimes(1);
		for (let time = 1; time < 15; time++)
			at({ ...first, time, seconds: time / 4 });
		const end = at({ ...first, time: 15, seconds: 3.75 });
		expect(end.center[0]).toBeCloseTo(0.25, 6);
		expect(end.center[1]).toBeCloseTo(0.75, 6);
		expect(at({ ...first, seconds: 2 })).toMatchObject({
			center: start.center,
		});
	});
	it("returns gently to center when detection is lost and uses the no-face falloff", () => {
		let visible = true;
		const at = echoTrailMotion({
			...canvas,
			readFace: () => (visible ? face : null),
			period: 5,
			range: 1,
		});
		const seen = at(first);
		visible = false;
		const missing = at(next);
		expect(missing.center[0]).toBeGreaterThan(seen.center[0]);
		expect(missing.center[0]).toBeLessThan(0.5);
		expect(missing.radius).toBe(0.3);
		expect(missing.falloff[0]).toBe(0);
		expect(missing.falloff[1]).toBeCloseTo(0.01, 6);
		const neutral = echoTrailMotion({
			...canvas,
			readFace: () => null,
			period: 5,
			range: 0,
		});
		expect(neutral(first)).toMatchObject({
			center: [0.5, 0.5],
			falloff: [0.85, 0.85],
		});
	});
	it("uses a full-size displacement and blurred low-resolution history for flash", () => {
		const graph = portraitEchoTrailGraph(setup({ layout: "flash" }));
		expect(graph.passes).toHaveLength(10);
		const [mask, shift, colors, grab, delay, mix, x, y, move, finish] =
			graph.passes;
		expect(mask).toMatchObject({
			width: 192,
			height: 256,
			inputs: { inputTex: 0, mattingTex: -1 },
		});
		expect(shift).toMatchObject({ ...canvas, inputs: { inputTex: 1 } });
		expect(shift.source).toContain("qClock.xy");
		for (const pass of [colors, mix, x, y])
			expect(pass).toMatchObject({ width: 180, height: 320 });
		for (const pass of [grab, delay])
			expect(pass).toMatchObject({ width: 96, height: 128 });
		expect(graph.history).toEqual([
			{ source: 4, depth: 1, stride: 1 },
			{ source: 5, depth: 9, stride: 2 },
		]);
		expect(mix.uniforms).toMatchObject({
			uniAlphaCurrent: 0.06,
			uniAlpha0: 0.06,
			uniAlpha8: 0.06,
		});
		expect(mix.history).toMatchObject({
			pass0: { cache: 1, age: 9 },
			pass8: { cache: 1, age: 1 },
		});
		for (const pass of [x, y]) expect(pass.uniforms.blurStep).toBe(4);
		expect(move.uniforms).toMatchObject({
			alpha: 1,
			u_Border: 0.3,
			strength: 0.2,
			tmpScale: 0.95,
			noiseIntensity: 0.05,
		});
		expect(finish.inputs).toMatchObject({
			mattingTex: -1,
			shadowMovementTex: 9,
			oriTex: 0,
		});
	});
	it("separates full-resolution radial background blur from the displaced foreground", () => {
		const graph = portraitEchoTrailGraph(setup({ layout: "radial" }));
		expect(graph.passes).toHaveLength(12);
		const [
			mask,
			foreground,
			shift,
			background,
			,
			,
			delay,
			mix,
			x,
			y,
			move,
			finish,
		] = graph.passes;
		for (const pass of [mask, foreground, shift])
			expect(pass).toMatchObject({ width: 144, height: 192 });
		expect(background).toMatchObject({ ...canvas, inputs: { inputTex: 0 } });
		expect(delay.history).toEqual({ last: { cache: 0, age: 1 } });
		expect(mix.uniforms).toMatchObject({
			uniAlphaCurrent: 0.075,
			uniAlpha0: 0.075,
			uniAlpha8: 0.075,
		});
		for (const pass of [x, y]) expect(pass.uniforms.blurStep).toBe(0);
		expect(move.uniforms).toMatchObject({
			u_Border: 0.2,
			strength: 0.4,
			strength1: 0.1,
		});
		expect(finish.uniforms.shadow_scale).toBeCloseTo(0.6424);
		expect(finish.inputs).toMatchObject({
			oriRadialBlurTex: 4,
			shadowMovementTex: 11,
		});
		expect(finish.source).toContain("qClock.x");
		const partial = portraitEchoTrailGraph({
			...setup({ layout: "radial" }),
			values: [0],
		});
		expect(partial.passes[1].uniforms.noiseIntensity).toBe(0.05);
		expect(partial.passes[3].uniforms.noiseIntensity).toBe(0);
	});
	it("shares one tracking update between stages and holds a repeated frame before a rewind", () => {
		const readFace = vi.fn(() => null);
		const graph = portraitEchoTrailGraph({
			...setup({ layout: "radial" }),
			readFace,
		});
		const offset = graph.passes[7].clockSlot * 32;
		const stamps = [0, 2, 1, 2, 0].map((change, i) => {
			const seconds = [0, 0.25, 0.25, 0.5, 0][i];
			const data = graph.historyTiming({ seconds, duration: 3, change });
			return [data.readFloatLE(offset), data.readFloatLE(offset + 4)];
		});
		expect(stamps).toEqual([
			[0, 0],
			[1, 1],
			[1, 1],
			[2, 0],
			[0, 0],
		]);
		expect(readFace).toHaveBeenCalledTimes(4);
	});
	it("rejects incomplete materials, missing tracking, invalid dimensions and invalid slider values", () => {
		const fixture = setup({ layout: "flash" });
		for (const overrides of [
			{ width: 0 },
			{ height: 1.5 },
			{ readFace: undefined },
			{ shaders: [] },
			{ shaders: fixture.shaders.map(() => Buffer.from("void main(){}")) },
			{ values: [Number.NaN] },
			{ values: [0, -0.01] },
			{ values: [1, 1, 1.1] },
		])
			expect(() =>
				portraitEchoTrailGraph({ ...fixture, ...overrides })
			).toThrow();
	});
});
