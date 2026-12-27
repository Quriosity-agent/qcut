// @vitest-environment node
import { describe, expect, it } from "vitest";
import { portraitLumiGraph } from "../qcut-independent-effect/portrait-lumi.js";
import { PORTRAIT_MARKS } from "../qcut-independent-effect/portrait-mark-presets.js";
import {
	requiresBodyCamera,
	matteOptions,
} from "../qcut-independent-effect/vision-capture.js";

const profile = PORTRAIT_MARKS[0];
const ids = [115, 117, 63, 504];
const layout = ids
	.map(
		(id) => `['LumiAnimSeqLoadAndCrop_${id}-effect0']={
specify_1_1=true,position_1_1=Amaz.Vector2f(.5,.5),pivot_1_1=Amaz.Vector2f(.5,.5),
cropType_1_1=1,edgeType_1_1=3,opacity_1_1=1,scale_1_1=1,rotation_1_1=${id < 100 ? 0 : -37}}`
	)
	.join(",");
function key({
	name,
	from = 0,
	span = 1.5,
}: {
	name: string;
	from?: number;
	span?: number;
}) {
	return `['${name}#number']={{{.1,.1,.9,.9},{${from},${from + span}},{{0},{${span}}}}}`;
}
const keys = ids.flatMap((id, i) => {
	const prefix = "LumiAnimSeqLoadAndCrop_" + id + "-effect0#";
	const seq = key({
		name: prefix + "seqTime",
		from: i % 2 ? 1.5 : 0,
		span: i < 2 ? 22 / 30 : 1.5,
	});
	return i < 2
		? [seq]
		: [seq, key({ name: prefix + "globalOpacity", span: 1 })];
});
const script = Buffer.from(`local ae_attribute={${layout}}
 local ae_keyframes={${keys.join(",")},${key({ name: "LumiFill_76-effect1#opacity" })}}`);
function build({ speed }: { speed?: number }) {
	return portraitLumiGraph({
		profile,
		script,
		width: 480,
		height: 640,
		values: [speed],
		frameRate: 24,
		shaders: profile.shaders.map(() =>
			Buffer.from("varying vec2 v_uv; void main(){}")
		),
	});
}
describe("portrait health bars", () => {
	it("requests a matte and face capture and reuses one arrow strip across both hits", () => {
		expect(requiresBodyCamera({ profile })).toBe(true);
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait-effect",
			short: 360,
		});
		expect(profile.streams.map((s) => s.strips[0].frames)).toEqual([
			22, 45, 45,
		]);
		const graph = build({ speed: 1 });
		expect(graph.indices({ seconds: 0 }).streams).toEqual([0, 0, 0]);
		expect(graph.indices({ seconds: 0.25 }).streams).toEqual([15, 15, 0]);
		expect(graph.indices({ seconds: 0.75 }).streams).toEqual([0, 44, 0]);
		expect(graph.indices({ seconds: 1 }).streams).toEqual([15, 44, 15]);
		expect(graph.indices({ seconds: 1.5 }).streams).toEqual([0, 0, 0]);
		expect(build({}).indices({ seconds: 22 / 30 }).streams[0]).toBe(0);
		expect(() => graph.indices({ seconds: -1 })).toThrow();
	});
	it("composites the face arrow, rough edge, bar and screen arrow in separate spaces", () => {
		const g = build({ speed: 1 });
		expect(g.passes[0].uniforms.u_rotation).toBeCloseTo((-37 * Math.PI) / 180);
		expect(g.passes[1].inputs).toEqual(g.passes[0].inputs);
		const blur = g.passes.filter((p) => p.uniforms.blurSize === 19);
		expect(blur).toHaveLength(3);
		expect(blur[0]).toMatchObject({ width: 48, height: 64 });
		expect(blur[2].uniforms).toMatchObject({
			edgeOffset: 0.29,
			edgeSmooth: 0.35,
		});
		expect(g.passes.at(-1)?.inputs.foreground).toBe(3);
		const slot = g.passes.find((p) => p.inputs.foreground === 8)?.clockSlot;
		if (slot === undefined) throw new Error("Missing outline");
		const opacity = ({ seconds }: { seconds: number }) =>
			g.timing({ seconds, time: seconds, duration: 3 }).readFloatLE(32 * slot);
		expect(opacity({ seconds: 0.75 - 1 / 24 })).toBe(1);
		expect(opacity({ seconds: 0.75 })).toBe(0);
		const cut = { seconds: 1.5, time: 1.5, duration: 3 };
		expect(
			build({})
				.timing(cut)
				.readFloatLE(32 * slot)
		).toBe(0);
		expect(
			build({ speed: profile.defaultValue })
				.timing(cut)
				.readFloatLE(32 * slot)
		).toBe(1);
		expect(opacity({ seconds: 0.75 + 1 / 24 })).toBe(1);
	});
});
