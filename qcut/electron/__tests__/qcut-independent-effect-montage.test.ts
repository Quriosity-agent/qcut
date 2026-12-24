// @vitest-environment node
import {
	retainedHistoryFrames,
	requireContinuity,
} from "../qcut-independent-effect/editor-history.js";
import { independentEffectProfile } from "../qcut-independent-effect/profiles.js";
import {
	rainEdges,
	rainFrame,
	rainGraph,
} from "../qcut-independent-effect/seek-montage-rain.js";
import {
	rainSpiral,
	refractDrops,
} from "../qcut-independent-effect/seek-rain-refraction.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { describe, expect, it } from "vitest";
import {
	isMontage,
	montageGraph,
	type MontageKind,
} from "../qcut-independent-effect/seek-montage.js";
import { SEEK_MONTAGE_PRESETS } from "../qcut-independent-effect/seek-montage-presets.js";

function build({
	kind,
	values = [],
	width = 1920,
	height = 1080,
	animation,
}: {
	kind: MontageKind;
	values?: number[];
	width?: number;
	height?: number;
	animation?: Buffer;
}) {
	const preset = SEEK_MONTAGE_PRESETS.find((p) => p.kind === kind);
	if (!preset) throw new Error("Missing montage preset.");
	return montageGraph({
		kind,
		values,
		width,
		height,
		frameRate: 30,
		animation,
		shaders: [preset.fragment, ...preset.stages].map(() =>
			Buffer.from("void main(){}")
		),
	});
}
const frame = (index: number) => ({ seconds: index / 30, duration: 5 });
describe("Seek montage materials", () => {
	it.each(
		SEEK_MONTAGE_PRESETS
	)("pins the render assets for $name", (preset) => {
		expect(isMontage(preset.kind)).toBe(true);
		for (const pin of [
			preset.fragment,
			preset.animation,
			...preset.stages,
			...preset.textures,
			...("clips" in preset ? preset.clips : []),
		]) {
			expect(pin.size).toBeGreaterThan(0);
			expect(pin.sha256).toMatch(/^[a-f0-9]{64}$/);
		}
	});
	it.each([
		[1920, 1080],
		[1080, 1920],
		[1000, 1000],
	])("rasterizes rain noise from the top and restores the original row order for %i x %i", (width, height) => {
		const stages = Array.from({ length: 3 }, () =>
			Buffer.from("void main(){}")
		);
		const axis =
			"((abs((-2.0) * m + b) * 2.0 + abs((-2.0) * a + (b + c))) + abs((-2.0) * d + e))";
		stages[2] = Buffer.from(`void main(){bool h = ${axis} >= ${axis};}`);
		const { passes } = rainGraph({ width, height, values: [], stages });
		const fxaa = passes.at(-2);
		expect(fxaa?.source.match(/fma\(/g)).toHaveLength(8);
		expect(fxaa?.inputs.printTexture).toBe(-1);
		expect(fxaa?.vertex).toContain("gl_Position.y=-gl_Position.y");
		expect(passes.at(-1)?.source).toContain(
			"texture(rendered,vec2(vUv.x,1.-vUv.y))"
		);
		expect(passes.at(-1)?.source).toContain("texture(original,vUv)");
		expect(passes.at(-3)?.inputs._MainTex).toBe(-2);
	});
	it("accumulates both spiral coordinates as floats over the 39 probes", () => {
		const spiral = rainSpiral();
		expect(spiral).toHaveLength(39);
		expect(spiral.at(-1)).toEqual([6.123002052307129, 0.09749998152256012]);
		expect(spiral[0][0]).toBe(Math.fround(0.157));
		expect(spiral[0][1]).toBe(Math.fround(0.00250000017695129));
	});
	it.each([
		true,
		false,
	])("orients rain input once, with smoothing set to %s", (blurred) => {
		const graph = layerGraph({ width: 1080, height: 1920 });
		const layer = blurred
			? graph.stage({ inputs: {}, source: "void main(){}", uniforms: {} })
			: 0;
		const result = refractDrops({
			graph,
			layer,
			size: 0.4,
			screen: [1080, 1920, 1 / 1080, 1 / 1920],
		});
		expect(result).toBe(2);
		const [base, wet] = graph.passes;
		if (blurred) expect(base.vertex).toContain("gl_Position.y=-gl_Position.y");
		else expect(base.source).toContain("texelFetch");
		expect(wet.inputs).toEqual({ inputTexture: 1, _MainTex: -2 });
		expect(wet.uniforms.sizeIntensity).toBe(1.2);
	});
	it("rejects incomplete FXAA programs", () => {
		expect(() => rainEdges({ source: "void main(){}" })).toThrow(/FXAA/);
	});
	it("selects mask frames using the rounded source timestamp before applying speed", () => {
		expect(rainFrame({ seconds: 0 })).toBe(0);
		expect(rainFrame({ seconds: 1 / 12 })).toBe(3);
		expect(rainFrame({ seconds: 1 / 6 })).toBe(9);
		expect(rainFrame({ seconds: 1, speed: 1 })).toBe(119);
		expect(rainFrame({ seconds: 2, speed: 1 })).toBe(0);
		expect(rainFrame({ seconds: 5 })).toBe(60);
		expect(rainFrame({ seconds: 721 / 24 })).toBe(122);
		expect(rainFrame({ seconds: 2026 / 24 })).toBe(25);
		expect(rainFrame({ seconds: 4 + 1 / 12 })).toBe(4);
		expect(rainFrame({ seconds: 1, speed: 1 })).toBe(119);
	});
	it("rejects unmatched presets", () => expect(isMontage("")).toBe(false));
	it("switches from framed flashes to blur and then restores the live inset", () => {
		const { clock, passes } = build({
			kind: "freeze-flash",
			values: [0, 0],
			width: 321,
			height: 181,
		});
		expect(clock(frame(0))).toEqual([0, 1, 0, 0]);
		expect(clock(frame(3))).toEqual([0, 0, 1, 0]);
		expect(clock(frame(20))).toEqual([1, 0, 1, 0]);
		expect(clock(frame(24))).toEqual([1, 1, 1, 0]);
		expect(clock(frame(3))).toEqual([0, 0, 1, 0]);
		expect(passes[0].uniforms.uniAlpha).toEqual(0);
		expect(passes[1]).toMatchObject({ width: 80, height: 45 });
	});
	it("rewinds only into captured frames, refreshing the feed on jumps", () => {
		const { clock, passes } = build({ kind: "rewind-grab" });
		const forward = Array.from({ length: 36 }, (_, i) => clock(frame(i)));
		expect(forward[0]).toEqual([0, 0, 1, 1]);
		expect(forward[1][0]).toBeGreaterThan(0);
		expect(forward[18].slice(2)).toEqual([0, 15]);
		expect(forward[30][3]).toBeLessThan(forward[18][3]);
		expect(clock(frame(35))).toEqual(forward[35]);
		expect(clock(frame(36))).toEqual([expect.any(Number), 0, 1, 1]);
		expect(clock(frame(22))).toEqual([0, 0, 0, 0]);
		expect(clock(frame(0))).toEqual(forward[0]);
		expect(clock(frame(1))).toEqual(forward[1]);
		expect(clock({ ...frame(2), duration: 6 })[0]).toBe(0);
		expect(passes[0]).toMatchObject({ width: 1080, height: 607 });
		expect(passes[3].history).toEqual({ u_tex0: { cache: 1, age: 1 } });
	});
	it("requires editor replay for a skipped rewind frame, keeping still layers independent", () => {
		const preset = SEEK_MONTAGE_PRESETS.find((p) => p.kind === "rewind-grab");
		if (!preset) throw new Error("Missing rewind preset.");
		const history = retainedHistoryFrames({
			profile: independentEffectProfile(preset),
		});
		expect(history).toBe(1);
		const sequence = {
			layers: [
				{ key: "still", history: 0, frame: 44 },
				{ key: "rewind", history, frame: 18 },
			],
			retained: new Set(["rewind"]),
		};
		expect(() =>
			requireContinuity({ ...sequence, nextFrames: new Map([["rewind", 12]]) })
		).toThrow("QCUT_EFFECT_REPLAY_REQUIRED_18");
		expect(() =>
			requireContinuity({ ...sequence, nextFrames: new Map([["rewind", 18]]) })
		).not.toThrow();
	});
	it("keeps the native fixed-size feedback buffers for smaller sources", () => {
		const { passes } = build({ kind: "rewind-grab", width: 320, height: 180 });
		expect(passes[0]).toMatchObject({ width: 320, height: 180 });
		expect(passes[1]).toMatchObject({ width: 720, height: 1280 });
		expect(passes[4]).toMatchObject({ width: 360, height: 640 });
	});
	it("separates portrait mask placement from the clamped radial blur center", () => {
		const { passes } = build({
			kind: "memory-zoom",
			width: 1080,
			height: 1920,
			values: [0, 1, 1, 0],
		});
		expect(passes[0].uniforms.u_center).toEqual([2, -0.5625]);
		expect(passes[1].uniforms.u_position).toEqual([
			1.5,
			-(1920 / 1080 + 2) / 2,
		]);
		expect(passes[1].inputs.u_spectrumBlurTex).toEqual(1);
	});
	it("keeps the fisheye mask and chromatic glass after the LUT and distortion", () => {
		const { passes } = build({ kind: "fish-eye-iv", values: [1, 0, 1, 0] });
		const glass = passes.at(-2);
		expect(glass?.inputs).toMatchObject({ maskTexture: -3, sucaiTexture: -2 });
		expect(glass?.uniforms).toMatchObject({ colSize: 0, circleSize: 1.1 });
		expect(
			passes.find((p) => p.inputs.inputImageTexture2 === -1)?.uniforms.uniAlpha
		).toEqual(0);
	});
	it("uses the same three-second timeline for short mosaic clips", () => {
		const { clock, passes } = build({
			kind: "mosaic-zoom",
			values: [0.72, 0.34, 0.64, 0.42],
		});
		expect(clock({ seconds: 1.875, duration: 2 })).toEqual(
			clock({ seconds: 1.875, duration: 3 })
		);
		expect(clock({ seconds: 3, duration: 3 }).slice(0, 2)).toEqual([1, 0]);
		expect(passes.at(-2)?.inputs).toMatchObject({ u_base: 9, u_src0: 12 });
	});
	it("fails closed if the light trail curves are missing or malformed", () => {
		expect(() => build({ kind: "light-trails" })).toThrow();
		expect(() =>
			build({
				kind: "light-trails",
				animation: Buffer.from("data.ae_attribute_3 = {x=run()}"),
			})
		).toThrow();
	});
});
