// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createSkinPlane } from "../qcut-independent-effect/portrait-skin-plane.js";
import { strobeGraph } from "../qcut-independent-effect/portrait-strobe.js";
import { PORTRAIT_STROBE } from "../qcut-independent-effect/portrait-strobe-presets.js";

const width = 480,
	height = 640;
const shaders = Array.from({ length: 4 }, () =>
	Buffer.from("uniform float intensity;void main(){}")
);
function keyframes({
	first = 100,
	end = 12,
}: {
	first?: number;
	end?: number;
} = {}) {
	const tracks = [first, 50].map(
		(peak, index) =>
			'["ADBE_Opacity_' +
			(index + 1) +
			'"]={[1]={{0,33},{0,33},0,0},[2]={{0,33},{0,33},' +
			end +
			"," +
			peak +
			"}}"
	);
	return Buffer.from("local ae_attribute={" + tracks.join(",") + "}");
}
const options = {
	width,
	height,
	shaders,
	script: keyframes(),
	values: [0.6, 0.25],
};

describe("dual portrait masks", () => {
	it("starts one auxiliary worker on demand, flips scanlines and releases it once", async () => {
		const input = new Uint8Array(width * height * 4);
		let launches = 0;
		let disposed = 0;
		const bytes = new Uint8Array(128 * 176);
		bytes[1] = 83;
		bytes[175 * 128] = 177;
		const plane = createSkinPlane({
			width,
			height,
			start() {
				launches++;
				return {
					async render({ rgba }) {
						expect(rgba).toBe(input);
						return {
							width: 128,
							height: 176,
							bytes,
							orientation: "bottom-left",
						};
					},
					async dispose() {
						disposed++;
					},
				};
			},
		});
		expect(plane.texture).toEqual({ width: 128, height: 176, stream: true });
		expect(launches).toBe(0);
		const first = await plane.prepare({ input });
		expect(first.readUInt32LE()).toBe(0xb1b1b1b1);
		expect(first.readUInt32LE((175 * 128 + 1) * 4)).toBe(0x53535353);
		bytes.fill(0);
		expect(await plane.prepare({ input })).toBe(first);
		expect(first.some(Boolean)).toBe(false);
		expect(launches).toBe(1);
		await Promise.all([plane.close(), plane.close()]);
		expect(disposed).toBe(1);
		await expect(plane.prepare({ input })).rejects.toThrow(/closed/);
	});
	it("validates orientation before upload and skips startup when unused", async () => {
		let active = false;
		const start = () => {
			active = true;
			return {
				async render() {
					return {
						width: 128,
						height: 176,
						bytes: new Uint8Array(128 * 176),
						orientation: "top-left" as const,
					};
				},
				async dispose() {
					active = false;
				},
			};
		};
		const opts = { width, height, start };
		const unused = createSkinPlane(opts);
		await unused.close();
		expect(active).toBe(false);
		const plane = createSkinPlane(opts);
		await expect(plane.prepare({ input: new Uint8Array(0) })).rejects.toThrow(
			/layout/
		);
		expect(active).toBe(true);
		await plane.close();
		expect(active).toBe(false);
	});
});
describe("portrait strobe", () => {
	it("pins both grading paths and the full flash sequence", () => {
		const [profile] = PORTRAIT_STROBE;
		expect(profile.name).toBe("闪光灯 III");
		expect(profile.requiresMatte && profile.requiresSkin).toBe(true);
		expect(profile.images).toHaveLength(6);
		expect(profile.shaders).toHaveLength(4);
		expect(profile.streams).toHaveLength(2);
		for (const stream of profile.streams) {
			expect(stream.strips[0]).toMatchObject({
				width: 960,
				height: 720,
				frames: 24,
				startIndex: 1,
			});
			expect(stream.hold).toBe(true);
		}
		for (const file of [
			profile.script,
			profile.controller,
			...profile.shaders,
			...profile.images,
			...profile.streams.flatMap(({ strips }) => strips[0]),
		])
			expect(file.sha256).toMatch(/^[a-f0-9]{64}$/);
	});
	it("keeps skin grading independent from the two animated exposure layers", () => {
		const graph = strobeGraph(options);
		expect(graph.passes).toHaveLength(6);
		const [skin, first, dark, second, light] = graph.passes;
		expect(skin.inputs).toMatchObject({ inputTexture: 0, skinSegTexture: -2 });
		expect(skin.uniforms.intensity).toBe(0.25);
		expect(first.inputs).toMatchObject({
			mattingTexture: -1,
			filterHumanTexture: -6,
		});
		expect(second.inputs).toMatchObject({
			mattingTexture: -1,
			filterHumanTexture: -8,
		});
		expect([dark.inputs._MainTex, light.inputs._MainTex1]).toEqual([-9, -10]);
		expect([dark.uniforms.intensity, light.uniforms.intensity]).toEqual([
			0.6, 0.6,
		]);
		const opacity = ({ seconds }: { seconds: number }) => {
			const data = graph.timing({ seconds, duration: 4, time: seconds });
			return [first, second].map(({ clockSlot }) =>
				data.readFloatLE(clockSlot * 32)
			);
		};
		const mid = opacity({ seconds: 0.625 });
		expect(mid[0]).toBeCloseTo(0.3, 3);
		expect(mid[1]).toBeCloseTo(0.15, 3);
		expect(opacity({ seconds: 1.25 })).toEqual([0, 0]);
		expect(opacity({ seconds: 3 })).toEqual([0, 0]);
		expect(opacity({ seconds: 0.625 })).toEqual(mid);
	});
	it("rejects invalid controls, missing shaders, invalid percentages and duplicate timestamps", () => {
		expect(() => strobeGraph({ ...options, values: [NaN] })).toThrow();
		expect(() => strobeGraph({ ...options, shaders: [] })).toThrow();
		expect(() =>
			strobeGraph({ ...options, script: keyframes({ first: 101 }) })
		).toThrow();
		expect(() =>
			strobeGraph({ ...options, script: keyframes({ end: 0 }) })
		).toThrow();
	});
});
