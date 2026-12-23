// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { LUMI_PRESETS } from "../qcut-independent-effect/lumi-presets.js";
import { independentEffectLibrary } from "../qcut-independent-effect/profiles.js";
import {
	adaptLumiFragment,
	loadLumiMaterial,
	lumiClock,
} from "../qcut-independent-effect/lumi-material.js";
import { openEffectSession } from "../qcut-independent-effect/session.js";

const [first, second] = LUMI_PRESETS;
describe("single-pass local materials", () => {
	it("pins both material sources and checks readiness separately for each id", () => {
		const { effects } = independentEffectLibrary({
			lumi: new Set([first.effectId]),
		});
		expect(LUMI_PRESETS).toHaveLength(62);
		for (const item of LUMI_PRESETS) {
			for (const pin of [item.fragment, item.pass])
				expect(pin).toMatch(/^[1-9]\d+-[a-f0-9]{64}$/);
			expect(effects.find((e) => e.effectId === item.effectId)).toMatchObject({
				access: "vip",
				supported: item === first,
				downloadable: false,
			});
		}
	});
	it("refuses equal-size substituted source before starting a worker", async () => {
		const root = await mkdtemp(path.join(tmpdir(), "qcut-material-"));
		vi.stubEnv("QCUT_JIANYING_EFFECT_MANAGED_PACKAGE_ROOT", root);
		try {
			const folder = path.join(
				root,
				first.effectId,
				first.packageHash,
				"AmazingFeature",
				"js",
				"pp",
				"LumiCustom"
			);
			await mkdir(path.join(folder, "shaders"), { recursive: true });
			await Promise.all([
				writeFile(
					path.join(folder, "shaders", "shaderFrag.js"),
					Buffer.alloc(Number.parseInt(first.fragment, 10))
				),
				writeFile(
					path.join(folder, "CustomShaderPass.js"),
					Buffer.alloc(Number.parseInt(first.pass, 10))
				),
			]);
			const signal = new AbortController().signal;
			await expect(
				loadLumiMaterial({ effectId: first.effectId, signal })
			).rejects.toThrow(/invalid/);
			await expect(
				loadLumiMaterial({ effectId: "../unknown", signal })
			).rejects.toThrow(/invalid/);
		} finally {
			vi.unstubAllEnvs();
			await rm(root, { recursive: true, force: true });
		}
	});
	it("rejects cancellation and revision changes before compiling", async () => {
		const settings = {
			definition: second,
			frameRate: 24,
			width: 256,
			height: 144,
		};
		await expect(
			openEffectSession({ settings, signal: AbortSignal.abort() })
		).rejects.toThrow();
		await expect(
			openEffectSession({
				settings: {
					...settings,
					definition: { ...second, packageHash: "other" },
				},
				signal: new AbortController().signal,
			})
		).rejects.toThrow(/Unsupported/);
	});
	it("accepts only static shader literals and preserves interpolated mesh UVs", () => {
		const text =
			"exports.source=`precision highp float;varying vec2 vUv;void main(){vec4 sample=texture2D(tex,vUv);gl_FragColor=sample;}`;";
		const source = adaptLumiFragment({ text });
		expect(source).not.toContain("#define vUv");
		expect(source).toContain("qcutSample");
		expect(source).not.toMatch(/precision|highp/);
		for (const invalid of [
			text + "extra()",
			text.replace("sample", "${expression}"),
			"exports.source=code()",
			text.replace("vUv", "other"),
		])
			expect(() => adaptLumiFragment({ text: invalid })).toThrow();
	});
});
it("folds the common fade without rewriting other spans", () => {
	const text =
		"exports.source=`varying vec2 vUv; const float fadeInEnd = 0.1; const float fadeOutStart = 0.9;float p=(progress - fadeInEnd)/(fadeOutStart - fadeInEnd);`;";
	expect(adaptLumiFragment({ text })).toContain(
		"(progress - fadeInEnd) * 1.25"
	);
	expect(adaptLumiFragment({ text: text.replace("0.9;", "0.95;") })).toContain(
		"(fadeOutStart - fadeInEnd)"
	);
});
it("preserves progress at a fast cycle boundary", () => {
	const { progress } = lumiClock({ seconds: 2, speed: 0.84, clock: "linear" });
	expect(Math.fround(progress)).toBe(Math.fround(1 / 99));
});
describe("authored material clock", () => {
	it("wraps at each speed and seeks without history", () => {
		for (const [speed, duration] of [
			[0, 6],
			[0.5, 3],
			[0.75, 2.25],
			[1, 1.5],
		]) {
			const at = ({ seconds }: { seconds: number }) =>
				lumiClock({ seconds, speed, clock: "linear" });
			expect(at({ seconds: duration / 2 })).toEqual({
				progress: 0.5,
				intensity: 1,
			});
			expect(at({ seconds: duration * 2 })).toEqual(at({ seconds: 0 }));
			expect(at({ seconds: duration * 0.25 })).toEqual({
				progress: 0.25,
				intensity: 0.5,
			});
		}
	});
	it("preserves preroll and delayed key timing", () => {
		const clock = ({ seconds }: { seconds: number }) =>
			lumiClock({ seconds, clock: "delayed", speed: 0.5 });
		expect(clock({ seconds: 0.4 }).progress).toBeCloseTo(0.00204 / 2.1, 8);
		expect(clock({ seconds: 1.5 }).progress).toBe(0.5);
		expect(clock({ seconds: 2.7 }).progress).toBe(1);
		expect(
			lumiClock({ seconds: 0, speed: 0.5, clock: "preroll" }).progress
		).toBeCloseTo(0.00204 / 3, 8);
		expect(
			lumiClock({ seconds: 1.509, speed: 0.5, clock: "linear" }).progress
		).toBe(0.5);
	});
	it("rejects nonfinite and out-of-bounds input", () => {
		for (const [seconds, speed] of [
			[-1, 0],
			[1, 1.1],
			[NaN, 0.5],
			[0, Infinity],
		])
			expect(() => lumiClock({ seconds, speed, clock: "linear" })).toThrow();
	});
});
