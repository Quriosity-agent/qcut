// @vitest-environment node
import { describe, expect, it } from "vitest";
import { disturbanceGraph } from "../qcut-independent-effect/portrait-disturbance.js";
import { disturbanceMotion } from "../qcut-independent-effect/portrait-disturbance-motion.js";
import { PORTRAIT_DISTURBANCE } from "../qcut-independent-effect/portrait-disturbance-presets.js";

const [profile] = PORTRAIT_DISTURBANCE;
const values = [1 / 3, 0.5, 0.5, 0.5, 1];
const tracks: Record<string, number> = {
	"LumiPortraitEraser_31-effect0#opacity#number": 0.6,
	"LumiWarp_31-effect1#bend#number": -52,
	"LumiLayer_31-trs#scale#vector": 140,
	"LumiCaustics_66-effect0#surfaceRefract#number": 1.84,
	"LumiDeepGlow_66-effect1#exposure#number": 0.42,
	"LumiBCC_Prism_146-effect0#globalTransform#number": 137,
	"LumiBCC_Prism_146-effect0#scaleStart#number": 115,
	"LumiBCC_Prism_146-effect0#scaleEnd#number": 92,
};
const sequence =
	'["LumiAnimSeqLoadAndCrop_129-effect0#seqTime#number"]={{{0,0,1,1},{0,2},{{0},{2}}}}';
const script = Buffer.from(
	"local ae_keyframes={" +
		[
			sequence,
			...Object.entries(tracks).map(
				([key, value]) =>
					'["' +
					key +
					'"]={{{0,0,1,1},{0,2},{{' +
					value +
					"},{" +
					value +
					"}}}}"
			),
		].join(",") +
		"}"
);
const shaders = Array.from({ length: 27 }, () => Buffer.from("void main(){}"));
shaders[14] = Buffer.from(
	"uniform mat4 u_mvMat;uniform mat4 u_pMat;void main(){}"
);
const mesh = Buffer.concat([
	Buffer.from("6e587acf1800000030000000", "hex"),
	Buffer.alloc(3 * 64),
	Buffer.from("5f2c286b1600000003000000000001000200", "hex"),
]);
const options = { width: 480, height: 640, script, values, shaders, mesh };
function at({ seconds }: { seconds: number }) {
	return { seconds, duration: 4, time: seconds };
}
describe("portrait disturbance", () => {
	it("pins a single mesh and forty wave images for five controls", () => {
		expect(profile.name).toBe("空间扰动");
		expect(profile.shaders).toHaveLength(27);
		const [stream] = profile.streams;
		expect(stream.fps).toEqual(30);
		expect(stream.strips[0]).toMatchObject({
			width: 512,
			height: 512,
			startIndex: 11,
			frames: 40,
		});
		for (const file of [
			profile.controller,
			profile.mesh,
			profile.script,
			...profile.shaders,
			...stream.strips,
		])
			expect(file.sha256).toMatch(/^[a-f0-9]{64}$/);
		expect([
			profile.defaultValue,
			profile.secondaryDefault,
			...profile.extraControls.map(({ defaultValue }) => defaultValue),
		]).toHaveLength(values.length);
	});
	it("samples the moving wave window and each independent control", () => {
		const { state, weight } = disturbanceMotion(options);
		expect(weight).toEqual(1);
		const mid = state(at({ seconds: 0.5 }));
		expect(mid).toMatchObject({
			opacity: 0.6,
			bend: -0.52,
			scale: 1.4,
			active: true,
			index: 15,
			exposure: 0.42,
			prism: [1.37, 1.15, 0.92],
		});
		expect(mid.refract).toBeCloseTo(4.2);
		expect(state(at({ seconds: 1.7 })).index).toEqual(39);
		expect(state(at({ seconds: 1.75 })).active).toBe(false);
		expect(state(at({ seconds: 2.25 })).active).toBe(false);
		expect(state(at({ seconds: 2.5 })).active).toBe(true);
		const off = disturbanceMotion({ script, values: [0, 0, 0, 0, 0] });
		expect(off.weight).toEqual(0);
		expect(off.state(at({ seconds: 0.5 }))).toMatchObject({
			opacity: 0,
			active: false,
			refract: 0,
			exposure: 0,
		});
	});
	it("uses the shared eraser, indexed warp and separable glow without warming a hidden wave", () => {
		const graph = disturbanceGraph(options);
		const warp = graph.passes.find((p) => p.mesh);
		expect(warp?.mesh).toEqual({ vertices: 3, indices: 3 });
		expect(warp?.uniforms).toMatchObject({
			u_warpStyleVert: 11,
			u_axisVert: 1,
		});
		const group = graph.passes.filter(
			({ enabledSlot }) => enabledSlot !== undefined
		);
		expect(group).toHaveLength(38);
		expect(group[0].inputs).toEqual({ u_seqTexture: -2 });
		const offset = (group[0].enabledSlot ?? -1) * 32;
		expect(graph.timing(at({ seconds: 0 })).readFloatLE(offset)).toBe(0);
		expect(graph.timing(at({ seconds: 0.5 })).readFloatLE(offset)).toBe(1);
		expect(graph.indices(at({ seconds: 0.5 }))).toEqual({
			streams: [15],
			clips: [],
		});
		expect(
			graph
				.timing(at({ seconds: 0.5 }))
				.readFloatLE(graph.passes[2].clockSlot * 32)
		).toBeCloseTo(0.6);
		expect(
			graph.passes.filter((p) => p.width === 70 && p.height === 94)
		).toHaveLength(21);
	});
	it("rejects incomplete surfaces, animations and invalid controls", () => {
		expect(() =>
			disturbanceGraph({ ...options, mesh: Buffer.alloc(1) })
		).toThrow();
		expect(() => disturbanceGraph({ ...options, shaders: [] })).toThrow();
		expect(() =>
			disturbanceMotion({ script: Buffer.alloc(0), values })
		).toThrow();
		expect(() => disturbanceMotion({ script, values: [-1] })).toThrow();
		expect(() =>
			disturbanceMotion({ script, values: [0.5, Number.NaN] })
		).toThrow();
	});
});
