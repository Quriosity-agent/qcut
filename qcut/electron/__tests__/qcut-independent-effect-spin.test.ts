// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	isSpin,
	spinControls,
	spinGraph,
} from "../qcut-independent-effect/seek-spin.js";
import { SEEK_SPIN_PRESETS } from "../qcut-independent-effect/seek-spin-presets.js";

const [preset] = SEEK_SPIN_PRESETS;
const feather = "smoothstep(sizeIns_1,sizeIns_2,dis)";
const hardEdge = "float(dis > sizeIns_1)";
function graphAt({ values }: { values: number[] }) {
	const fragment = Buffer.from(`
uniform float sizeIns_1, sizeIns_2;
void main(){float dis = length(vUv); gl_FragColor = vec4(${feather});}
`);
	return spinGraph({
		width: 1920,
		height: 1080,
		values,
		data: {
			fragment,
			stages: preset.stages.map(() => fragment),
			animation: undefined,
			kernel: undefined,
			kernelVertex: undefined,
			textures: [],
		},
	});
}

describe("rotating focus", () => {
	it("selects the scene's graded LUT instead of either file named filter.png", () => {
		expect(isSpin(preset.kind)).toBe(true);
		expect(isSpin("unknown")).toBe(false);
		expect(isSpin("spin-focus")).toBe(false);
		expect(preset.textures[0].file).toBe(
			"AmazingFeature/resource/images/filter_bg.png"
		);
	});
	it("preserves the startup properties until each slider is touched", () => {
		expect(spinControls({ values: [] })).toEqual({
			intensity: 1,
			zone: { centerX: 0.5, centerY: 0.5, sizeIns_1: 0, sizeIns_2: 0.35 },
			brightness: 0.9,
			opacity: 0.35,
		});
		const applied = spinControls({
			values: [
				preset.defaultValue,
				preset.secondaryDefault,
				...preset.extraControls.map((c) => c.defaultValue),
			],
		});
		expect(applied.intensity).toBe(0.6);
		expect(applied.zone.sizeIns_2).toBeCloseTo(0.6923077);
		expect(applied.brightness).toBeCloseTo(0.45);
		expect(applied.opacity).toBeCloseTo(0.13125);
	});
	it.each([
		{ size: 0, edge: 1.5 },
		{ size: 0.65, edge: 0 },
		{ size: 1, edge: 0 },
	])("uses a hard edge at size $size", ({ size, edge }) => {
		const { zone } = spinControls({ values: [undefined, size, 0, 1] });
		expect(zone).toEqual({
			centerX: 0,
			centerY: 1,
			sizeIns_1: edge,
			sizeIns_2: edge,
		});
	});
	it.each([
		{ size: 0, collapsed: true },
		{ size: 0.3, collapsed: false },
		{ size: 0.65, collapsed: true },
		{ size: 1, collapsed: true },
	])("emits the expected focus shader at size $size", ({ size, collapsed }) => {
		const { passes } = graphAt({ values: [1, size] });
		for (const i of [0, 1, 2, 3, 4, 6, 7]) {
			expect(passes[i].source).toContain(collapsed ? hardEdge : feather);
			expect(passes[i].source).not.toContain(collapsed ? feather : hardEdge);
		}
	});
	it("binds the three highlights before rotation and lens distortion", () => {
		const { passes } = graphAt({
			values: [0.72, 0.34, 0.64, 0.42, 0.48, 0.84],
		});
		expect(
			passes
				.slice(0, 3)
				.map((p) => [p.uniforms.timeIntensity, p.uniforms.blurIntensity])
		).toEqual([
			[1, 0.8],
			[0.72, 1.8],
			[0.72, 1],
		]);
		expect(passes[3].uniforms).toMatchObject({
			u_Amount: 9,
			u_Quality: 50,
			centerX: 0.64,
			centerY: 0.42,
		});
		expect(passes[3].uniforms.sizeIns_1).toBeCloseTo(0.3153846);
		expect(passes[4].uniforms).toMatchObject({
			u_Radius: 111,
			u_Convergence: 12,
		});
		expect(passes[8].uniforms.uniAlpha).toBeCloseTo(0.735);
		expect(passes[9]).toMatchObject({ width: 360, height: 202 });
		expect(passes.at(-1)?.inputs).toEqual({
			original: 0,
			rendered: passes.length - 1,
		});
	});
	it("keeps the first highlight at zero intensity and preserves zero filter and glow", () => {
		const values = [0, 0.5, 0.5, 0.5, 0, 0];
		const { passes } = graphAt({ values });
		expect(passes[0].uniforms.timeIntensity).toBe(1);
		expect(passes[1].uniforms.u_Amount).toBe(0);
		expect(spinControls({ values })).toMatchObject({
			brightness: 0,
			opacity: 0,
		});
	});
});
