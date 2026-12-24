// @vitest-environment node
import { describe, it, expect } from "vitest";
import { flightGraph } from "../qcut-independent-effect/layer-flight.js";
import { reboundClock } from "../qcut-independent-effect/layer-flight-rebound.js";
import { flightLens } from "../qcut-independent-effect/layer-flight-camera.js";

const vectors: Record<string, string> = {
	position: "105,50,0",
	scale: "100,100,100",
	orientation: "0,0,0",
	p0_scale: "120,120,100",
};
const numbers: Record<string, number> = {
	"lumi_find_edge_134-effect0#brightness": 10,
	"AE_Transform_134-trs#opacity": 72,
	"S_Glow_135-effect0#brightness": 0.5,
	"S_Glow_135-effect0#threshold": 0.61,
	"lumi_contrast_135-effect1#intensity": 0.1,
	"Gaussian_Blur_Root_136-effect0#intensity": 8,
	"LumiDirectionBlur_136-effect1#intensity": 6,
	"Exposure_Root_137-effect0#exposure": 0.2,
	"Exposure_Root_137-effect0#grayscale_correct": 0.98,
};
const keys = [
	...Object.entries(vectors).map(([k, v]) => [
		`AE_Transform_130-trs#${k}#vector`,
		v,
	]),
	...Object.entries(numbers).map(([k, v]) => [k + "#number", String(v)]),
]
	.map(([k, v]) => `["${k}"]={{{0,0,1,1},{0,3},{{${v}},{${v}}}}}`)
	.join(",");
const animation = Buffer.from("local ae_keyframes={" + keys + "}");
const size = { width: 1080, height: 1920 };
function make({ values = [] }: { values?: number[] } = {}) {
	return flightGraph({
		...size,
		kind: "glow-rebound",
		values,
		animation,
		stages: Array.from({ length: 20 }, () =>
			Buffer.from("void main(){gl_FragColor=vec4(1.);}")
		),
	}).graph;
}
function frame({ seconds }: { seconds: number }) {
	return { time: seconds, seconds, duration: 4 };
}
describe("rebound camera and illuminated contours", () => {
	it("loops before the scaled release and retains microsecond resolution", () => {
		const read = reboundClock({});
		expect(read(frame({ seconds: 2.7666694 })).time).toBeCloseTo(2.766669, 7);
		expect(read(frame({ seconds: 2.7666696 })).time).toBe(0);
		expect(read(frame({ seconds: 3.85 })).release).toBeCloseTo(0.499995);
		expect(
			reboundClock({ speed: 1 })(frame({ seconds: 3.85 })).release
		).toBeCloseTo(0.99999);
		expect(read({ ...frame({ seconds: 1.9 }), duration: 2 }).release).toBe(1);
	});
	it("passes the edge layer through a separate camera, a white glow ramp and a screen blend", () => {
		const { passes } = make();
		expect(passes).toHaveLength(25);
		expect(passes[7].sourceAlpha).toBe(true);
		expect(passes[7].uniforms.u_glowColors).toBe(1);
		expect(passes[10].inputs.inputTex).toBe(10);
		expect(passes[11].inputs).toEqual({ u_BaseTexure: 1, u_SourceTexture: 11 });
		expect(passes[11].uniforms.u_BlendMode).toBe(12);
		expect([passes[12].width, passes[12].height]).toEqual([240, 426]);
	});
	it("propagates ordered slider bindings and keeps the threshold independent of release", () => {
		const graph = make({ values: [0.75, 0.34, 1 / 3, 0.42] });
		const data = graph.timing(frame({ seconds: 0.5 }));
		expect(data.readFloatLE(32 * 3)).toBeCloseTo(0.34);
		expect(graph.passes[3].uniforms.u_colorIntensity).toBeCloseTo(0.42);
		expect(data.readFloatLE(32 * 10)).toBeCloseTo(0.72);
		expect(data.readFloatLE(32 * 12 + 4)).toBeCloseTo(0.61);
		expect(data.readFloatLE(32 * 19)).toBe(24);
		expect(data.readFloatLE(32 * 21)).toBe(9);
		expect(
			make()
				.timing(frame({ seconds: 1 }))
				.readFloatLE(32 * 19)
		).toBe(8);
	});
	it("evaluates both closing transforms without retaining state across seeks", () => {
		const graph = make();
		const time = frame({ seconds: 3.85 });
		const data = graph.timing(time);
		const { depth } = flightLens(size);
		const offset = graph.clockSlots * 32;
		expect(data.readFloatLE(offset) / depth).toBeCloseTo(
			1 + 0.2 * 0.499995 ** 2,
			5
		);
		expect(data.subarray(offset, offset + 48)).toEqual(
			data.subarray(offset + 48)
		);
		expect(data.readFloatLE(32 * 17)).toBeCloseTo(0.5 * 0.499995);
		graph.timing(frame({ seconds: 0.125 }));
		expect(graph.timing(time)).toEqual(data);
	});
});
