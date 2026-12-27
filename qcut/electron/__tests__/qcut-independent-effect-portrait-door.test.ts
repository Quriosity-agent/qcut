// @vitest-environment node
import { describe, expect, it } from "vitest";
import { doorGraph } from "../qcut-independent-effect/portrait-door.js";
import { doorControls } from "../qcut-independent-effect/portrait-door-motion.js";
import {
	doorOutline,
	doorStream,
} from "../qcut-independent-effect/portrait-door-mesh.js";
import { doorSurface } from "../qcut-independent-effect/portrait-door-light.js";
import { PORTRAIT_DOOR } from "../qcut-independent-effect/portrait-door-presets.js";

const values = [0.33, 0.75, 0, 0.5];
const mask = new Uint8Array(512 * 512 * 4);
for (let i = 64; i < 448; i++)
	mask.fill(255, (512 * i + 128) * 4, (512 * i + 384) * 4);
const stream = { maskWidth: 128, maskHeight: 128, mask };
const matte = new Uint8Array(128 * 128).fill(255);
const tracks = [
	"LumiLayer_145-trs#scale#vector",
	"LumiLayer_146-trs-blend#scale#vector",
	"LumiLayer_95-trs-blend#scale#vector",
	"LumiLayer_142-trs-blend#opacity#number",
	"LumiLayer_95-trs-blend#opacity#number",
	"LumiLayer_96-trs-blend#u_doorop#number",
	"LumiVATPBR2#rotation#vector",
	"LumiVATPBR3#rotation#vector",
];
const script = Buffer.from(
	"local ae_keyframes={" +
		tracks
			.map((name) => '["' + name + '"]={{{0,0,1,1},{0,3},{{100,0},{100,90}}}}')
			.join(",") +
		"}"
);
const shaders = Array.from({ length: 16 }, () => Buffer.from("void main(){}"));
shaders[14] = Buffer.from(
	"uniform mat4 u_mvMat;uniform mat4 u_pMat;uniform float u_doorop;void main(){}"
);
shaders[15] = Buffer.from(
	"uniform mat4 u_Model; void main(){ vec3 normal=normalize(v_nDirWS); vec3 color=_f37(u_inputTexture, uv, point, mode).xyz; }"
);
describe("portrait doors", () => {
	it("repeats wood grain outside the rear panel UV bounds", () => {
		const source = doorSurface({ bytes: shaders[15] });
		expect(source).toContain("side==1?_f37(u_inputTexture");
	});

	it("pins the cutout, three finishes and eraser chain", () => {
		const [profile] = PORTRAIT_DOOR;
		expect(profile.name).toBe("循环开门");
		expect(
			profile.images.map(({ width, height }) => [width, height])[0]
		).toEqual([512, 512]);
		expect(profile.images).toHaveLength(4);
		expect(profile.shaders).toHaveLength(16);
		for (const file of [
			profile.script,
			profile.controller,
			...profile.shaders,
			...profile.images,
		])
			expect(file.sha256).toMatch(/^[a-f0-9]{64}$/);
		expect([
			profile.defaultValue,
			profile.secondaryDefault,
			...profile.extraControls.map(({ defaultValue }) => defaultValue),
		]).toEqual(values);
	});
	it("handles editor and unset controls independently", () => {
		expect(doorControls({ values: [] })).toEqual({
			speed: 1,
			thickness: 0.2,
			wood: -4,
			margin: 0,
		});
		expect(doorControls({ values })).toMatchObject({
			speed: 0.995,
			wood: -4,
			margin: 1,
		});
		expect(doorControls({ values: [0, 0, 0.5] })).toMatchObject({
			speed: 0.5,
			wood: -5,
			thickness: 0.02,
		});
		expect(doorControls({ values: [1, 1, 1, 1] })).toMatchObject({
			speed: 2,
			wood: -6,
			margin: 2,
		});
		expect(() => doorControls({ values: [1.1] })).toThrow();
		expect(() => doorControls({ values: [Number.NaN] })).toThrow();
	});
	it("advances each hinge one update behind its contour, retains shapes across duplicate reads and resets on rewind", () => {
		const { left, right, update } = doorStream(stream);
		const sample = ({
			time,
			multiple = false,
		}: {
			time: number;
			multiple?: boolean;
		}) => update({ matte, time, seconds: time, multiple });
		sample({ time: 0 });
		const first = left.clock({ angle: 0 });
		expect(first[2]).toBeCloseTo(-0.5, 1);
		expect(first[5]).toBe(-1);
		expect(right.clock({ angle: 0 })[2]).toBeCloseTo(1);
		sample({ time: 0.04, multiple: true });
		const captured = left.clock({ angle: 0 });
		expect(captured[5]).toEqual(first[2]);
		expect(captured[2]).toBeCloseTo(-1);
		sample({ time: 0.04 });
		expect(left.clock({ angle: 0 })).toEqual(captured);
		sample({ time: 0.1 });
		expect(left.clock({ angle: 0 })[5]).toEqual(captured[2]);
		expect(right.clock({ angle: 0 })[2]).toBeCloseTo(0.5, 1);
		sample({ time: 0 });
		expect(left.clock({ angle: 0 })).toEqual(first);
	});
	it("starts a two-face capture from the fallback silhouette and clears it on rewind", () => {
		const { left, right, update } = doorStream(stream);
		update({ matte, time: 0, seconds: 0, multiple: true });
		expect(right.clock({ angle: 0 })[2]).toBeCloseTo(0.5, 1);
		expect(left.clock({ angle: 0 })[2]).toBeCloseTo(-0.5, 1);
		update({ matte, time: 0.04, seconds: 0.04, multiple: false });
		expect(right.clock({ angle: 0 })[2]).toBeCloseTo(0.5, 1);
		update({ matte, time: 0, seconds: 0, multiple: false });
		expect(right.clock({ angle: 0 })[2]).toBeCloseTo(1);
	});
	it("freezes the inner backdrop with its panel while the distant layer stays live", () => {
		const graph = doorGraph({
			...stream,
			values,
			script,
			shaders,
			width: 480,
			height: 640,
		});
		const snapshots = graph.passes.filter((p) => p.history);
		expect(snapshots).toHaveLength(5);
		const live = graph.history[0].source;
		expect(graph.passes[live - 1].inputs.source).toBe(0);
		expect(graph.passes[live - 1].inputs.outsideImageTexture).toBeGreaterThan(
			0
		);
		const room = graph.passes.find(
			({ uniforms }) => uniforms.u_bgtexop === 5.8
		);
		const far = graph.passes.find(({ uniforms }) => uniforms.u_bgtexop === 0.6);
		expect(room?.inputs.u_sourceTexture).toBe(
			graph.passes.indexOf(snapshots[0]) + 1
		);
		expect(room).toMatchObject({ width: 456, height: 608 });
		expect(far?.inputs.u_sourceTexture).toBe(live);
		expect(graph.history.map((h) => h.source === 0)).toEqual([
			false,
			true,
			false,
			true,
			false,
		]);
		const writes = ({
			seconds,
			change,
		}: {
			seconds: number;
			change: number;
		}) => {
			graph.update({ bytes: matte, seconds });
			const data = graph.historyTiming({ seconds, duration: 4, change });
			return snapshots.map(({ clockSlot }) =>
				data.readFloatLE(clockSlot * 32 + 8)
			);
		};
		expect(writes({ seconds: 0, change: 0 })).toEqual([1, 1, 1, 1, 1]);
		expect(writes({ seconds: 0.25, change: 2 })).toEqual([1, 1, 1, 0, 0]);
		expect(writes({ seconds: 18 / 24, change: 2 })).toEqual([1, 1, 1, 0, 0]);
		expect(writes({ seconds: 19 / 24, change: 2 })).toEqual([0, 0, 0, 0, 0]);
		expect(writes({ seconds: 1, change: 2 })).toEqual([0, 0, 0, 0, 0]);
		expect(writes({ seconds: 1, change: 1 })).toEqual([0, 0, 0, 0, 0]);
		expect(writes({ seconds: 2, change: 0 })).toEqual([1, 1, 1, 1, 1]);
		expect(graph.geometry.length).toBeGreaterThan(0);
	});
	it("rejects malformed masks, shaders and incomplete bundles", () => {
		expect(() => doorOutline({ mask: new Uint8Array(32) })).toThrow();
		expect(() => doorOutline({ mask: new Uint8Array(mask.length) })).toThrow();
		expect(() =>
			doorSurface({ bytes: Buffer.from("void main(){}") })
		).toThrow();
		expect(() =>
			doorGraph({
				...stream,
				values,
				script,
				shaders: [],
				width: 480,
				height: 640,
			})
		).toThrow();
	});
});
