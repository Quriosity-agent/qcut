// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
	openStarZoom,
	zoomGraph,
	zoomTrack,
} from "../qcut-independent-effect/seek-starlight.js";
import * as layers from "../qcut-independent-effect/layer-session.js";
import { SEEK_STARLIGHT_PRESETS } from "../qcut-independent-effect/seek-starlight-presets.js";
const [profile] = SEEK_STARLIGHT_PRESETS;
const tracks = Buffer.from(`local AE={
IE_3={k={{0,.5}},s={}},Sample_4={k={{0,10}},s={}},
Angle_1={k={{0,-90}},s={}},
Angle_2={k={{.48,-60},{.52,60}},s={{o={{.48,-60}},i={{.52,60}}}}},
Scale_1={k={{0,100}},s={}},
Scale_2={k={{.48,100},{.52,300}},s={{o={{.48,100}},i={{.52,300}}}}}
}`);
function scene({
	values = [],
	width = 1920,
	height = 1080,
	frameRate = 24,
}: {
	values?: number[];
	width?: number;
	height?: number;
	frameRate?: number;
} = {}) {
	const fragment = Buffer.from("varying vec2 v_uv1;void main(){}");
	const iris = Buffer.from(
		"uniform int u_lineNum;\nfloat sdf(vec2 uv){\n return 0.;\n}\nvoid main(){}"
	);
	const mask = Buffer.from(
		"void main(){_t58 *= step(_f2(param_35), u_NumberThreshold) + u_Brightness;}"
	);
	return {
		width,
		height,
		frameRate,
		values,
		data: {
			fragment,
			stages: profile.stages.map((_, i) =>
				i === 6 ? mask : i === 2 ? iris : fragment
			),
			textures: [],
			animation: tracks,
			kernel: undefined,
			kernelVertex: undefined,
		},
	};
}
function frame({ seconds }: { seconds: number }) {
	return { seconds, duration: 3, time: seconds };
}
describe("starlight zoom", () => {
	it("uses all 44 sequence frames and dissolves to the original without looping", () => {
		const { clock } = zoomTrack(scene());
		expect(clock(frame({ seconds: 0 }))).toMatchObject({
			texture: 0,
			opacity: 0,
			raw: 0,
		});
		expect(clock(frame({ seconds: 0.4 }))).toMatchObject({
			texture: 21,
			opacity: 1,
			size: 0.17,
			exposure: 0.375,
		});
		expect(clock(frame({ seconds: 0.84 })).raw).toBeCloseTo(0.5);
		expect(clock(frame({ seconds: 180 }))).toMatchObject({
			texture: 43,
			opacity: 0,
			raw: 1,
		});
		expect(clock(frame({ seconds: 0.4 })).texture).toBe(21);
		expect(profile.streams[0].strips[0]).toMatchObject({
			frames: 44,
			digits: 5,
			width: 405,
			height: 720,
		});
	});
	it("keeps the tint clock on the first frame of each 25 Hz interval when seeking", () => {
		const { clock } = zoomTrack(scene({ frameRate: 60, values: [0, 0, 0, 0] }));
		const sample = (index: number) => clock(frame({ seconds: index / 60 }));
		expect(sample(9).lookup).toBeCloseTo((0.083333 * 0.5) / 6, 7);
		expect(sample(4).lookup).toBeCloseTo(0, 7);
		expect(sample(5).lookup).toBe(sample(9).lookup);
		expect(sample(12).lookup).toBeGreaterThan(sample(9).lookup);
		expect(sample(60)).toMatchObject({ size: 0, exposure: 0, opacity: 1 });
	});
	it("samples both shutter endpoints while switching the camera track at the center", () => {
		const { matrices } = zoomTrack(scene());
		const first = matrices(frame({ seconds: 0.4 }));
		expect(first).toHaveLength(153);
		// At the cut, the shutter spans -30° at 150% through +30° at 250%.
		expect(first[0]).toBeCloseTo(Math.sqrt(3) / 3, 4);
		expect(first[1]).toBeCloseTo(-1 / 3, 4);
		const center = first.slice(8 * 9, 9 * 9);
		expect(center[0]).toBeCloseTo(0.5, 4);
		expect(center[6]).toBeCloseTo(480, 1);
		expect(center[7]).toBeCloseTo(270, 1);
		expect(center[8]).toBe(1);
		expect(first[16 * 9]).toBeCloseTo(Math.sqrt(3) / 5, 4);
		expect(first[16 * 9 + 1]).toBeCloseTo(1 / 5, 4);
		const second = matrices(frame({ seconds: 0.401 }));
		expect(second[0]).toBeCloseTo(0);
		expect(second[1]).toBeCloseTo(-1);
		expect(second[3]).toBeCloseTo(1);
		expect(second[6]).toBeCloseTo(420);
		expect(second[7]).toBeCloseTo(1500);
	});
	it("uses two independent six-level glow chains with the same highlight source", () => {
		const { graph, images } = zoomGraph(scene({ values: [1, 1, 1, 1] }));
		const { passes } = graph;
		expect(passes).toHaveLength(26);
		expect(images(frame({ seconds: 0.25 }))).toEqual([21]);
		expect(passes[0].inputs.u_src1).toBe(-3);
		expect(passes[0].source).toContain("vUv.yx");
		expect(passes[3].clockSize).toBe(true);
		expect(passes[3].source).toContain("const int u_lineNum=4;");
		expect(passes[3].source.match(/side\(uv,/g)).toHaveLength(4);
		expect(passes[6]).toMatchObject({ width: 720, height: 1280 });
		expect(passes[8].source).toContain("fma(_t58,step(");
		expect(passes[8].uniforms).toMatchObject({
			u_Number: 30,
			u_NumberThreshold: 0.2,
		});
		for (const k of [11, 18]) {
			expect(passes[k].inputs.u_inputImageTexture).toBe(11);
			expect(
				passes.slice(k, k + 6).map((p) => p.uniforms.u_blurRadius)
			).toEqual([2, 4, 8, 16, 32, 64]);
		}
		expect(passes[17].inputs.u_oriInputTex).toBe(7);
		expect(passes[24].inputs.u_oriInputTex).toBe(18);
		expect(passes[25].inputs).toEqual({ u_rawInput: 0, u_resOutput: 25 });
		expect(graph.timing(frame({ seconds: 0.25 })).length).toBeGreaterThan(
			26 * 32
		);
	});
	it("preserves portrait framing and keeps tiny target sizes valid", () => {
		const { graph } = zoomGraph(scene({ width: 1, height: 3 }));
		expect(graph.passes[0].source).not.toContain("vUv.yx");
		expect(graph.passes[8]).toMatchObject({ width: 1, height: 1 });
		expect(graph.passes[23]).toMatchObject({ width: 1, height: 1 });
	});
	it("rejects incomplete material or an unrecognized noise expression", () => {
		const settings = scene();
		settings.data.stages[6] = settings.data.fragment;
		expect(() => zoomGraph(settings)).toThrow(/noise mask/);
		settings.data.stages.pop();
		expect(() => zoomGraph(settings)).toThrow(/material/);
		expect(() =>
			zoomTrack({
				...settings,
				data: { ...settings.data, animation: undefined },
			})
		).toThrow(/tracks/);
	});
});

it("composites translucent input once across the GPU cutoff and backward seeks", async () => {
	const input = Uint8Array.of(64, 0, 0, 128);
	const rendered = Uint8Array.of(96, 0, 0, 192);
	const close = vi.fn(async () => {});
	const worker = vi
		.spyOn(layers, "openLayerSession")
		.mockImplementation(async ({ graph }) => {
			expect(graph.passes.at(-1)?.inputs).toEqual({
				original: 0,
				rendered: 26,
			});
			return {
				draw: async ({ seconds }) =>
					seconds > 0.88 ? input.slice() : rendered.slice(),
				close,
			};
		});
	try {
		const session = await openStarZoom({
			...scene({ width: 1, height: 1 }),
			profile,
			signal: new AbortController().signal,
		});
		const draw = ({ seconds }: { seconds: number }) =>
			session.draw({ input, seconds, duration: 10 });
		expect(await draw({ seconds: 0.88 })).toEqual(rendered);
		expect(await draw({ seconds: 0.880001 })).toEqual(rendered);
		expect(await draw({ seconds: 0.5 })).toEqual(rendered);
		expect(input).toEqual(Uint8Array.of(64, 0, 0, 128));
		await session.close();
		expect(close).toHaveBeenCalledTimes(1);
	} finally {
		worker.mockRestore();
	}
});
