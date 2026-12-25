// @vitest-environment node
import { describe, expect, it } from "vitest";
import { rippleStrobePlan } from "../qcut-independent-effect/layer-ripple-strobe.js";
import { LAYER_RIPPLE_STROBE_PRESETS } from "../qcut-independent-effect/layer-ripple-strobe-presets.js";

function fixture({
	values = [],
	width = 320,
	height = 180,
}: {
	values?: number[];
	width?: number;
	height?: number;
} = {}) {
	const tracks = {
		"ADBE_Scale_2_6": 140,
		"ADBE_Opacity_2_7": 15,
		"ADBE_IE_f27e10b94d011bf31c57ec1-0002_1_1": 6.8,
		"ADBE_IE_4b0df5c7b7f7374f12ba496-0003_1_2": 0.44,
		"ADBE_IE_6bef21f3d8718ceb19fdaaf-0001_1_3": 1.2,
		"ADBE_Motion_Blur_0002_1_5": 8.7,
		"ADBE_Motion_Blur_0001_1_4": 82,
		"ADBE_IE_5a1ff1b7caffac514aaba44-0001_0_0": -0.5,
	};
	const rows = Object.entries(tracks).map(
		([key, value]) =>
			"['" + key + "']={{{0,0,1,1},{0,90},{{" + value + "},{" + value + "}}}},"
	);
	const material = Buffer.from(
		"varying vec2 uv0;void main(){gl_FragColor=vec4(uv0,0.,1.);}"
	);
	return {
		width,
		height,
		values,
		data: {
			fragment: material,
			stages: Array<typeof material>(19).fill(material),
			textures: [],
			animation: Buffer.from("local ae_attribute={" + rows.join("\n") + "}"),
			kernel: undefined,
			kernelVertex: undefined,
		},
	};
}
const frame = { seconds: 1, duration: 5, time: 1 };
describe("ripple strobe", () => {
	it("pins the RGBA depth sequence and rejects incomplete materials", () => {
		const [preset] = LAYER_RIPPLE_STROBE_PRESETS;
		expect(preset.streams[0]).toMatchObject({
			fps: 60,
			rgbaAlpha: true,
			strips: [{ frames: 180, width: 720, height: 720 }],
		});
		expect(preset.animation.file).toMatch(/LumiManager\.lua$/);
		const packet = fixture();
		packet.data.stages.pop();
		expect(() => rippleStrobePlan(packet)).toThrow(/Incomplete/);
	});
	it("uses the authored default speed and seeks the mask independently of draw order", () => {
		const { timing, images } = rippleStrobePlan(fixture());
		expect(timing).toEqual({ duration: 3, initialSpeed: 1 });
		expect(
			[2.99999, 0, 0.041667, 0.083333, 1.25, 0.041667].map(
				(time) => images({ ...frame, time })[0]
			)
		).toEqual([179, 0, 2, 4, 75, 2]);
		for (const [speed, expected] of [
			[0, 0.495],
			[1, 1.98],
		])
			expect(
				rippleStrobePlan(fixture({ values: [0.5, speed] })).timing.initialSpeed
			).toBeCloseTo(expected);
	});
	it("feeds both displacements from a shared quarter-size depth buffer", () => {
		const {
			graph: { passes },
		} = rippleStrobePlan(fixture({ width: 1080, height: 1920 }));
		expect(passes[1].inputs._MainTex).toBe(-1);
		expect(passes[3]).toMatchObject({ width: 270, height: 480 });
		for (const [index, strength] of [
			[4, 1],
			[6, 0.5],
		]) {
			expect(passes[index].inputs.sdfImageTexture).toBe(4);
			expect(passes[index].uniforms).toMatchObject({
				waveIns: strength,
				waveProgressIns: 1,
			});
		}
		for (const index of [2, 9, 10, 11, 13])
			expect(passes[index]).toMatchObject({ width: 360, height: 640 });
		expect(passes[2].uniforms.u_ScreenParams).toEqual([
			360,
			640,
			1 + 1 / 360,
			1 + 1 / 640,
		]);
	});
	it("keeps the moving background separate from the distortion, light and blur weights", () => {
		const { graph } = rippleStrobePlan(
			fixture({ values: [1, 0.33, 0.25, 0, 0] })
		);
		const data = graph.timing(frame);
		expect(data.readFloatLE(28)).toBe(0);
		expect(graph.passes[4].uniforms.waveProgressIns).toBe(1);
		expect(data.readFloatLE(7 * 32)).toBe(13);
		expect(data.readFloatLE(19 * 32)).toBe(17);
		expect(data.readFloatLE(19 * 32 + 4)).toBe(8);
		for (const i of [12, 18, 21])
			expect(Math.abs(data.readFloatLE(i * 32))).toBe(0);
	});
});
