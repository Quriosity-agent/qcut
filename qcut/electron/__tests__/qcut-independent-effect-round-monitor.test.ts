// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	monitorClipIndex,
	monitorGraph,
} from "../qcut-independent-effect/seek-round-monitor.js";
import { SEEK_ROUND_MONITOR_PRESETS } from "../qcut-independent-effect/seek-round-monitor-presets.js";

const [profile] = SEEK_ROUND_MONITOR_PRESETS;
const empty = Buffer.from("void main(){}");
function create({
	points = 91,
	values = [],
}: {
	points?: number;
	values?: number[];
} = {}) {
	const path = Array.from(
		{ length: points },
		(_, i) => "{x=" + (602.5 + i * 720) + ",y=941}"
	).join(",");
	const comp = Buffer.from(
		"local CompFromAE={frameRate=30,layer0={position={" + path + "}}}"
	);
	const animation = Buffer.from(`local AE={
 horizontalIntensity_13={k={{0,.3}},s={}},
 verticalIntensity_13={k={{0,.2}},s={}}
 }`);
	return monitorGraph({
		width: 1280,
		height: 720,
		values,
		data: {
			fragment: empty,
			stages: profile.stages.map((_, i) =>
				i === profile.stages.length - 1 ? comp : empty
			),
			textures: [Buffer.of(0), Buffer.of(0)],
			animation,
			kernel: undefined,
			kernelVertex: undefined,
		},
	});
}

describe("round monitor", () => {
	it("decodes packed text alongside 25 and 30 fps maps", () => {
		expect(profile.clips.map(({ fps }) => fps)).toEqual([30, 25, 30, 30]);
		expect(profile.clips[0].packed).toBe(true);
		expect(profile.clips[3].packed).toBe(true);
		const { passes } = create();
		expect(passes).toHaveLength(15);
		expect(passes[0]).toMatchObject({
			width: 375,
			height: 375,
			inputs: { u_inputTex: -4 },
		});
		expect(passes[1]).toMatchObject({
			width: 600,
			height: 600,
			inputs: { u_inputTex: -5 },
		});
		expect(passes.slice(11, 14).map(({ inputs }) => inputs.u_dateTex)).toEqual([
			-3, -6, -2,
		]);
		expect(passes[14].inputs).toEqual({ original: 0, rendered: 14 });
	});
	it("uses clip zero at a loop boundary reached between output frames", () => {
		const at = ({ frame }: { frame: number }) =>
			monitorClipIndex({
				seconds: frame / 24,
				frameRate: 24,
				speed: 1.25,
				fps: 30,
				frames: 90,
			});
		expect(at({ frame: 116 })).toBe(0);
		expect(at({ frame: 117 })).toBe(2);
		expect(at({ frame: 1556 })).toBe(0);
		expect(at({ frame: 116 })).toBe(0);
		expect(
			monitorClipIndex({
				seconds: 23 / 15,
				frameRate: 15,
				speed: 2,
				fps: 30,
				frames: 90,
			})
		).toBe(0);
	});
	it("primes only the initial traversal and reproduces seek order", () => {
		const at = ({ elapsed }: { elapsed: number }) =>
			profile.clips.map(({ frames, fps }) =>
				monitorClipIndex({
					seconds: elapsed,
					speed: 1,
					frameRate: 24,
					fps,
					frames,
				})
			);
		expect(at({ elapsed: 0 })).toEqual([0, 0, 0, 0]);
		expect(at({ elapsed: 0.11 })).toEqual([2, 1, 2, 2]);
		expect(at({ elapsed: 3.11 })).toEqual([3, 2, 3, 3]);
		expect(at({ elapsed: 5.99999 })).toEqual([89, 74, 89, 89]);
		expect(at({ elapsed: 6 })).toEqual([0, 0, 0, 0]);
		expect(at({ elapsed: 0.11 })).toEqual([2, 1, 2, 2]);
	});
	it("interpolates the camera position independently of both displacement maps", () => {
		const graph = create();
		const controls = graph.timing({ seconds: 0.5, time: 0.5, duration: 3 });
		expect(controls.readFloatLE(3 * 32)).toBeCloseTo(15.003 / 1280, 6);
		expect(controls.readFloatLE(3 * 32 + 4)).toBeCloseTo(-1 / 720, 6);
		expect(controls.readFloatLE(10 * 32 + 8)).toBeCloseTo(0.003);
		expect(controls.readFloatLE(10 * 32 + 12)).toBeCloseTo(0.002);
		expect(() => create({ points: 89 })).toThrow(/motion track/);
	});
	it("respects zeros instead of applying the startup controls", () => {
		const { passes } = create({ values: Array(9).fill(0) });
		expect(passes[2].uniforms.u_intensity).toBe(0);
		expect(passes[4].uniforms.u_intensity).toBe(0);
		expect(passes[5].uniforms.u_intensity).toBe(0);
		expect(passes[7].uniforms.u_opacity).toBe(0);
		expect(passes[8].uniforms.u_horizontalIntensity).toBe(0);
		expect(passes[13].uniforms.u_dateTexOpacity).toBe(0);
	});
});
