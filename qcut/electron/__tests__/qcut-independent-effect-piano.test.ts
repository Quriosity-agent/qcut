// @vitest-environment node
import { describe, expect, it } from "vitest";
import { pianoPlan } from "../qcut-independent-effect/layer-piano.js";
import { LAYER_PIANO_PRESETS } from "../qcut-independent-effect/layer-piano-presets.js";
import { layerVideoClock } from "../qcut-independent-effect/layer-session.js";

const [profile] = LAYER_PIANO_PRESETS;
const curves = [
	["LumiExtract_104-effect0#blackField#number", 255],
	["LumiLayer_105-trs-matte-blend#position#vector", 720],
	["LumiLayer_105-trs-matte-blend#opacity#number", 75],
	["LumiCaustics_103-effect0#surfaceHeight#number", 0.1],
	["LumiLayer_102-trs-blend#opacity#number", 25],
	["LumiDeepGlow_101-effect0#exposure#number", 1],
	["LumiBrightness_101-effect1#brightnessIntensity#number", 0.2],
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
	return {
		width,
		height,
		profile,
		values,
		data: {
			fragment,
			stages: profile.stages.map((_, i) => (i === 13 ? plane : fragment)),
			textures: [],
			animation,
			kernel: undefined,
			kernelVertex: undefined,
		},
	};
}
const frame = { seconds: 0.5, time: 0.5, duration: 3 };
describe("piano flow", () => {
	it("uses the millisecond decoder clock without shortening the authored key", () => {
		const { clips, timing } = pianoPlan(scene({ values: [0.72] }));
		expect(timing.activeUntil).toBeCloseTo(5 / 3, 9);
		expect(clips[0].fps).toBeCloseTo(50000 / 1667, 9);
		const clock = layerVideoClock({ clip: clips[0], timing, frameRate: 24 });
		expect([20, 0, 20].map((i) => clock({ seconds: i / 24 }).index)).toEqual([
			38, 0, 38,
		]);
	});
	it("projects the moving source over the blurred alpha matte", () => {
		const { graph } = pianoPlan(scene());
		expect(graph.passes[6]).toMatchObject({
			inputs: { u_sourceTexture: 0, u_maskTexture: 6 },
			uniforms: { u_hasBaseTexture: 0, u_enableMatte: 1, u_mirrorEdge: 1 },
		});
		const t = graph.timing(frame);
		expect(t.readFloatLE(6 * 32)).toBeCloseTo(8 / 9);
		expect(t.readFloatLE(6 * 32 + 24)).toBeCloseTo(0.75);
		expect(graph.passes[3].uniforms).toMatchObject({
			u_inverseGammaCorrection: 0,
			u_borderType: 3,
			u_blurAlpha: 1,
		});
	});
	it("animates the refraction strength and brightness on independent controls", () => {
		for (const [luminance, distortion, height, brightness] of [
			[0.5, 1 / 3, 0.9, 0.06],
			[0, 1, 1.8, 0],
			[1, 0, 0.45, 0.12],
		]) {
			const { graph } = pianoPlan(
				scene({ values: [0.72, luminance, distortion] })
			);
			const times = graph.timing(frame);
			expect(times.readFloatLE(12 * 32)).toBeCloseTo(height);
			expect(times.readFloatLE((graph.passes.length - 1) * 32)).toBeCloseTo(
				brightness
			);
		}
	});
	it("keeps four alternating height passes, including tiny dimensions", () => {
		for (const [width, height, w, h] of [
			[320, 180, 15, 8],
			[1, 1, 1, 1],
		]) {
			const { graph } = pianoPlan(scene({ width, height }));
			const waves = graph.passes.slice(8, 12);
			for (const [i, pass] of waves.entries())
				expect(pass).toMatchObject({
					width: w,
					height: h,
					uniforms: {
						u_stride: 0.3,
						u_angle: i % 2 ? Math.PI / 2 : 0,
						u_steps: 134,
					},
				});
		}
	});
	it("fails early if footage or a required material is missing", () => {
		const s = scene();
		expect(() =>
			pianoPlan({ ...s, profile: { ...profile, clips: [] } })
		).toThrow(/Incomplete/);
		expect(() => pianoPlan({ ...s, data: { ...s.data, stages: [] } })).toThrow(
			/Incomplete/
		);
	});
});
