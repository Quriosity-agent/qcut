// @vitest-environment node
import { describe, expect, it } from "vitest";
import { glassPlan } from "../qcut-independent-effect/layer-glass-countdown.js";
import { LAYER_GLASS_COUNTDOWN_PRESETS } from "../qcut-independent-effect/layer-glass-countdown-presets.js";
import { animatedDigit } from "../qcut-independent-effect/layer-vat.js";
import { openLayerSession } from "../qcut-independent-effect/layer-session.js";

const [profile] = LAYER_GLASS_COUNTDOWN_PRESETS;
function triangle() {
	const points = Buffer.alloc(3 * 68);
	for (let j = 0; j < 3; j++) {
		points.writeFloatLE(2, j * 68);
		points.writeFloatLE(0.25, j * 68 + 12);
		points.writeFloatLE(0.75, j * 68 + 16);
		points.writeFloatLE(0.999, j * 68 + 24);
	}
	return Buffer.concat([
		Buffer.from("6e587acf1800000033000000", "hex"),
		points,
		Buffer.from("5f2c286b1600000003000000000001000200", "hex"),
	]);
}
const curves = [
	["LumiLayer_63-trs#scale#vector", 103],
	["LumiLayer_60-trs#scale#vector", 103],
	["LumiLayer_63-trs#p0_scale#vector", 100],
	["LumiVATCountOne_58-effect0#camFOVOffset#number", -0.25],
	["LumiOpticsCompensation_66-effect0#fov#number", 0],
] as const;
const animation = Buffer.from(
	`local ae_keyframes={${curves.map(([name, value]) => `["${name}"]={{{0,0,1,1},{0,1},{{${value}},{${value}}},{6417},{1}}}`).join(",")}}`
);
function scene({
	values = [],
	width = 320,
	height = 180,
}: {
	values?: number[];
	width?: number;
	height?: number;
} = {}) {
	const fragment = Buffer.from("varying vec2 uv0;void main(){}");
	const plane = Buffer.from(
		"uniform mat4 u_mvMat;uniform mat4 u_pMat;uniform float u_alpha;void main(){}"
	);
	const stages = profile.stages.map(({ file, size }, i) => {
		if (i === 2) return plane;
		if (file.endsWith(".model")) return triangle();
		if (file.endsWith(".texture")) return Buffer.alloc(size);
		return fragment;
	});
	return {
		width,
		height,
		values,
		profile,
		data: {
			fragment,
			stages,
			textures: [],
			animation,
			kernel: undefined,
			kernelVertex: undefined,
		},
	};
}
describe("glass countdown", () => {
	it("decodes signed half offsets and preserves UV coordinates", () => {
		const texture = Buffer.alloc(31 * 6);
		texture.writeUInt16LE(0x3c00);
		texture.writeUInt16LE(0xbc00, 2);
		texture.writeUInt16LE(0x3800, 4);
		const { atlas, geometry } = animatedDigit({
			mesh: triangle(),
			texture,
			width: 1,
			height: 31,
			frames: 31,
		});
		expect([0, 12, 24, 36].map((i) => atlas.pixels.readFloatLE(i))).toEqual([
			1, -1, 0.5, 2,
		]);
		expect(geometry.points.readFloatLE(8)).toBe(0.25);
		expect(geometry.points.readFloatLE(12)).toBe(0.75);
	});
	it("rejects truncated geometry, invalid index and non-finite offsets", () => {
		const mesh = triangle(),
			texture = Buffer.alloc(31 * 6),
			item = { mesh, texture, width: 1, height: 31, frames: 31 };
		expect(() =>
			animatedDigit({ ...item, mesh: mesh.subarray(0, -1) })
		).toThrow("Invalid effect triangle count.");
		mesh.writeUInt16LE(3, mesh.length - 2);
		expect(() => animatedDigit(item)).toThrow(/index/);
		texture.writeUInt16LE(0x7c00);
		expect(() => animatedDigit({ ...item, mesh: triangle() })).toThrow(
			/offset/
		);
		expect(() =>
			animatedDigit({ ...item, mesh: triangle(), height: 62 })
		).toThrow(/animation/);
	});
	it("selects digits by the stretched duration and replays jumps deterministically", () => {
		const { graph, images, video } = glassPlan(scene());
		const digits = graph.passes.filter((p) => p.mesh);
		expect(digits.every((p) => p.depthClear === "transparent-replace")).toBe(
			true
		);
		expect(digits.map((p) => p.inputs.positions)).toEqual([-3, -4, -5]);
		for (const [seconds, active] of [
			[0.5, 0],
			[2.5, 2],
			[1.5, 1],
			[3.2, -1],
			[0.5, 0],
		]) {
			const timing = graph.timing({ seconds, duration: 3.3, time: 0 });
			expect(
				digits.map((p) => timing.readFloatLE(32 * (p.enabledSlot ?? -1)))
			).toEqual(digits.map((_, i) => Number(i === active)));
		}
		const frame = { seconds: 37 / 12, duration: 4, time: 0 };
		expect(images(frame)).toEqual([76]);
		expect(video(frame)).toEqual([74]);
		expect(images({ seconds: 0.125, duration: 2, time: 0 })).toEqual([4]);
	});
	it("moves the final digit in depth on either side of default size", () => {
		for (const [size, delta] of [
			[0.375, 0],
			[0, -0.7 / 6],
			[1, 0.25],
		]) {
			const { graph } = glassPlan(
				scene({ values: [0.5, 0, size], width: 180, height: 320 })
			);
			const digit = graph.passes.filter((p) => p.mesh)[2];
			const clock = graph.timing({ seconds: 2.5, duration: 3.3, time: 0 });
			expect(clock.readFloatLE(32 * digit.clockSlot + 20)).toBeCloseTo(
				2.7 + delta
			);
			expect(
				graph.passes.some((p) => "u_inverseGammaCorrection" in p.uniforms)
			).toBe(false);
		}
	});
	it("rejects malformed data textures before opening any worker", async () => {
		const session = scene();
		const plan = glassPlan(session);
		await expect(
			openLayerSession({
				...session,
				...plan,
				frameRate: 24,
				signal: new AbortController().signal,
				atlases: [{ width: 2, height: 1, pixels: Buffer.alloc(4) }],
			})
		).rejects.toThrow(/data texture/);
	});
});
