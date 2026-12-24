// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	isLumiAlbum,
	insertClock,
} from "../qcut-independent-effect/layer-album.js";
import { LAYER_ALBUM_PRESETS } from "../qcut-independent-effect/layer-album-presets.js";
import { signalPass } from "../qcut-independent-effect/layer-album-signal.js";
import { edgeFade } from "../qcut-independent-effect/layer-album-fault.js";
import {
	mountTexture,
	filmMount,
} from "../qcut-independent-effect/layer-album-mount.js";
import { silverRain } from "../qcut-independent-effect/layer-album-rain.js";
import { orbitSource } from "../qcut-independent-effect/layer-orbit.js";
import { layerVideoClock } from "../qcut-independent-effect/layer-session.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";

function fakePlan({
	width = 321,
	height = 179,
}: {
	width?: number;
	height?: number;
} = {}) {
	const graph = layerGraph({ width, height });
	const stages = Array.from({ length: 12 }, () =>
		Buffer.from("void main(){gl_FragColor=vec4(1.);}")
	);
	return { graph, width, height, values: [], stages };
}
describe("Lumi album material profiles", () => {
	it("keeps the Lumi and Seek album families disjoint", () => {
		expect(isLumiAlbum("backlight-focus")).toBe(false);
		expect(isLumiAlbum("album")).toBe(false);
		expect(new Set(LAYER_ALBUM_PRESETS.map((p) => p.effectId)).size).toBe(6);
		for (const profile of LAYER_ALBUM_PRESETS) {
			expect(isLumiAlbum(profile.kind)).toBe(true);
			for (const pin of [
				profile.fragment,
				...profile.stages,
				profile.animation,
				...profile.textures,
			]) {
				expect(pin.sha256).toMatch(/^[a-f\d]{64}$/);
				expect(pin.size).toBeGreaterThan(0);
			}
		}
	});
	it("selects the installed film frame for each authored canvas", () => {
		for (const [name, expected] of [
			["1_1", -5],
			["16_9", -2],
			["9_16", -2],
			["3_4", -5],
			["4_3", -5],
			["1.85_1", -2],
			["5.8", -4],
			["2.35_1", -4],
			["2_1", -3],
		] as const) {
			expect(mountTexture({ name })).toBe(expected);
		}
		expect(() => mountTexture({ name: "2_3" })).toThrow();
	});
	function mountScene({
		position,
		rotation,
	}: {
		position: string;
		rotation: string;
	}) {
		const projection = Buffer.from(
			"uniform mat4 u_mvMat; uniform mat4 u_pMat; void main(){gl_FragColor=vec4(1.);}"
		);
		const fields = [
			["position#vector", position],
			["rotation#number", rotation],
		]
			.map(
				([name, values]) =>
					`['LumiLayer_445-trs-blend#p0_${name}']={
 {{0,0,1,1},{0,3},{{${values}},{${values}}},{6417},{2}},
 {
 {0,0,1,1},{3,4},{{0},{0}}}
},`
			)
			.join("\n");
		const animation = Buffer.from(`local ae_attribute={
 ['LumiAnimSeqLoadAndCrop_445-effect0']={
 specify_9_16=true,position_9_16={0.5,0.5},pivot_9_16={0.5,0.5},cropType_9_16=0,edgeType_9_16=3,rotation_9_16=0,scale_9_16=1,opacity_9_16=1}}
 local ae_keyframes={${fields}}`);
		return { projection, animation };
	}
	it("keeps both sides of a subpixel film boundary on the same texels as the native projection", () => {
		const { projection, animation } = mountScene({
			position: "962.9759426633186,547.7761217308969,0",
			rotation: "-0.3860032905908105",
		});
		const plan = fakePlan({ width: 1080, height: 1920 });
		plan.stages[11] = projection;
		filmMount({ ...plan, animation });
		const { passes, timing } = plan.graph;
		const bytes = timing({ time: 0, seconds: 0, duration: 3 });
		const rows = passes.flatMap((pass, index) =>
			pass.uniforms.depth
				? [
						Array.from({ length: 6 }, (_, column) =>
							bytes.readFloatLE(index * 32 + column * 4)
						),
					]
				: []
		);
		expect(rows).toEqual([
			[
				0.0016983747482299805, -0.0006465911865234375, 1.0454288721084595,
				-0.00037925830110907555, 0.5880537629127502, -0.000213332794373855,
			],
			[
				0.00167161226272583, -0.002721548080444336, 0.7969818711280823,
				0.005369370803236961, 0.448302298784256, 0.0030202711932361126,
			],
			[
				0.0012860298156738281, -0.006653487682342529, 0.8188632130622864,
				-0.0002234610728919506, 0.460610568523407, -0.00012569685350172222,
			],
		]);
	});
	it("rotates the off-center film mount around its parent in output coordinates", () => {
		const { projection, animation } = mountScene({
			position: "960,540,0",
			rotation: "90",
		});
		for (const [width, height] of [
			[1080, 1920],
			[1920, 1080],
		]) {
			const plan = fakePlan({ width, height });
			plan.stages[11] = projection;
			filmMount({ ...plan, animation });
			const { passes, timing } = plan.graph;
			const offset = (passes.length - 1) * 32;
			const clocks = timing({ time: 0, seconds: 0, duration: 3 });
			expect(clocks.readFloatLE(offset)).toBeCloseTo(
				(0.797 * 5.25073) / 540,
				5
			);
			expect(clocks.readFloatLE(offset + 4)).toBeCloseTo(
				(0.797 * 0.8683407 * width) / (960 * height),
				5
			);
			expect(passes.at(-1)?.source).toContain("vec4(qClock.xy,-depth,1.)");
		}
		expect(orbitSource({ bytes: projection })).toContain(
			"vec4(0.,0.,-depth,1.)"
		);
	});
	it("rejects missing parent tracks before constructing a graph", () => {
		const plan = {
			...fakePlan(),
			animation: Buffer.from("local ae_attribute={['key']=1}"),
		};
		expect(() => filmMount(plan)).toThrow(/parent track/);
		expect(plan.graph.passes).toHaveLength(0);
	});
});
describe("Lumi composite timing", () => {
	it("wraps the rounded final movie sample without losing a decoder frame on seeks", () => {
		const signal = LAYER_ALBUM_PRESETS.find((p) => p.kind === "broken-signal");
		if (!signal) throw new Error("Missing signal layers.");
		const timing = { duration: 3 - 0.00001, speed: 0.72 };
		for (const clip of signal.clips) {
			const clock = layerVideoClock({
				clip,
				timing: { ...timing, wrapAtEnd: true },
				frameRate: 24,
			});
			for (const [index, expected] of [
				[93, 4],
				[45, 88],
				[136, 89],
				[91, 0],
				[92, 2],
				[46, 0],
				[47, 2],
				[137, 0],
				[93, 4],
			]) {
				expect(clock({ seconds: index / 24 }).index).toBe(expected);
			}
			const clamped = layerVideoClock({ clip, timing, frameRate: 24 });
			expect(clamped({ seconds: 91 / 24 }).index).toBe(88);
			expect(clamped({ seconds: 92 / 24 }).index).toBe(1);
		}
	});
	it("reconstructs the decoder delay on the first cycle after arbitrary seeks", () => {
		const frame = insertClock({ frameRate: 24, speed: 1 });
		expect(frame({ time: 1.875, seconds: 1.875 })).toBe(3);
		expect(frame({ time: 1.875, seconds: 4.875 })).toBe(4);
		expect(frame({ time: 1.75, seconds: 7.75 })).toBe(1);
		expect(frame({ time: 1.75, seconds: 1.75 })).toBe(0);
		expect(frame({ time: 1.72, seconds: 1.72 })).toBe(0);
	});
	it("retains the first decoder sample if each loop requests one identical frame", () => {
		const frame = insertClock({ frameRate: 12, speed: 2 });
		for (const index of [11, 29, 47])
			expect(frame({ time: 11 / 6, seconds: index / 12 })).toBe(2);
	});
	it("preserves finite vignette settings near the aspect threshold", () => {
		for (const aspect of [1 / 100, 0.1, 0.133333, 9 / 16, 0.95, 1]) {
			for (const midpoint of [0.18, 0.33, 0.68]) {
				const values = edgeFade({ midpoint, aspect });
				expect(values.every(Number.isFinite)).toBe(true);
				expect(values[2]).toBeGreaterThan(1);
			}
		}
	});
	it("quantizes each signal intermediate at half resolution before blitting", () => {
		for (const [width, height] of [
			[321, 179],
			[1, 1],
		]) {
			const plan = fakePlan({ width, height });
			const output = signalPass({
				...plan,
				source: 0,
				quality: (f) => f.time,
				strength: 0.5,
				sharpen: 0.01,
				size: 1,
				seed: (f) => 12 * f.time,
			});
			expect(output).toBe(8);
			const { passes, timing } = plan.graph;
			for (const pass of passes.slice(0, 7)) {
				expect(pass.width).toBe(Math.max(1, Math.floor(width / 2)));
				expect(pass.height).toBe(Math.max(1, Math.floor(height / 2)));
			}
			expect(passes[7].width).toBeUndefined();
			expect(passes[0].inputs.lutImageTexture).toBe(-1);
			expect(passes[2].inputs).toEqual({
				inputImageTexture: 1,
				blurImageTexture: 2,
			});
			const controls = timing({ time: 0.5, seconds: 9.5, duration: 12 });
			expect(controls.readFloatLE(0)).toBe(0.5);
			expect(controls.readFloatLE(3 * 32)).toBe(6);
		}
	});
	it("changes active rain layers only at their authored in and out points", () => {
		const channels = [
			"contrast",
			"complexity",
			"scale_y",
			"evolution",
			"offset_y",
			"sub_impact",
		];
		const names = [139, 172].flatMap((id) =>
			channels.map(
				(name) => "LumiTurbulentSpectrum_" + id + "-effect0#" + name + "#number"
			)
		);
		names.push(
			...[209, 220].map((id) => "LumiLayer_" + id + "-trs-blend#opacity#number")
		);
		const fields = names
			.map(
				(name) =>
					"['" + name + "']={{{0,0,1,1},{0,3},{{100},{100}},{6417},{1}}}"
			)
			.join(",");
		const plan = {
			...fakePlan(),
			animation: Buffer.from("local ae_keyframes={" + fields + "}"),
		};
		silverRain(plan);
		const { passes, timing } = plan.graph;
		const offset = (passes.length - 2) * 32;
		function active({ time }: { time: number }) {
			const clocks = timing({ time, seconds: time, duration: 3 });
			return [clocks.readFloatLE(offset), clocks.readFloatLE(offset + 4)];
		}
		expect(active({ time: 1 })).toEqual([1, 0]);
		expect(active({ time: 1.125 })).toEqual([1, 1]);
		expect(active({ time: 2.21 })).toEqual([0, 1]);
		expect(active({ time: 0 })).toEqual([1, 0]);
	});
});
