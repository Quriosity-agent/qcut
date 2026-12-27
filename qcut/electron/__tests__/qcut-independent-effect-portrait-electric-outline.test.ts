// @vitest-environment node
import { describe, expect, it } from "vitest";
import { pencilReader } from "../qcut-independent-effect/matte-pencil.js";
import {
	electricOutlineControls,
	electricOutlineGraph,
} from "../qcut-independent-effect/portrait-electric-outline.js";
import { PORTRAIT_ELECTRIC_OUTLINE } from "../qcut-independent-effect/portrait-electric-outline-presets.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";

const grid = { width: 128, height: 176 };
const values = [0.75, 0.65, 0.75, 0.11, 0.2, 0.7, 0.7];
const settings = {
	width: 480,
	height: 640,
	maskWidth: grid.width,
	maskHeight: grid.height,
	values,
	shaders: Array.from({ length: 6 }, () =>
		Buffer.from("void main(){gl_FragColor=vec4(1.);}")
	),
	script: Buffer.from(
		'local ae_attribute={["ADBE_IE_5f0fb2e90c74662fd2438aa-0006_0_0"]={{{0.33,0,0.66,1},{0,84},{{0},{100}}}}}'
	),
};
function matte() {
	const mask = new Uint8Array(grid.width * grid.height);
	for (let y = 20; y < 130; y++)
		mask.fill(255, y * grid.width + 20, y * grid.width + 100);
	return mask;
}
describe("electric portrait outline", () => {
	it("uses only the portrait matte, the two pinned tables and all seven controls", () => {
		const [profile] = PORTRAIT_ELECTRIC_OUTLINE;
		expect(profile.effectId).toBe("7408091292212710671");
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait",
			short: 128,
		});
		expect(profile.images.map(({ width, height }) => [width, height])).toEqual([
			[289, 374],
			[200, 20],
		]);
		expect([
			profile.defaultValue,
			profile.secondaryDefault,
			...profile.extraControls.map(({ defaultValue }) => defaultValue),
		]).toEqual(values);
		expect(profile.shaders).toHaveLength(6);
		for (const file of [
			profile.script,
			profile.controller,
			...profile.images,
			...profile.shaders,
		])
			expect(file.sha256).toMatch(/^[a-f0-9]{64}$/);
	});
	it("keeps material defaults distinct from explicitly passing zero", () => {
		expect(electricOutlineControls({ values: [] })).toMatchObject({
			duration: 0.5,
			light: 2,
			distortion: 2,
			size: 1,
			intensity: 0.7,
		});
		expect(electricOutlineControls({ values: Array(7).fill(0) })).toMatchObject(
			{ duration: 0, light: 0, distortion: 0.6, size: 0, intensity: 0 }
		);
		expect(electricOutlineControls({ values })).toMatchObject({
			duration: 1.25,
			light: 1.5,
			spread: 2,
			color: 0.11,
		});
		expect(electricOutlineControls({ values }).distortion).toBeCloseTo(2.16);
		for (const x of [NaN, Infinity, -1, 1.1])
			expect(() => electricOutlineControls({ values: [x] })).toThrow();
	});
	it("shares the contour centreline while retaining the pencil's original eight-pixel width", () => {
		const bytes = matte();
		const sample = ({ strokeWidth }: { strokeWidth?: number }) => {
			const slots = new Float32Array(8192);
			const read = pencilReader({ ...grid, strokeWidth });
			const { inner } = read({ bytes, slots, progress: 1 });
			return {
				inner,
				mid: (slots[0] + slots[2]) / 2,
				width: Math.hypot(slots[0] - slots[2], slots[1] - slots[3]),
			};
		};
		const pencil = sample({}),
			line = sample({ strokeWidth: 2.6 });
		expect(pencil).toEqual(sample({ strokeWidth: 8 }));
		expect(line.inner).toBe(pencil.inner);
		expect(line.mid).toBeCloseTo(pencil.mid);
		expect(line.width / pencil.width).toBeCloseTo(2.6 / 8);
		expect(() => pencilReader({ ...grid, strokeWidth: NaN })).toThrow();
	});
	it("animates the expanded line and clears the retained geometry when the subject leaves", () => {
		const graph = electricOutlineGraph(settings);
		const bytes = matte();
		function at({ seconds }: { seconds: number }) {
			graph.update({ seconds, bytes });
			const data = graph.timing({ seconds, duration: 3, time: seconds });
			return {
				count: data.readFloatLE(0) - data.readFloatLE(4),
				core: data.readFloatLE(64),
				halo: data.readFloatLE(96),
			};
		}
		const first = at({ seconds: 0.25 }),
			last = at({ seconds: 2 });
		expect(first.count).toBeGreaterThan(0);
		expect(last.count).toBeGreaterThan(first.count);
		expect(first.core).toBeCloseTo(-0.388889);
		expect(first.halo).toBeCloseTo(0.486111);
		expect(at({ seconds: 0.25 })).toEqual(first);
		bytes.fill(0);
		expect(at({ seconds: 2 }).count).toBe(0);
		expect(graph.passes.filter(({ width }) => width === 120)).toHaveLength(10);
		expect(graph.passes.at(-1)?.inputs).toMatchObject({
			oriTex: 0,
			combineLut: -3,
			colorTex: -4,
		});
		expect(() => electricOutlineGraph({ ...settings, shaders: [] })).toThrow();
	});
});
