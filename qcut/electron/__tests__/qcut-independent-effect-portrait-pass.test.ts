// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	beamClock,
	beamGraph,
} from "../qcut-independent-effect/portrait-beam.js";
import { paperGraph } from "../qcut-independent-effect/portrait-paper.js";
import {
	portraitSeconds,
	predictedPortraitSeconds,
} from "../qcut-independent-effect/portrait-pass.js";
import { PORTRAIT_PASSES } from "../qcut-independent-effect/portrait-pass-presets.js";
import {
	sinkClock,
	sinkGraph,
} from "../qcut-independent-effect/portrait-sink.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";

const options = {
	width: 540,
	height: 960,
	frameRate: 24,
	values: [],
	shaders: Array.from({ length: 6 }, () =>
		Buffer.from("varying vec2 uv0; void main(){}")
	),
};
describe("portrait postprocessing", () => {
	it.each(PORTRAIT_PASSES)("loads the matching matte for $name", (profile) => {
		expect(matteOptions({ profile })).toEqual(
			profile.layout === "beam"
				? { backend: "portrait", short: 128 }
				: { backend: "portrait-effect", short: 360 }
		);
		expect(
			profile.shaders.every(
				(asset) => asset.size > 0 && /^[0-9a-f]{64}$/.test(asset.sha256)
			)
		).toBe(true);
	});
	it("preserves the double-precision side of a loop boundary", () => {
		expect(portraitSeconds({ seconds: 0.5 })).toBe(0.7 - 0.2);
		expect(beamClock({ seconds: 0.5, speed: 1 })[0]).toBeLessThan(1);
		expect(beamClock({ seconds: 0.5, speed: 1 })[0]).toBeCloseTo(1, 12);
		expect(beamClock({ seconds: 1, speed: 1 })).toEqual([0, 0]);
	});
	it("starts the second echo at the unscaled outline before animating", () => {
		const sample = ({ seconds }: { seconds: number }) =>
			sinkClock({ seconds, speed: 0.33, frameRate: 4 });
		expect(sample({ seconds: 0 })).toEqual([0, 0]);
		expect(sample({ seconds: 0.25 })).toEqual([1, 1]);
		const [fast, slow] = sample({ seconds: 0.5 });
		expect(fast).toBeCloseTo(0.5644, 6);
		expect(slow).toBeCloseTo(0.8911, 6);
		expect(sinkClock({ seconds: 1.25, frameRate: 4, speed: 0 })).toEqual([
			1, 1,
		]);
	});
	it("uses the prior update clock for held uniforms across long clip wrap boundaries", () => {
		const sample = ({ frame }: { frame: number }) =>
			sinkClock({ seconds: frame / 24, frameRate: 24, speed: 0.33 });
		expect(sample({ frame: 200 })[0]).toBeCloseTo(1, 8);
		expect(sample({ frame: 1200 })[0]).toBeCloseTo(0, 4);
		expect(sample({ frame: 1200 })[1]).toBeCloseTo(0, 4);
		expect(sample({ frame: 1400 })[0]).toBeCloseTo(1, 8);
		expect(sample({ frame: 2400 })[1]).toBeCloseTo(0, 4);
		expect(sample({ frame: 3000 })[0]).toBeCloseTo(0, 4);
	});
	it.each([
		[24, 0.12499900000000003],
		[30, 0.10000099999999995],
		[24000 / 1001, 0.1251259999999999],
		[25, 0.12000000000000005],
		[30000 / 1001, 0.10009899999999999],
		[60, 0.049999000000000016],
	])("respects the native presentation clock at %f fps", (frameRate, expected) => {
		expect(predictedPortraitSeconds({ frame: 3, frameRate })).toBe(expected);
	});
	it("limits point sampling to the first silhouette pass", () => {
		const data =
			"uniform sampler2D inputImageTexture;void main(){vec4 c=texture2D(inputImageTexture,textureCoordinate+vec2(0.0,float(-i))*unit_uv);}";
		const { passes } = sinkGraph({
			...options,
			shaders: options.shaders.map(() => Buffer.from(data)),
		});
		expect(
			passes.filter((stage) => stage.source.includes("texelFetch"))
		).toEqual([passes[1]]);
		expect(passes[1].source).toContain("fma(vec2(0.,float(-i))");
		expect(passes[3].inputs).toMatchObject({
			u_colorTex: -2,
			u_oriTex: 1,
			u_bluredTex: 3,
		});
		expect(passes[6].uniforms).toMatchObject({ bloomIntensity: 1.54 });
		expect(passes[7].inputs).toEqual({ u_inputTex: 0, u_OutlineTex: 7 });
	});
	it("applies beam length separately from the matte threshold and pulse", () => {
		const { passes } = beamGraph({
			...options,
			values: [0.19, 0.37, 0.6, 0.73],
		});
		expect(passes[0]).toMatchObject({
			width: 135,
			height: 240,
			inputs: { u_mattingTexture: -1 },
		});
		expect(passes[0].uniforms.u_Range).toBeCloseTo(0.111);
		expect(passes[1].uniforms.u_Strength).toBeCloseTo(61.5);
		expect(passes[1].source).toContain("roundEven");
		expect(passes[2]).toMatchObject({
			width: 405,
			height: 720,
			uniforms: { u_Dir: [0, 1] },
		});
		expect(passes[3].uniforms.u_Dir).toEqual([1, 0]);
		expect(passes[4].uniforms.u_Intensity).toBe(0.19);
		const [time, strength] = beamClock({ seconds: 0.5, speed: 0.8 });
		expect(time).toBeCloseTo(0.714286, 5);
		expect(strength).toBeCloseTo(1.81513, 5);
	});
	it("keeps beam render targets nonempty even at thumbnail sizes", () => {
		const graph = beamGraph({ ...options, width: 1, height: 2 });
		for (const stage of graph.passes) {
			expect(stage.width ?? 1).toBeGreaterThan(0);
			expect(stage.height ?? 2).toBeGreaterThan(0);
		}
	});
	it("holds poster RGB and alpha together and replaces stale history on seek", () => {
		const graph = paperGraph({
			...options,
			values: [0.19, 0.37, 0.6, 0.73, 0.9, 0.55, 0.4],
		});
		expect(graph.history).toEqual([
			{ source: 1, depth: 1, stride: 1, indexed: true },
		]);
		expect(graph.passes[3]).toMatchObject({
			sourceAlpha: true,
			history: {
				orimattingMask: { cache: 0, age: 1 },
				oriTex: { cache: 0, age: 1 },
			},
		});
		expect(graph.passes[1].uniforms.lineSize).toBe(5.5);
		expect(graph.passes[4].inputs).toEqual({ original: 0, rendered: 4 });
		function sample({ seconds, change }: { seconds: number; change: number }) {
			const buffer = graph.historyTiming({ seconds, duration: 3, change });
			const capture = graph.passes[1].clockSlot * 32;
			const draw = graph.passes[3].clockSlot * 32;
			expect(buffer.readFloatLE(capture + 12)).toBe(1);
			expect(buffer.readFloatLE(draw + 8)).toBe(0);
			expect(buffer.readFloatLE(draw + 12)).toBe(1);
			return [buffer.readFloatLE(capture + 8), buffer.readFloatLE(draw)];
		}
		expect(sample({ seconds: 0, change: 0 })).toEqual([1, 0]);
		expect(sample({ seconds: 0.25, change: 2 })).toEqual([0, 0]);
		const held = Math.fround(1.9875);
		expect(sample({ seconds: 0.5, change: 2 })).toEqual([1, held]);
		expect(sample({ seconds: 0.5, change: 1 })).toEqual([0, held]);
		expect(sample({ seconds: 0.4, change: 0 })).toEqual([1, Math.fround(1.59)]);
	});
});
