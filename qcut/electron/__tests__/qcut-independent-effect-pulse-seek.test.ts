// @vitest-environment node
import { lumiBinary } from "../qcut-independent-effect/lumi-host.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";
import { cutawayTime } from "../qcut-independent-effect/layer-pulse-cut.js";
import { describe, expect, it } from "vitest";
import {
	pulseSeekGraph,
	isPulseSeek,
	type PulseSeekMaterial,
} from "../qcut-independent-effect/layer-pulse-seek.js";
import { LAYER_PULSE_SEEK_PRESETS } from "../qcut-independent-effect/layer-pulse-seek-presets.js";
import {
	repeatRate,
	repeatVideoFrame,
} from "../qcut-independent-effect/layer-pulse-repeat.js";

const material: PulseSeekMaterial = {
	kind: "spectrum-phantom",
	width: 1920,
	height: 1080,
	frameRate: 24,
	values: [],
	shaders: Array.from({ length: 7 }, () => Buffer.from("void main(){}")),
};
function stamp(frame: number) {
	return { seconds: frame / material.frameRate, duration: 3 };
}
import {
	analogShutdown,
	shutdownPhase,
} from "../qcut-independent-effect/layer-pulse-shutdown.js";
describe("Seek feedback and motion profiles", () => {
	it("admits only registered, pinned packages", () => {
		for (const p of LAYER_PULSE_SEEK_PRESETS) {
			expect(isPulseSeek(p.kind)).toBe(true);
			for (const entry of [p.fragment, ...p.stages, ...p.textures]) {
				expect(entry.sha256).toMatch(/^[a-f0-9]{64}$/);
				expect(entry.size).toBeGreaterThan(0);
			}
		}
		expect(isPulseSeek("unknown")).toBe(false);
	});
	it("samples the preceding two-frame cycle without advancing on repeat", () => {
		const { clock, passes } = pulseSeekGraph({
			...material,
			values: [0.72, 0.34, 0.64, 0.42],
		});
		expect(
			[0, 1, 2, 2, 3, 4, 8].map((f) => clock(stamp(f)).slice(0, 2))
		).toEqual([
			[0, 2],
			[0, 3],
			[0.9, 2],
			[0.9, 2],
			[0.9, 3],
			[0.9, 2],
			[0, 2],
		]);
		expect(passes[11].inputs).toMatchObject({ u_lut0: -3, u_lut1: -4 });
		expect(passes[11].uniforms.u_intensity).toBeCloseTo(0.44);
		expect(passes[8].uniforms.u_step).toBeCloseTo(0.16);
	});
	it("finishes the phantom without allocating the last two targets", () => {
		const graph = pulseSeekGraph(material);
		if (!("history" in graph)) throw new Error("Missing phantom history.");
		const { passes, history } = graph;
		expect(passes).toHaveLength(13);
		expect(passes[12].inputs).toMatchObject({
			u_base: 0,
			shutter: 9,
			u_src0: 12,
		});
		expect(history.captures[0].source).toBe(10);
	});
	it.skipIf(process.platform !== "darwin")(
		"retains both byte roundings in the combined translucent composite",
		async () => {
			const shaders = [...material.shaders];
			shaders[6] = Buffer.from(
				"uniform sampler2D u_base; void main(){gl_FragColor=vec4(0.003,0.08,0.101,0.214);}"
			);
			const { passes } = pulseSeekGraph({ ...material, shaders });
			const finish = passes[12];
			const worker = openFrameWorker({
				width: 1,
				height: 1,
				file: await lumiBinary(),
				signal: new AbortController().signal,
				pixels: [Buffer.of(59, 21, 38, 111)],
				material: {
					textures: [{ width: 1, height: 1 }],
					passes: [{ ...finish, inputs: { u_base: 0, shutter: -1 } }],
				},
				prepare: () => Buffer.alloc(16),
			});
			const original = Buffer.of(60, 131, 27, 181);
			const over = ({ top, base }: { top: number[]; base: Uint8Array }) =>
				top.map((v, i) => Math.round(v + (base[i] * (255 - top[3])) / 255));
			const layer = [0.003, 0.08, 0.101, 0.214].map((v) => Math.round(v * 255));
			const frame = over({ top: layer, base: Buffer.of(59, 21, 38, 111) });
			try {
				expect(
					Array.from(
						await worker.draw({ input: original, seconds: 0, duration: 1 })
					)
				).toEqual(over({ top: frame, base: original }));
			} finally {
				await worker.close();
			}
		},
		90000
	);
	it("captures each frame at maximum phantom speed", () => {
		const { clock } = pulseSeekGraph(material);
		expect(clock(stamp(0))[0]).toBe(0);
		expect(clock(stamp(1)).slice(0, 2)).toEqual([0.9, 1]);
		expect(clock(stamp(0))[0]).toBe(0);
	});
	it("rejects an incomplete displacement shader before replay", () => {
		expect(() => pulseSeekGraph({ ...material, kind: "light-flow" })).toThrow(
			/feedback operations/
		);
	});
	it("resets both flow histories on jumps, duration changes, and backwards seeks", () => {
		const shaders = [...material.shaders];
		shaders[3] = Buffer.from(`
float h=(x+1.)*2.+(y+3.)*4.+fract(iTime)*5.;
vec2 base=p.xy+p.zw/17.;
delta=0.2*shift(base,h);
delta=(2.*base + 1.*delta)/3.;
`);
		shaders[4] = Buffer.from("color*=0.7; color+=0.3*sampled;");
		const { clock, passes } = pulseSeekGraph({
			...material,
			shaders,
			kind: "light-flow",
			values: [0, 0.3, 0.4, 0.5],
		});
		expect([0, 0, 1, 2, 7, 8, 3].map((f) => clock(stamp(f))[1])).toEqual([
			1, 1, 0, 0, 1, 0, 1,
		]);
		expect(clock({ ...stamp(4), duration: 5 })[1]).toBe(1);
		expect(passes[1].uniforms.u_alpha).toBe(0);
		expect(clock(stamp(1))[0]).toBe(0.041667);
		expect(passes[3].source).toContain(
			"fma(fract(iTime),5.,fma((x+1.),2.,(y+3.)*4.))"
		);
		expect(passes[3].source).toContain("fma(p.zw,vec2(1./17.),p.xy)");
		expect(passes[3].source).toContain(
			"delta=fma(vec2(0.2),shift(base,h),2.*base)/3."
		);
		expect(passes[4].source).toContain(
			"color=fma(vec4(0.3),sampled,0.7*color);"
		);
		expect(passes[4].uniforms.mydis).toBeCloseTo(1.3);
		expect(passes[6].uniforms.alpha).toBe(0.4);
	});
	it("distinguishes a paused lens clock from the unadjusted playback rate", () => {
		expect(repeatRate({})).toBe(1);
		expect(repeatRate({ speed: 0 })).toBe(0);
		expect(repeatRate({ speed: 0.125 })).toBeCloseTo(0.5);
		expect(repeatRate({ speed: 1 / 3 })).toBe(1);
		expect(repeatRate({ speed: 1 })).toBe(2);
	});
	it("primes the 30 fps overlay only on the first six second loop", () => {
		expect(
			[0, 1, 179, 180, 181, 359, 360].map((frame) =>
				repeatVideoFrame({ elapsed: frame / 30 })
			)
		).toEqual([0, 0, 178, 0, 1, 179, 0]);
	});
	it("reproduces the shutdown offsets without advancing a paused draw", () => {
		const { clock, indices } = analogShutdown({
			...material,
			kind: "analog-shutdown",
			frameRate: 12,
		});
		const frame = (i: number) => ({ seconds: i / 12, duration: 4 });
		expect(clock(frame(0)).slice(0, 2)).toEqual([0.01, 139 / 6000]);
		expect(clock(frame(0)).slice(0, 2)).toEqual([0.01, 139 / 6000]);
		expect(clock(frame(1)).slice(0, 2)).toEqual([0.08, 238 / 6000]);
		expect(clock(frame(2)).slice(0, 5)).toEqual([
			0.06,
			165 / 6000,
			0.005,
			0,
			180,
		]);
		expect(clock(frame(3)).slice(0, 4)).toEqual([0.06, 165 / 6000, 0.005, 1]);
		expect(indices(frame(3))).toEqual([4]);
		expect(indices(frame(0))).toEqual([9]);
		expect(clock(frame(0)).slice(0, 2)).toEqual([0.01, 139 / 6000]);
		expect(shutdownPhase({ seconds: 1.2 })).toBe(0);
	});
	it("preserves the authored speed at 24 fps cutaway boundaries", () => {
		for (const frame of [144, 1152, 2160]) {
			expect(cutawayTime({ seconds: frame / 24 })).toBeLessThan(1.5);
			expect(cutawayTime({ seconds: (frame + 1) / 24 })).toBeGreaterThan(1.5);
		}
		for (const frame of [504, 1008, 2016]) {
			expect(cutawayTime({ seconds: frame / 24 })).toBeGreaterThan(3.49);
			expect(cutawayTime({ seconds: (frame + 1) / 24 })).toBeLessThan(0.04);
		}
		expect(cutawayTime({ seconds: 6, speed: 1 / 3 })).toBe(1.5);
		expect(cutawayTime({ seconds: 0.5, speed: 0 })).toBe(0.25);
	});
	it("flips the rotated cutaway card vertically without flipping the base", () => {
		const fixed = "{k={{0,100},{1,100}},s={{hold=true}}}";
		const animation =
			Buffer.from(`local AE_Motion1 = {layer0={position={{x=540,y=960}},scale={{x=100,y=100}}}}
local AE_Motion2 = {layer0={position={{x=375,y=401}}}}
local AE_Opacity1 = {["ADBE Opacity_16"]=${fixed}}
local AE_Opacity2 = {["ADBE Brightness & Contrast 2-0001_2"]=${fixed},["ADBE Opacity_23"]=${fixed}}
local AE_Opacity3 = {["ADBE Opacity_12"]=${fixed}}`);
		const shaders = material.shaders.map(() =>
			Buffer.from("varying vec2 v_uv1; void main(){}")
		);
		const { passes, clock } = pulseSeekGraph({
			...material,
			kind: "cutaway-flash",
			shaders,
			animation,
		});
		expect(clock(stamp(0)).slice(4, 6)).toEqual([-165, 559]);
		for (const pass of passes.slice(4, 6)) {
			expect(pass).toMatchObject({ width: 1920, height: 1080 });
		}
		expect(passes[6].source).toContain("vec2(-p.y,-p.x)");
		expect(passes[3].source).toContain("(vUv-.5-qClock.xy)/qClock.z");
	});
	it("requires the camera package's animation table", () => {
		expect(() =>
			pulseSeekGraph({ ...material, kind: "cutaway-flash" })
		).toThrow(/animation/);
		expect(() => pulseSeekGraph({ ...material, kind: "lens-repeat" })).toThrow(
			/video/
		);
	});
});
