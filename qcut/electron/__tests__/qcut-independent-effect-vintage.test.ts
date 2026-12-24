// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	isVintage,
	vintageGraph,
} from "../qcut-independent-effect/seek-vintage.js";
import {
	SEEK_VINTAGE_PRESETS,
	type VintageKind,
} from "../qcut-independent-effect/seek-vintage-presets.js";
import { streamIndex } from "../qcut-independent-effect/seek-stream.js";
import { independentEffectLibrary } from "../qcut-independent-effect/profiles.js";

function shadersFor({ kind }: { kind: VintageKind }) {
	const preset = SEEK_VINTAGE_PRESETS.find((p) => p.kind === kind);
	if (!preset) throw new Error("Missing preset");
	return [preset.fragment, ...preset.stages].map((pin) =>
		Buffer.from(
			pin.file.endsWith(".vert")
				? "attribute vec2 a_xy; attribute vec2 a_uv;"
				: "uniform float time; varying vec2 v_uv;"
		)
	);
}
function renderGraph({
	kind,
	width = 1920,
	height = 1080,
	values = [],
}: {
	kind: VintageKind;
	width?: number;
	height?: number;
	values?: number[];
}) {
	return vintageGraph({
		kind,
		width,
		height,
		values,
		shaders: shadersFor({ kind }),
	});
}

describe("independent vintage Seek graphs", () => {
	it.each(
		SEEK_VINTAGE_PRESETS
	)("routes $name using pinned texture and pass indices", ({
		kind,
		effectId,
		packageHash,
		textures,
		streams,
	}) => {
		expect(isVintage(kind)).toBe(true);
		expect(independentEffectLibrary().effects).toContainEqual(
			expect.objectContaining({ effectId, packageHash })
		);
		const { passes } = renderGraph({ kind });
		for (const [index, pass] of passes.entries()) {
			for (const slot of Object.values(pass.inputs)) {
				expect(Number.isInteger(slot)).toBe(true);
				expect(slot).toBeLessThanOrEqual(index);
				expect(slot).toBeGreaterThanOrEqual(-textures.length - streams.length);
			}
		}
		expect(!!passes.at(-2)?.sourceAlpha).toBe(kind !== "retro-blue");
		expect(passes.at(-1)?.inputs).toEqual({
			original: 0,
			rendered: passes.length - 1,
		});
	});
	it("feeds both reduced finder axes into full-size sharpening and preserves zero controls", () => {
		const { passes, streamSpeed } = renderGraph({
			kind: "dv-finder",
			values: [0, 0, 0, 0],
		});
		expect(streamSpeed).toBe(0.5);
		expect(passes[0]).toMatchObject({
			width: 929,
			height: 522,
			uniforms: { blurRadius: 0 },
		});
		expect(passes[3]).toMatchObject({
			inputs: { firstBlurTexture: 2, inputImageTexture: 3 },
			uniforms: { sharpness: 0 },
		});
		expect(passes[3].width).toBeUndefined();
		expect(passes[5].uniforms.k).toBe(0);
		expect(
			renderGraph({
				kind: "dv-finder",
				width: 1000,
				height: 500,
				values: [1, 1, 1, 1],
			}).passes[0]
		).toMatchObject({ width: 440, height: 220, uniforms: { blurRadius: 3 } });
	});
	it.each(
		[
			[9, 16],
			[3, 4],
			[1, 1],
			[4, 3],
			[16, 9],
			[47, 20],
		].map(([width, height], layout) => ({ width, height, layout }))
	)("selects VCR frame $layout and splits channels after the time display", ({
		width,
		height,
		layout,
	}) => {
		const { passes } = renderGraph({
			kind: "vcr-display",
			width: width * 32,
			height: height * 32,
			values: [1, 0, 1, 1, 1],
		});
		expect(passes[5].inputs._MainTex).toBe(-11);
		expect(passes[6].inputs.inputImageTexture).toBe(6);
		expect(passes[6].uniforms.vertical).toBeCloseTo((0.2 * width) / height);
		expect(passes[10].inputs.normal916).toBe(-5 - layout);
	});
	it("drives tape noise and scanning from the same adjusted clock", () => {
		const { passes, streamSpeed } = renderGraph({
			kind: "tape-scan",
			values: [1, 0, 1],
		});
		expect(streamSpeed).toBe(2);
		expect(passes[0].source).toContain("#define time (qClock.x)");
		expect(passes[3].uniforms.vertical).toBeCloseTo((-0.2 * 1920) / 1080);
		expect(renderGraph({ kind: "tape-scan" }).streamSpeed).toBe(1);
	});
	it("keeps both blue glow axes at native resolution and leaves its clocks independent of sharpening", () => {
		const { passes, streamSpeed } = renderGraph({
			kind: "retro-blue",
			values: [1, 0.25, 0.7, 0],
		});
		expect(streamSpeed).toBe(1);
		expect(passes[0].uniforms.u_edge_weight).toBe(0.25);
		expect(passes[0].vertex).toContain("#define aPosition");
		expect(passes[1].source).toContain("1.-vUv.y");
		expect(passes.slice(3, 7).map((p) => p.uniforms.u_step_x)).toEqual([
			1 / 1920,
			0,
			1 / 1920,
			0,
		]);
		expect(passes[6].uniforms.u_intensity).toBe(1.5);
		expect(passes[7].inputs).toEqual({ u_dst: 2, u_src: 7 });
		expect(passes[8].uniforms.u_intensity).toBe(0);
	});
	it("reverses only the third animated bokeh strip after frame 20", () => {
		const preset = SEEK_VINTAGE_PRESETS.find((p) => p.kind === "heart-bokeh");
		if (!preset) throw new Error("Missing bokeh strips");
		const { passes, streamSpeed } = renderGraph({ kind: preset.kind });
		expect(streamSpeed).toBeCloseTo(0.995);
		expect(passes.slice(0, 5).map((p) => p.uniforms.blendMode)).toEqual([
			15, 17, 9, 17, 21,
		]);
		const indices = preset.streams.map((s) =>
			streamIndex({ ...s, frames: s.strips[0].frames, seconds: 1.5 })
		);
		expect(indices).toEqual([1, 1, 19, 22]);
	});
	it("preserves the bokeh return phase on long 24 fps seeks", () => {
		const preset = SEEK_VINTAGE_PRESETS.find((p) => p.kind === "heart-bokeh");
		if (!preset) throw new Error("Missing bokeh strips");
		const third = preset.streams[2];
		const { streamSpeed } = renderGraph({ kind: preset.kind });
		const indices = [1280, 2240, 3200, 1280].map((frame) =>
			streamIndex({
				...third,
				seconds: frame / 24,
				speed: streamSpeed,
				frames: third.strips[0].frames,
			})
		);
		expect(indices).toEqual([1, 7, 16, 1]);
		expect(() =>
			streamIndex({ frames: 21, seconds: 0, fps: 15, pingPongFrom: 1 })
		).toThrow(RangeError);
	});
	it("rejects missing shader pins, invalid controls and sizes", () => {
		expect(isVintage("unrelated")).toBe(false);
		expect(() =>
			vintageGraph({
				kind: "tape-scan",
				width: 80,
				height: 80,
				values: [],
				shaders: [],
			})
		).toThrow(/stages/);
		expect(() =>
			renderGraph({ kind: "retro-blue", values: [Number.NaN] })
		).toThrow(RangeError);
		expect(() => renderGraph({ kind: "dv-finder", height: 0 })).toThrow(
			RangeError
		);
	});
});
