// @vitest-environment node
import { describe, expect, it } from "vitest";
import { paperCutImages } from "../qcut-independent-effect/portrait-paper-cut.js";
import { PORTRAIT_PAPER_CUT } from "../qcut-independent-effect/portrait-paper-cut-presets.js";
import { portraitLumiGraph } from "../qcut-independent-effect/portrait-lumi.js";
const profile = PORTRAIT_PAPER_CUT[0];
const layout = [55, 57, 192, 113, 114, 177, 819]
	.map(
		(id) =>
			`['LumiAnimSeqLoadAndCrop_${id}-effect0']={specify_1_1=true,position_1_1=Amaz.Vector2f(.5,.5),pivot_1_1=Amaz.Vector2f(.5,.5),cropType_1_1=1,edgeType_1_1=3,opacity_1_1=1,scale_1_1=1,rotation_1_1=0}`
	)
	.join(",");
const script = Buffer.from(`local ae_attribute={${layout}}
local ae_keyframes={
['LumiLayer_68-trs#position#vector']={{{.1,.1,.9,.9},{0,.5},{{270,270},{260,270}},{6413},{2}}},
['LumiLayer_68-trs#rotation#number']={{{.1,.1,.9,.9},{0,.5},{{0},{2}},{6417},{2}},{{.1,.1,.9,.9},{.5,1},{{2},{0}},{6417},{2}}},
['LumiAnimSeqLoadAndCrop_819-effect0#seqTime#number']={{{.1,.1,.9,.9},{0,3},{{0},{3}}}}
}`);
function scene({ speed = 1, size = 0.5 } = {}) {
	return portraitLumiGraph({
		profile,
		width: 1080,
		height: 1920,
		frameRate: 24,
		script,
		shaders: profile.shaders.map(() =>
			Buffer.from("varying vec2 v_uv; void main(){}")
		),
		values: [speed, size],
	});
}
describe("paper outline composition", () => {
	it("selects one six-plate set while keeping every ratio verifiable", () => {
		const images = profile.images;
		expect(images.length).toEqual(30);
		const sizes = [
			[1, 1],
			[9, 16],
			[16, 9],
			[3, 4],
			[4, 3],
		];
		for (const [index, [width, height]] of sizes.entries()) {
			expect(paperCutImages({ images, width, height })).toEqual(
				images.slice(index * 6, index * 6 + 6)
			);
		}
		expect(() =>
			paperCutImages({ images: images.slice(1), width: 16, height: 9 })
		).toThrow();
	});
	it("keeps the last wipe image until the next loop and clamps key quality", () => {
		const g = scene();
		expect(g.indices({ seconds: 0 }).streams).toEqual([0]);
		expect(g.indices({ seconds: 0.7 }).streams).toEqual([14]);
		expect(g.indices({ seconds: 1.484 }).streams).toEqual([0]);
		expect(() => g.indices({ seconds: Infinity })).toThrow();
		const pass = g.passes.find((p) => p.uniforms.u_chokeAmount !== undefined);
		expect(pass).toMatchObject({
			width: 270,
			height: 480,
			uniforms: { u_chokeAmount: -1.75 },
		});
		expect(
			g.passes.find((p) => p.uniforms.u_Cycle !== undefined)?.uniforms
		).toMatchObject({ u_Cycle: 2, u_Scale: [0.01, 0.01], edgeSmooth: 0.85 });
	});
	it("times the held turn separately from the duplicate and outline", () => {
		const g = scene({ size: 0 });
		const read = ({
			seconds,
			slot,
			offset = 0,
		}: {
			seconds: number;
			slot?: number;
			offset?: number;
		}) => {
			if (slot === undefined) throw new Error("Missing animation clock");
			return g
				.timing({ time: seconds, seconds, duration: 3 })
				.readFloatLE(slot * 32 + offset * 4);
		};
		const turn = g.passes.at(-3)?.clockSlot;
		expect(read({ seconds: 0.25, slot: turn, offset: 2 })).toBe(0.5);
		expect(read({ seconds: 0.26, slot: turn, offset: 2 })).toBeCloseTo(
			260 / 540
		);
		expect(read({ seconds: 0.26, slot: turn, offset: 6 })).toBeCloseTo(
			Math.PI / 90
		);
		const matte = g.passes[0].enabledSlot;
		expect(read({ seconds: 0.8, slot: matte })).toBe(0);
		expect(read({ seconds: 0.84, slot: matte })).toBe(1);
		const duplicate = g.passes.at(-2)?.clockSlot;
		expect(read({ seconds: 0.74, slot: duplicate, offset: 7 })).toBe(0);
		expect(read({ seconds: 0.75, slot: duplicate, offset: 7 })).toBe(1);
		expect(
			g.passes
				.filter((p) => p.uniforms.u_seqTexSize)
				.filter((p) => String(p.uniforms.u_scale) === "0,0")
		).toHaveLength(6);
	});
});
