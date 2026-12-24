// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	pixelShockGraph,
	pixelSortSource,
	shockTime,
} from "../qcut-independent-effect/seek-pixel-shock.js";
import { SEEK_PIXEL_SHOCK_PRESETS } from "../qcut-independent-effect/seek-pixel-shock-presets.js";

const [preset] = SEEK_PIXEL_SHOCK_PRESETS;
const rank = Buffer.from(
	"void main(){gl_FragColor=texture2D(infoTexture, uv0)+texture2D(inputImageTexture, uv0);}"
);
const material = Buffer.from("void main(){}");
function graphAt({
	height = 721,
	values = [],
}: {
	height?: number;
	values?: number[];
}) {
	const animation = Buffer.from(`local AE={
 Position_7={k={{0,540,960}},s={}},
 Horizontal_Intensity_9={k={{0,20}},s={}},Vertical_Intensity_9={k={{0,-10}},s={}},
 Opacity_8={k={{0,80}},s={}},
 Threshold_5={k={{0,50}},s={}},Turn_5={k={{0,180}},s={}},Opacity_5={k={{0,90}},s={}},
 Threshold_4={k={{0,75}},s={}},Turn_4={k={{0,90}},s={}},Opacity_4={k={{0,70}},s={}}
 }`);
	return pixelShockGraph({
		width: 1280,
		height,
		values,
		data: {
			fragment: material,
			stages: preset.stages.map((_, index) => (index === 7 ? rank : material)),
			animation,
			textures: [Buffer.of(0)],
			kernel: undefined,
			kernelVertex: undefined,
		},
	});
}
describe("pixel shock", () => {
	it("pins the color blend and the ordered pair of sort passes", () => {
		expect(preset.stages[2].sha256).toMatch(/^bf714/);
		const { passes } = graphAt({});
		expect(passes).toHaveLength(19);
		for (const i of [8, 15]) {
			expect(passes[i]).toMatchObject({
				width: 256,
				height: 1280,
				inputs: {
					infoTexture: i,
					maskTexture: i - 1,
					inputImageTexture: i - 3,
				},
			});
			expect(passes[i - 1]).toMatchObject({ width: 256, height: 360 });
		}
		expect(passes[11].inputs).toEqual({ inputImageTexture: 11 });
		expect(passes[18].inputs).toEqual({ original: 0, rendered: 18 });
	});
	it("keeps continuous image samples separate from discrete ranks", () => {
		const source = pixelSortSource({ bytes: rank });
		expect(source).toContain("texelFetch(infoTexture");
		expect(source).toContain("texture2D(inputImageTexture, uv0)");
		expect(() => pixelSortSource({ bytes: material })).toThrow(/sorting/);
	});
	it("retimes both sides of the wrap and fades only at the actual tail", () => {
		expect(shockTime({ seconds: 1.25, duration: 2, speed: 1 })).toEqual({
			seconds: 0.5,
			fade: 1,
		});
		expect(
			shockTime({ seconds: 3.85, duration: 4, speed: 0 }).fade
		).toBeCloseTo(0.5);
		expect(shockTime({ seconds: 4, duration: 4, speed: 1 }).fade).toBe(0);
	});
	it("keeps both thresholds independent on rewind", () => {
		const graph = graphAt({ height: 1 });
		expect(graph.passes[4].height).toBe(1);
		const start = { seconds: 0, time: 0, duration: 4 };
		const buf = graph.timing(start);
		expect(buf.readFloatLE(32 * 4)).toBeCloseTo(0.75);
		expect(buf.readFloatLE(32 * 4 + 4)).toBe(-90);
		expect(buf.readFloatLE(32 * 11)).toBeCloseTo(0.875);
		const tail = graph.timing({ ...start, seconds: 3.85 });
		expect(tail.readFloatLE(32 * 11 + 8)).toBeCloseTo(0.35);
		expect(graph.timing({ ...start })).toEqual(buf);
	});
});
