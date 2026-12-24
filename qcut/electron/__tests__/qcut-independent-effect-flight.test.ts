// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	flightGraph,
	isFlight,
} from "../qcut-independent-effect/layer-flight.js";
import {
	orbitEdgeClock,
	orbitLens,
	orbitTransform,
	orbitSource,
} from "../qcut-independent-effect/layer-orbit.js";
import { smoothFlightSession } from "../qcut-independent-effect/layer-flight-smooth.js";
import { flightClock } from "../qcut-independent-effect/layer-flight-clock.js";
import { LAYER_FLIGHT_PRESETS } from "../qcut-independent-effect/layer-flight-presets.js";
import type { LayerGraph } from "../qcut-independent-effect/layer-composition.js";

const flat = Buffer.from("varying vec2 uv0;");
const camera = Buffer.from(
	Array.from(
		{ length: 6 },
		(_, index) => `uniform mat4 mvMat${index}; uniform mat4 pMat${index};`
	).join("\n")
);
const base = {
	width: 853,
	height: 481,
	values: [],
	stages: Array.from({ length: 8 }, () => flat),
};
function animation({
	channels,
	table = "ae_keyframes",
	release,
}: {
	channels: Record<string, number[]>;
	table?: string;
	release?: number;
}) {
	const keys = Object.entries(channels).map(([name, values]) => {
		const row = values.join(",");
		const end = release === undefined ? row : values.map(() => 0).join(",");
		return `['${name}']={{{0,0,1,1},{0,${release ?? 3}},{{${row}},{${end}}},{6417},{2}}}`;
	});
	return Buffer.from("local " + table + " = {" + keys.join(",") + "}");
}
function sample({
	graph,
	slot = 0,
	seconds = 1,
	time = 1,
	duration = 3,
}: {
	graph: LayerGraph;
	slot?: number;
	seconds?: number;
	time?: number;
	duration?: number;
}) {
	const bytes = graph.timing({ seconds, time, duration });
	return Array.from({ length: 8 }, (_, index) =>
		bytes.readFloatLE(slot * 32 + index * 4)
	);
}

describe("Independent camera effects", () => {
	it("pins each camera to a distinct material and verifies stage hashes", () => {
		expect(isFlight("mirror-plane")).toBe(false);
		expect(new Set(LAYER_FLIGHT_PRESETS.map((p) => p.effectId)).size).toBe(
			LAYER_FLIGHT_PRESETS.length
		);
		for (const p of LAYER_FLIGHT_PRESETS) {
			expect(isFlight(p.kind)).toBe(true);
			for (const pin of [
				p.fragment,
				...p.stages,
				...p.textures,
				...("animation" in p ? [p.animation] : []),
			])
				expect(pin.sha256).toMatch(/^[a-f0-9]{64}$/);
		}
	});
	it("rounds to microseconds and stretches one-shot cameras over at least three seconds", () => {
		const clock = flightClock({ speed: 1, span: 3 });
		expect(clock({ seconds: 0.5000004, duration: 2, time: 0 })).toBe(1);
		expect(clock({ seconds: 0.5000006, duration: 2, time: 0 })).toBeCloseTo(
			1.000002,
			7
		);
		expect(clock({ seconds: 1, duration: 6, time: 0 })).toBe(1);
	});
	it("rejects missing track data and missing camera projections", () => {
		expect(() => flightGraph({ ...base, kind: "turn-shiver" })).toThrow(
			/composition track/
		);
		expect(() => flightGraph({ ...base, kind: "spiral-flight" })).toThrow(
			/camera projection/
		);
	});
	it("clamps the spiral viewport, preserves motion history and holds at the last pose", () => {
		const { graph } = flightGraph({
			...base,
			kind: "spiral-flight",
			stages: [flat, flat, camera],
		});
		expect(graph.passes[2].uniforms).toMatchObject({
			samples: 50,
			shutter: 1,
			startPhase: 1,
			mirrorEdge: 1,
		});
		const initial = sample({ graph, seconds: 0 });
		expect(initial[1]).toBeCloseTo(76, 3);
		expect(initial.slice(2, 4)).toEqual([593, 334]);
		expect(sample({ graph, seconds: 1, duration: 6 })).toEqual(
			sample({ graph, seconds: 0.5 })
		);
		const pose = sample({ graph, seconds: 1, slot: 2 });
		expect(pose[0]).toBeLessThan(pose[4]);
		const hold = sample({ graph, seconds: 3, slot: 2 });
		expect(hold.slice(0, 4)).toEqual([0, 0, 0, 1]);
		expect(hold[4]).toBeCloseTo(0, 4);
		expect(hold).toEqual(sample({ graph, seconds: 9, slot: 2 }));
		expect(sample({ graph, seconds: 9 }).slice(0, 4)).toEqual([0, 0, 853, 481]);
		const small = flightGraph({
			...base,
			width: 1,
			height: 1,
			kind: "spiral-flight",
			stages: [flat, flat, camera],
		});
		expect(sample({ graph: small.graph, seconds: 0 }).slice(2, 4)).toEqual([
			1, 1,
		]);
	});
	it("matches the orbital camera columns at the diagonal of a 1080p rotation", () => {
		const { depth, rayScale } = orbitLens({ width: 1920, height: 1080 });
		expect(Math.fround(depth)).toBe(4.937967777252197);
		expect(rayScale.map(Math.fround)).toEqual([
			0.3600221276283264, 0.2025124579668045, 5.000499725341797,
		]);
		const portrait = orbitLens({ width: 480, height: 640 });
		expect(portrait.rayScale.slice(0, 2).map(Math.fround)).toEqual([
			0.3600221574306488, 0.4800295829772949,
		]);
		expect(orbitTransform({ scale: 125, angle: -195.01377417705953 })).toEqual([
			1.25, -3.403632640838623, -1.207329273223877, -0.3238143026828766,
		]);
	});
	it("nudges translated corners after applying the offset and keeps centered projections fused", () => {
		const bytes = Buffer.from(
			"uniform mat4 u_mvMat; uniform mat4 u_pMat; vec3 p = _524 + vec3(1e-5, 0., 0.);"
		);
		expect(orbitSource({ bytes, translated: true })).toContain(
			"_524 + vec3(1e-5,0.,0.)"
		);
		expect(orbitSource({ bytes })).toContain(
			"fma(_p0[0].xyz-_p0[1].xyz,vec3(10.),_p0[3].xyz+vec3(1e-5,0.,0.))"
		);
	});
	it("preserves the rounded edges of the 1080p diagonal at frame 1251", () => {
		const transform = orbitTransform({
			scale: 125,
			angle: -169.19523001648486,
		});
		expect(orbitEdgeClock({ transform, aspect: 16 / 9 })).toEqual([
			-43.6565055847168, 8.331689834594727, -1.227839469909668,
			0.23432879149913788, -2.182825803756714, 0.4165845215320587,
			-4.686574459075928, -24.556781768798828,
		]);
	});
	it("projects the mirrored orbital layer before the final source-over", () => {
		const { graph } = flightGraph({
			...base,
			kind: "orbit-glow",
			stages: [
				flat,
				Buffer.from(
					[
						"uniform mat4 u_mvMat; uniform mat4 u_pMat;",
						"vec3 _404 = _p3 - _p2; vec3 _408 = _p4 - _p2;",
						...[0, 1, 2, 3].map(
							(index) => `vec4 _t2${index} = _f7(o, r, v, a, b);`
						),
					].join("\n")
				),
				...base.stages,
			],
			animation: animation({
				release: 0.875,
				channels: {
					"LumiDeepGlow_101-effect1#exposure#number": [2],
					"LumiRadialBlur_101-effect0#amount#number": [50],
					"LumiLayer_101-trs#scale#vector": [150],
					"LumiLayer_101-trs#rotation#number": [90],
				},
			}),
		});
		expect(graph.passes).toHaveLength(33);
		expect(graph.passes[31].inputs.u_sourceTexture).toBe(31);
		expect(graph.passes[31].uniforms).toMatchObject({
			u_mirrorEdge: 1,
			u_hasTrs: 1,
			u_hasBlend: 0,
			aspect: 853 / 481,
		});
		expect(graph.passes[31].vertex).toContain("gl_Position.y=-gl_Position.y");
		expect(graph.passes[31].source).toContain("#define u_mvMat orbitView()");
		expect(graph.passes[31].source).toContain("#define u_pMat mat4(");
		expect(graph.passes[32].inputs).toEqual({ original: 0, rendered: 32 });
		expect(sample({ graph })[0]).toBe(0.25);
		expect(sample({ graph, seconds: 3 })[0]).toBe(0.25);
		expect(sample({ graph, slot: 5 })[0]).toBe(2);
		const source = graph.passes[31].source;
		expect(source).toContain(
			"_t20=_f7(o,r,v,vec3(qClock.xy,0.),vec3(qExtra.zw,0.))"
		);
		expect(source).toContain(
			"_t22=_f7(o,r,v,vec3(qExtra.zw,0.),vec3(qClock.xy,0.))"
		);
		expect(source).toContain("_t21=_f7(o,r,v,a-v,b-v)");
		expect(source).toContain("_t23=_f7(o,r,v,a-v,b-v)");
		const clock = sample({ graph, slot: 31 });
		const [, , c, s, x, y] = clock;
		expect(x).toBe(Math.fround(c * Math.fround(853 / 481)));
		expect(y).toBe(Math.fround(s * Math.fround(853 / 481)));
		expect(clock).toEqual(
			orbitEdgeClock({
				transform: orbitTransform({ scale: 150, angle: 90 }),
				aspect: 853 / 481,
			})
		);
	});
	it("restarts blink opacity on the loop but keeps physical-time camera jitter", () => {
		const { graph, timing } = flightGraph({
			...base,
			kind: "blink-focus",
			values: [0],
			animation: animation({
				channels: { "LumiLayer_32-trs-blend#opacity#number": [75] },
			}),
		});
		expect(timing).toEqual({ speed: 0 });
		const first = sample({ graph, slot: 4, seconds: 0, time: 0 });
		const loop = sample({ graph, slot: 4, seconds: 6, time: 0 });
		expect(first.slice(0, 2)).not.toEqual(loop.slice(0, 2));
		expect(first.slice(2, 4)).toEqual([0, 0.75]);
		expect(loop.slice(2, 4)).toEqual([0, 0.75]);
		expect(
			sample({ graph, slot: graph.passes.length - 2, time: 1.56 })[0]
		).toBeCloseTo(1.56);
	});
	it("blurs only the outer crops and assigns masks to their original layers", () => {
		const tracks = [693, 750, 600].map(
			(y, i) =>
				`local layer${i + 1}={["ADBE Position"]={k={{0,600,${y}}},s={}}}`
		);
		const { graph } = flightGraph({
			...base,
			kind: "split-crop",
			values: [1, 0.5, 1, 0, 0.8],
			animation: Buffer.from(tracks.join("\n")),
		});
		expect(graph.passes[0].uniforms).toMatchObject({
			u_position: [0.75, 0.25],
			u_scale: 1.5,
		});
		for (const pass of graph.passes.slice(1, 7))
			expect(pass.uniforms.u_radius).toBe(8);
		expect(graph.passes[9].inputs).toEqual({
			u_src1: 8,
			u_src2: 1,
			u_src3: 9,
			u_msk1: -1,
			u_msk2: -2,
			u_msk3: -3,
		});
		expect(sample({ graph, slot: 9 }).slice(0, 6)).toEqual(Array(6).fill(0.5));
	});
	it("replays the initial shutter and applies current and previous axis gains separately", () => {
		const channels: Record<string, number[]> = {
			"LuaRadialBlur_38-effect0#amount#number": [140],
			"LuaRadialBlur_81-effect0#amount#number": [70],
			"AE_Transform_81-trs#opacity#number": [50],
			"LuaExposure_40-effect0#exposure#number": [2],
		};
		for (const prefix of ["", "ae_pre_"]) {
			const head = "lumi_motion_blur_2d_31-effect0#" + prefix;
			channels[head + "position#vector"] = [0, 0.75];
			channels[head + "scale_x#number"] = [2];
			channels[head + "rotate#number"] = [20];
		}
		const { graph } = flightGraph({
			...base,
			kind: "turn-shiver",
			values: [0, 1, 0.4, 0.5, 0.5, 0],
			animation: animation({ channels }),
		});
		expect(sample({ graph })).toEqual([
			0.125, 1.5, 1.25, 10, 0.125, 1.25, 1.5, 10,
		]);
		expect(sample({ graph, seconds: 0 })).toEqual([
			0.25, 2, 2, 20, 0.25, 2, 2, 20,
		]);
		expect(sample({ graph, slot: 1 })[0]).toBe(1);
		expect(sample({ graph, slot: 2 })[0]).toBe(0.5);
		expect(sample({ graph, slot: 5 })[0]).toBe(0);
	});
});

describe("Camera lenses", () => {
	it("uses separate rotation and translation shutters before the mesh warp", () => {
		const channels: Record<string, number[]> = {
			"LumiExposure_133-effect0#exposure#number": [0.25],
			"LumiGaussianBlur_133-effect1#intensity#number": [25],
			"LumiWarp_134-effect0#bend#number": [10],
		};
		for (const prefix of ["", "ae_pre_"]) {
			for (const axis of ["x", "y", "z"])
				channels[
					"LumiMotionBlur3D_131-effect0#" +
						prefix +
						"rotation_" +
						axis +
						"#number"
				] = [30];
			const head = "LumiMotionBlur3D_148-effect0#" + prefix;
			channels[head + "position_x#number"] = [1080];
			channels[head + "position_y#number"] = [960];
			channels[head + "scale_x#number"] = [2];
			channels[head + "scale_y#number"] = [1];
		}
		const mesh = Buffer.concat([
			Buffer.from("6e587acf1800000030000000", "hex"),
			Buffer.alloc(3 * 64),
			Buffer.from("5f2c286b1600000003000000000001000200", "hex"),
		]);
		const { graph, timing } = flightGraph({
			...base,
			kind: "smooth-flight",
			stages: [camera, flat, flat, flat, flat, flat, mesh],
			animation: animation({ channels }),
			values: [1, 0.5, 0.5, 0, 1],
		});
		expect(timing).toEqual({ speed: 1, duration: Number.MAX_VALUE });
		expect(graph.passes[0].uniforms.u_skipSample).toBe(1);
		expect(graph.passes[1].uniforms.shutter).toBe(0.025);
		expect(sample({ graph })).toEqual([18, 18, 18, 1, 30, 30, 30, 1]);
		expect(sample({ graph, slot: 1 })).toEqual([
			0.875, 0.5, 1.75, 1, 1, 0.5, 2, 1,
		]);
		expect(graph.passes[3].mesh).toEqual({ vertices: 3, indices: 3 });
		expect(sample({ graph, slot: 3 })[0]).toBeCloseTo(0.2);
	});
	it("passes translucent frames through only after the camera source ends and recovers on seek", async () => {
		const input = Uint8Array.of(68, 61, 60, 112);
		const composited = Uint8Array.of(106, 95, 94, 175);
		const controller = new AbortController();
		let calls = 0;
		const session = smoothFlightSession({
			session: { width: 1, height: 1, values: [1], signal: controller.signal },
			renderer: {
				draw() {
					calls++;
					return composited;
				},
				close: () => Promise.resolve(),
			},
		});
		const frame = { input, duration: 16 };
		expect(await session.draw({ ...frame, seconds: 5.95 })).toEqual(composited);
		expect(await session.draw({ ...frame, seconds: 5.950001 })).toEqual(input);
		expect(await session.draw({ ...frame, seconds: 12 })).toEqual(input);
		expect(await session.draw({ ...frame, seconds: 2 })).toEqual(composited);
		expect(calls).toBe(2);
		controller.abort();
		await expect(session.draw({ ...frame, seconds: 12 })).rejects.toThrow();
		await session.close();
	});
	it("restores the same aperture viewport for the square and vertical openings", () => {
		for (const vertical of [true, false]) {
			const id = vertical ? 412 : 432;
			const channels: Record<string, number[]> = {
				[`LumiBokehBlur_${id}-effect0#sample#number`]: [79],
				[`LumiLayer_${id}-trs-blend#opacity#number`]: [25],
				[`LumiExposure_${id + 1}-effect0#exposure#number`]: [1],
				[`LumiMotionBlur2D_${id + 3}-effect0#scale_x#number`]: [1.25],
			};
			if (vertical)
				channels["LumiMotionBlur2D_415-effect0#position#vector"] = [0.25, 0.75];
			else {
				channels["LumiBokehBlur_432-effect0#angle#number"] = [90];
				channels["LumiSaturation_449-effect0#saturationIntensity#number"] = [3];
			}
			const { graph } = flightGraph({
				...base,
				kind: vertical ? "vertical-bokeh" : "square-bokeh",
				animation: animation({ channels, release: 3 }),
			});
			const slot = vertical ? 2 : 3;
			const lens = sample({ graph, slot });
			expect(sample({ graph, slot, seconds: 3 })).toEqual(lens);
			expect(lens.slice(0, 4)).toEqual([5.25, 1, 297, 167]);
			expect(sample({ graph, slot: slot + 1 }).slice(0, 2)).toEqual(
				lens.slice(2, 4)
			);
			expect(graph.passes[slot].uniforms.aperture).toBe(vertical ? 0 : 1);
			expect(sample({ graph, slot: slot + 2 })[0]).toBe(0.25);
			expect(sample({ graph, slot: slot + 4 }).slice(0, 4)).toEqual(
				vertical ? [1.25, 1, 0.5, 0.75] : [1.25, 1.25, 0.5, 0.5]
			);
			if (!vertical) expect(sample({ graph })[0]).toBe(2);
		}
	});
	it("keeps the drift noise maps and both directional scales, including zero radius", () => {
		const channels = {
			"LumiBokehBlur_14-effect0#sample#number": [79],
			"LumiLayer_14-trs#scale#vector": [125],
			"LumiLayer_14-trs#rotation#number": [45],
			"LumiGeometry_36-effect0#rotation#number": [15],
			"LumiGeometry_36-effect0#rotationAxis#number": [90],
			"LumiDirectionalBlurs_36-effect1#blurIntensity#number": [0],
		};
		const { graph, timing } = flightGraph({
			...base,
			kind: "defocus-drift",
			animation: animation({ channels }),
			values: [0.5],
		});
		expect(timing).toEqual({ speed: 0.5, duration: 2.96 });
		expect(graph.passes[1].inputs).toMatchObject({
			noiseTex: -1,
			darkFilterTex: -2,
		});
		expect(sample({ graph, slot: 2 }).slice(2, 4)).toEqual([315, 177]);
		expect(sample({ graph, slot: 4 })[6]).toBeCloseTo(Math.PI / 4);
		expect(graph.passes[6].width).toBe(597);
		expect(graph.passes[7].width).toBe(682);
		expect(graph.passes[8].inputs).toEqual({ soft: 7, detail: 8 });
		expect(sample({ graph, slot: 8 }).slice(0, 4)).toEqual([0, 0, -0, 0]);
	});
});

describe("Prismatic camera shake", () => {
	const glass = animation({
		table: "ae_attribute",
		channels: { S_EmbossGlass: [1], ADBE_Opacity: [50] },
	});
	const movement = animation({
		table: "ae_attribute1",
		channels: {
			ADBE_Position_X: [650],
			ADBE_Position_Y: [-50],
			ADBE_Position_Parent: [360, 640, 0],
			ADBE_Scale: [125],
			ADBE_Rotate_Z: [45],
			ADBE_Turbulent_Displace_amount: [100],
			ADBE_Turbulent_Displace_evolution: [180],
			ADBE_Exposure: [2],
		},
	});
	const plan = {
		...base,
		kind: "prism-shake",
		animation: Buffer.concat([glass, movement]),
	} as const;
	it("requires both key tables and stages luminance at three-quarter resolution", () => {
		expect(() => flightGraph({ ...plan, animation: glass })).toThrow(
			/camera animation table/
		);
		const { graph } = flightGraph(plan);
		expect(graph.passes[0].inputs.u_FilterTex).toBe(-1);
		expect(graph.passes[1]).toMatchObject({ width: 639, height: 360 });
		expect(
			graph.passes
				.slice(2, 6)
				.map(({ uniforms }) => [
					uniforms.GLOWSAMPLE,
					uniforms.u_Angle,
					uniforms.u_Step,
				])
		).toEqual([
			[16, 0, 1],
			[16, 90, 1],
			[36, 0, 5],
			[36, 90, 5],
		]);
		expect(graph.passes[6].inputs).toEqual({ u_InputTex: 1, u_MaskTex: 6 });
	});
	it("flips the prism viewport before interpolation and restores only the rendered layer", () => {
		const { graph } = flightGraph(plan);
		expect(graph.passes).toHaveLength(12);
		expect(graph.passes[9].vertex).toBeUndefined();
		expect(graph.passes[10].vertex).toContain("gl_Position.y=-gl_Position.y");
		const composite = graph.passes[11];
		expect(composite.inputs).toEqual({ original: 0, rendered: 11 });
		expect(composite.source).toContain(
			"texture(rendered,vec2(vUv.x,1.-vUv.y))"
		);
		expect(composite.source).toContain("texture(original,vUv)");
		const other = flightGraph({
			...base,
			kind: "spiral-flight",
			stages: [flat, flat, camera],
		});
		expect(other.graph.passes.at(-1)?.source).toContain(
			"texture(rendered,vUv)"
		);
	});
	it("freezes the glitch timer at zero speed and gates turbulence on the 208-frame camera", () => {
		const frozen = flightGraph({ ...plan, values: [1, 1, 0.5, 1, 0] }).graph;
		expect(sample({ graph: frozen, slot: 10, seconds: 2 }).slice(0, 2)).toEqual(
			[0, 0]
		);
		expect(sample({ graph: frozen, slot: 9, seconds: 2 })[0]).toBe(0);
		const { graph } = flightGraph({ ...plan, values: [1, 1, 0.5, 1, 1 / 3] });
		expect(sample({ graph, slot: 9, seconds: 1 })[0]).toBe(0);
		expect(sample({ graph, slot: 9, seconds: 1.5 })[0]).toBe(0.0625);
		expect(sample({ graph, slot: 9, seconds: 3, duration: 6 })[0]).toBe(0);
		expect(sample({ graph, slot: 8, seconds: 1.5 }).slice(3, 5)).toEqual([
			1.25, 45,
		]);
		expect(
			sample({ graph, slot: 8, seconds: 5.7, duration: 6 }).slice(3, 5)
		).toEqual([1.125, 22.5]);
		expect(
			sample({ graph, slot: 8, seconds: 6, duration: 6 }).slice(3, 5)
		).toEqual([1, 0]);
	});
});
