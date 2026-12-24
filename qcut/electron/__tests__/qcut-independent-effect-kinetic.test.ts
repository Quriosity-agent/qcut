// @vitest-environment node
import { kineticSmoothing } from "../qcut-independent-effect/layer-kinetic-track.js";
import { describe, expect, it } from "vitest";
import {
	isKinetic,
	kineticGraph,
	type KineticKind,
} from "../qcut-independent-effect/layer-kinetic.js";
import { LAYER_KINETIC_PRESETS } from "../qcut-independent-effect/layer-kinetic-presets.js";
import type { LayerGraph } from "../qcut-independent-effect/layer-composition.js";

function build({
	kind,
	channels,
	values = [],
}: {
	kind: KineticKind;
	channels: Record<string, number | number[]>;
	values?: number[];
}) {
	const rows = Object.entries(channels).map(([name, value]) => {
		const type = Array.isArray(value) ? "vector" : "number";
		const v = Array.isArray(value) ? value.join(",") : value;
		return (
			"['" +
			name +
			"#" +
			type +
			"']={{{0,0,1,1},{0,3},{{" +
			v +
			"},{" +
			v +
			"}},{6417},{2}}}"
		);
	});
	return kineticGraph({
		kind,
		width: 1080,
		height: 1920,
		frameRate: 24,
		values,
		animation: Buffer.from("local ae_keyframes = {" + rows.join(",") + "}"),
		stages: Array.from({ length: 12 }, () => Buffer.from("varying vec2 uv0;")),
	});
}
function frame({
	graph,
	seconds = 0,
	time = seconds,
}: {
	graph: LayerGraph;
	seconds?: number;
	time?: number;
}) {
	const bytes = graph.timing({ seconds, time, duration: 4 });
	return graph.passes.map((_, p) =>
		Array.from({ length: 8 }, (_, k) => bytes.readFloatLE(p * 32 + 4 * k))
	);
}
describe("Independent kinetic compositions", () => {
	it("binds each graph to unique pinned shaders and animation data", () => {
		expect(isKinetic("orbit-glow")).toBe(false);
		const resources = new Set();
		for (const p of LAYER_KINETIC_PRESETS) {
			expect(isKinetic(p.kind)).toBe(true);
			expect(resources.has(p.effectId)).toBe(false);
			resources.add(p.effectId);
			for (const pin of [p.fragment, p.animation, ...p.stages, ...p.textures]) {
				expect(pin.size).toBeGreaterThan(0);
				expect(pin.sha256).toMatch(/^[a-f0-9]{64}$/);
			}
			expect(() =>
				kineticGraph({
					kind: p.kind,
					width: 2,
					height: 2,
					values: [],
					stages: [],
				})
			).toThrow(/composition track/);
		}
	});
	it("damps camera motion between displayed frames and resets at clip start", () => {
		const { graph } = build({
			kind: "punch-pull",
			values: [0.5, 0.5],
			channels: {
				"LumiLayer_16-trs#position": [360, 640],
				"LumiLayer_16-trs#scale": [100, 100],
				"LumiLayer_41-trs-blend#position": [360, 640],
				"LumiLayer_41-trs-blend#scale": [100, 100],
				"LumiLayer_41-trs-blend#opacity": 0,
				"LumiRadialBlur_41-effect1#amount": 0,
				"LumiOpticsCompensation_41-effect2#fov": 0,
				"LumiOpticsCompensation_41-effect3#fov": 0,
				"LumiGlow_20-effect0#threshold": 1,
				"LumiGaussianBlur_20-effect1#intensity": 0,
			},
		});
		const first = frame({ graph });
		expect(first[0][2]).toBeCloseTo((346.585 + 360) / 1440, 5);
		expect(first[6][7]).toBe(0.5);
		const loop = frame({ graph, seconds: 1 / 24, time: 0 });
		expect(loop[0][2]).toBeCloseTo((first[0][2] + 0.5) / 2, 5);
		expect(loop[6][7]).toBe(0.25);
		const target = frame({ graph, seconds: 10 / 24 });
		expect(target[6][7]).toBe(2 ** -11);
		expect(frame({ graph, seconds: 10 / 24 })).toEqual(target);
		expect(frame({ graph, seconds: 1 / 24 })).toEqual(loop);
		expect(frame({ graph, seconds: 10 / 24 })).toEqual(target);
		expect(frame({ graph })).toEqual(first);
	});
	it("preserves separate zoom axes, shutter tint and the 300ms release", () => {
		const { graph } = build({
			kind: "punch-zoom",
			values: [0.5, 0.25],
			channels: {
				"AE_Transform_354-effect0#position_x": 540,
				"AE_Transform_354-effect0#position_y": 540,
				"AE_Transform_354-effect0#scale_x": 200,
				"AE_Transform_354-effect0#scale_y": 150,
				"AdjustGlow_356-effect0#glowIntensity": 2,
				"Radial_Blur_Root_356-effect1#Center_X": 0.125,
				"Radial_Blur_Root_356-effect1#Center_Y": 0.25,
				"Radial_Blur_Root_356-effect1#Amount": 30,
			},
		});
		const release = frame({ graph, seconds: 3.85, time: 0.85 });
		expect(release[0].slice(0, 2)).toEqual([1.5, 1.25]);
		expect(release[4][0]).toBe(1.5);
		expect(release[5].slice(0, 3)).toEqual([15, 0.125, 0.25]);
		expect(graph.passes[5].sourceAlpha).toBe(true);
	});
	it("keeps displacement, noise frequency and directional taps independent", () => {
		const { graph, timing } = build({
			kind: "twist-zoom",
			values: [0.25, 0.125, 0.5, 0.5, 1],
			channels: {
				"LumiDirectionBlur_45-effect0#intensity": 15,
				"TurbulenceDisplacement_45-effect1#size": 0.25,
				"TurbulenceDisplacement_45-effect1#quantity": 3,
				"TurbulenceDisplacement_45-effect1#complexity": 2.5,
				"AE_Transform_45-trs#scale": [110, 90],
			},
		});
		expect(timing).toMatchObject({ initialSpeed: 2.25 });
		const clocks = frame({ graph });
		expect(clocks[0][0]).toBe(7);
		expect(clocks[1].slice(0, 2)).toEqual([1.5, 2.5]);
		expect(clocks[2].slice(0, 2)).toEqual([1.5, 0.03125]);
		expect(graph.passes[1]).toMatchObject({ width: 270, height: 480 });
	});
	it("uses a 32 by 32 pin mesh followed by two downsampled glow passes", () => {
		const { graph } = build({
			kind: "flare-pulse",
			values: [1, 1, 0.5, 0.75],
			channels: {
				"AE_Transform_92-trs#p0_position": [540, 960, 0],
				"lumi_bezier_deformation_93-effect0#LeftBottomTangent": [-0.25, 0.333],
				"lumi_bezier_deformation_93-effect0#LeftTopTangent": [-0.5, 0.667],
				"lumi_bezier_deformation_93-effect0#RightBottomTangent": [1.25, 0.333],
				"lumi_bezier_deformation_93-effect0#RightTopTangent": [1.5, 0.667],
				"LumiDirectionBlur_94-effect0#intensity": 14,
				"LuaExposure_95-effect1#exposure": 0.5,
				"S_Glow_96-effect0#brightness": 1,
			},
		});
		const pairs = graph.passes.filter((p) => p.uniforms.ColorRadius);
		expect(pairs).toHaveLength(8);
		for (const pass of pairs) {
			expect(pass.uniforms.ColorRadius).toEqual(
				[24, 28.8, 33.6, 24].map(Math.fround)
			);
			expect(pass.uniforms.ColorSigma).toHaveLength(4);
		}
		expect(graph.passes[1].mesh).toEqual({ vertices: 1024, indices: 5766 });
		expect(graph.passes[1].uniforms.u_HorizontalStretchIntensity).toBe(0.75);
		expect(frame({ graph })[1].slice(0, 4)).toEqual([-0.25, -0.5, 1.25, 1.5]);
		expect(
			graph.passes.filter((p) => p.width === 240 && p.height === 426)
		).toHaveLength(10);
	});
	it("reconstructs both 2D shutter endpoints before the six-tap interpolation", () => {
		const { graph } = build({
			kind: "kinetic-spin",
			values: [0.7, 0.35],
			channels: {
				"LuaRadialBlur_633-effect0#amount": 20,
				"lumi_motion_blur_2d_633-effect1#vIntensity": 0.5,
				"lumi_motion_blur_2d_633-effect1#position": [0.75, 0.5],
				"lumi_motion_blur_2d_633-effect1#ae_pre_position": [0.5, 0.5],
				"lumi_motion_blur_2d_633-effect1#rotate": 360,
				"lumi_motion_blur_2d_633-effect1#ae_pre_rotate": 300,
				"lumi_motion_blur_2d_633-effect1#scale_x": 1,
				"lumi_motion_blur_2d_633-effect1#ae_pre_scale_x": 1.5,
				"LumiTritone_635-effect0#oriAlpha": 1,
				"AE_Transform_635-trs#opacity": 0,
				"S_Glow_637-effect0#brightness": 0,
			},
		});
		expect(frame({ graph })[1]).toEqual([
			0.1875, 0, 0.75, 390, 0.125, 0, 1, 360,
		]);
	});
	it("scales each right corner about its own origin", () => {
		const { graph } = build({
			kind: "prism-bounce",
			values: [0.5, 1, 0, 0.5, 0.5],
			channels: {
				"LumiLayer_221-trs#position": [540, 960],
				"LumiLayer_221-trs#scale": [100, 100],
				"LumiLayer_221-trs#rotation": 180,
				"TurbulenceDisplacement_222-effect0#size": 0.5,
				"TurbulenceDisplacement_222-effect0#evolution": 90,
				"LumiCornerPin_222-effect1#rightUpVertex": [1.5, 0.5],
				"LumiCornerPin_222-effect1#rightDownVertex": [1.5, 0.5],
				"LumiBCC_Prism_223-effect0#scaleEnd": 105,
				"LumiBCC_Prism_223-effect0#angleEnd": -3,
				"LumiGaussianBlur_223-effect1#intensity": 5,
				"LumiSGlow_224-effect0#brightness": 0,
			},
		});
		const clocks = frame({ graph });
		expect(clocks[3][1]).toBeCloseTo(0.675, 5);
		expect(clocks[3][3]).toBeCloseTo(0.325, 5);
		expect(graph.passes[4].uniforms.u_globalTransform).toBe(0);
	});
	it("honors zero-valued shift and LUT controls while preserving per-layer opacity", () => {
		const channels: Record<string, number> = {
			"LumiDisplacementMap_129-effect0#verticalIntensity": 0.125,
			"LumiDirectionBlur_132-effect0#intensity": 50,
			"Exposure_Root_28-effect0#exposure": 2,
			"AE_Transform_142-effect0#position_y": 640,
		};
		for (const id of [23, 29, 43]) {
			channels["AE_Transform_" + id + "-trs#opacity"] = 25;
			channels["LumiLayerBlend_" + id + "-blend#sourceOpacity"] = 75;
		}
		const kind = "stripe-flash";
		const preset = LAYER_KINETIC_PRESETS.find(
			(profile) => profile.kind === kind
		);
		if (!preset) throw new Error("Missing stripe flash preset.");
		expect(preset.defaultValue).toBeGreaterThanOrEqual(0);
		expect(preset.defaultValue).toBeLessThanOrEqual(1);
		const untouched = build({ kind, channels });
		const published = build({ kind, channels, values: [preset.defaultValue] });
		expect(frame({ graph: published.graph })).toEqual(
			frame({ graph: untouched.graph })
		);
		const { graph } = build({
			kind,
			values: [0, 0, 0, 0, 0, 0],
			channels,
		});
		const clock = frame({ graph });
		expect(clock[0][3]).toBe(0.5);
		expect(clock[2][0]).toBe(0);
		expect(clock[4][0]).toBe(0);
		expect(clock[7][7]).toBe(0.25);
		expect(clock[8][0]).toBe(0.75);
		expect(graph.passes[6].uniforms.uniAlpha).toBe(0);
	});
});
describe("Per-frame kinetic smoothing", () => {
	it("reproduces sequential playback at non-integer rates after long seeks", () => {
		const frameRate = 30000 / 1001;
		const settings = {
			frameRate,
			intensity: 0.34,
			speed: 1.26,
			cycle: 2.99999,
		};
		const channel = {
			initial: 350,
			value: ({ time }: { time: number }) => 390 + 70 * Math.sin(time * 5),
		};
		const continuous = kineticSmoothing(settings)(channel);
		const request = kineticSmoothing(settings)(channel);
		function at({ index }: { index: number }) {
			const seconds = index / frameRate;
			return {
				seconds,
				duration: 120,
				time:
					((Math.round(seconds * 1e6) * settings.speed) / 1e6) % settings.cycle,
			};
		}
		const reference = Array.from({ length: 3001 }, (_, index) =>
			continuous(at({ index }))
		);
		for (const index of [3000, 3000, 151, 17, 87, 0, 2999, 3000, 4]) {
			expect(request(at({ index }))).toBe(reference[index]);
		}
		request(at({ index: 4.5 }));
		expect(request(at({ index: 5 }))).toBe(reference[5]);
	});
});
