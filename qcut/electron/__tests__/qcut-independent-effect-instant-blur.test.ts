import { describe, expect, it } from "vitest";
import { instantBlurGraph } from "../qcut-independent-effect/instant-blur.js";

function fixture() {
	const names = [
		"uScanLineJitter_x",
		"uScanLineJitter_y",
		"uColorDrift_x",
		"uColorDrift_y",
	];
	const script = Buffer.from(
		names
			.map((name, j) => {
				const seq = Array.from({ length: 16 - j }, (_, i) => i / 16);
				return "local " + name + " = {" + seq.join(",") + "}";
			})
			.join("\n")
	);
	return {
		width: 480,
		height: 640,
		maskWidth: 128,
		maskHeight: 176,
		script,
		values: [],
		shaders: names.slice(0, 3).map(() => Buffer.from("void main(){}")),
	};
}
describe("instant blur with a portrait mask", () => {
	it("expands the mask at half size and restores the input alpha at full size", () => {
		const graph = instantBlurGraph(fixture());
		const [expand, pass, alpha] = graph.passes;
		expect(expand).toMatchObject({
			width: 240,
			height: 320,
			inputs: { inputImageTexture: 0, inputImageTexture2: -1 },
			uniforms: { canvas: [480, 640] },
		});
		expect(pass.inputs).toEqual({
			inputImageTexture: 1,
			inputImageTexture3: 0,
		});
		expect(pass.uniforms.blurStep).toEqual([3, 0]);
		expect(alpha.inputs).toEqual({ u_InputTex: 0, u_OutputTex: 2 });
	});
	it("uses the native segment start for frame boundaries, loops each track and handles backward seeks", () => {
		const graph = instantBlurGraph({ ...fixture(), values: [0.5, 0.25] });
		const pass = graph.passes[1];
		expect(pass.uniforms.blurStep).toEqual([1.5, 0]);
		const tick = ({ seconds }: { seconds: number }) => {
			const bytes = graph.timing({ seconds, time: seconds, duration: 4 });
			return Array.from(
				{ length: 4 },
				(_, j) => 64 * bytes.readFloatLE(32 * pass.clockSlot + 4 * j)
			);
		};
		expect(tick({ seconds: 0.1 })).toEqual([2, 2, 2, 2]);
		expect(tick({ seconds: 0.2 })).toEqual([6, 6, 6, 6]);
		expect(tick({ seconds: 0.5 })).toEqual([14, 14, 0, 1]);
		expect(tick({ seconds: 1 })).toEqual([14, 0, 2, 4]);
		expect(tick({ seconds: 0.5 })).toEqual([14, 14, 0, 1]);
	});
	it("rejects missing mask shapes, effects, invalid controls and nonliteral jitter tracks", () => {
		for (const change of [
			{ maskWidth: 0 },
			{ shaders: [] },
			{ values: [NaN] },
			{ script: Buffer.from("local uScanLineJitter_x = { time() }") },
		]) {
			expect(() => instantBlurGraph({ ...fixture(), ...change })).toThrow();
		}
	});
});
