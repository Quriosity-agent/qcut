// @vitest-environment node
import { expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { glowEdges } from "../qcut-independent-effect/layer-fxaa.js";
import {
	edgeSharpen,
	gaussianEdgeSource,
} from "../qcut-independent-effect/seek-edge-pass.js";
import { hdrPulse } from "../qcut-independent-effect/seek-hdr.js";

const animation = Buffer.from(`local ae_attribute={
["ADBE_IE_6bef21f3d8718ceb19fdaaf-0001_0_0"]={{{0,0,1,1},{0,90},{{1.4},{2.4}}}}
}`);
it("evaluates HDR gain on the authored timebase, including zero speed and wrap", () => {
	const gain = ({ speed }: { speed: number }) =>
		hdrPulse({ animation, values: [0.75, 0, 0, 0, 0, 0, speed] });
	const middle = { seconds: 1.5, time: 0, duration: 8 };
	expect(gain({ speed: 0 })(middle)).toBe(1.5);
	expect(gain({ speed: 1 })(middle)).toBeCloseTo(2, 3);
	expect(gain({ speed: 1 })({ ...middle, seconds: 3 })).toBeCloseTo(1.5, 3);
	expect(() => hdrPulse({ values: [] })).toThrow();
});
it("uses a narrower edge target than the luminance blur and preserves graph order", () => {
	const size = { width: 321, height: 181 };
	const graph = layerGraph(size);
	const materials = Array.from({ length: 3 }, () =>
		Buffer.from("void main(){}")
	);
	const last = edgeSharpen({
		...size,
		graph,
		materials,
		layer: 0,
		samples: 51,
		quantity: 2.52,
	});
	expect(last).toBe(6);
	expect(
		graph.passes
			.slice(1, 5)
			.map((p) => [
				p.width,
				p.height,
				p.uniforms.GLOWSAMPLE,
				p.uniforms.u_Angle,
			])
	).toEqual([
		[160, 90, 30, 0],
		[96, 54, 30, 90],
		[160, 90, 51, 0],
		[160, 90, 51, 90],
	]);
	expect(graph.passes[5].inputs).toEqual({
		edgeTex: 3,
		blurTex: 5,
		u_albedo: 0,
	});
});
it("rounds the transfer exponent once and fuses all six HDR edge taps", () => {
	const source = Buffer.from(
		"1./2.2 + " + "abs(-2.0 * lumaX + lumaPair) ".repeat(6)
	);
	const adjusted = glowEdges({ bytes: source }).toString();
	expect(adjusted).toContain(String(Math.fround(1 / 2.2)));
	expect(adjusted.match(/fma\(/g)).toHaveLength(6);
	expect(() => glowEdges({ bytes: source.subarray(7) })).toThrow();
	expect(() => glowEdges({ bytes: source.subarray(0, 83) })).toThrow();
});

it("accumulates Gaussian weight before sample quantization", () => {
	const bytes = Buffer.from(`float sigma = 4.0;
 weight=normpdf(float(i)/s*15.0, sigma);
 sum_weight += weight * 2.0;`);
	const source = gaussianEdgeSource({ bytes });
	expect(source).toContain("float distanceRatio=float(i)/s;");
	expect(source).toContain("weight=gaussianWeight*.099735");
	expect(source).toContain("sum_weight=fma(gaussianWeight,.19947,sum_weight)");
	expect(source).not.toContain("normpdf(");
	for (const invalid of ["sigma = 4.0", "sum_weight", "15.0"]) {
		const malformed = Buffer.from(bytes.toString().replace(invalid, ""));
		expect(() => gaussianEdgeSource({ bytes: malformed })).toThrow(/kernel/);
	}
});
