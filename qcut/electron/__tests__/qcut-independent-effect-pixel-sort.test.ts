// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	pixelSortGraph,
	sortClock,
} from "../qcut-independent-effect/seek-pixel-sort.js";
import { SEEK_PIXEL_SORT_PRESETS } from "../qcut-independent-effect/seek-pixel-sort-presets.js";
import { topDownQuad } from "../qcut-independent-effect/source-composite.js";

const [preset] = SEEK_PIXEL_SORT_PRESETS;
function build({
	width = 1920,
	height = 1080,
}: {
	width?: number;
	height?: number;
}) {
	const fragment = Buffer.from("void main(){}");
	return pixelSortGraph({
		width,
		height,
		values: [0.72, 0.34, 0.64],
		data: {
			fragment,
			stages: preset.stages.map((_, i) =>
				i === 5
					? Buffer.from("void main(){gl_FragColor.a = srcColor.a;}")
					: fragment
			),
			animation: undefined,
			textures: [],
			kernel: undefined,
			kernelVertex: undefined,
		},
	});
}
describe("pixel sort", () => {
	it("separates authored startup luminance and explicit zero controls", () => {
		const frame = { time: 0, seconds: 0, duration: 4 };
		expect(sortClock({ values: [] })(frame)[0]).toBe(1);
		expect(sortClock({ values: [0, 0, 0] })(frame)[1]).toBe(1);
		expect(sortClock({ values: [0, 0, 0] })(frame)[4]).toBe(0);
	});
	it("links threshold, feather, highlight and glow to different clocks", () => {
		const pose = sortClock({ values: [0.72, 0.34, 0.64] });
		const at = (seconds: number) => pose({ time: 0, seconds, duration: 4 });
		expect(at(0)[1]).toBeCloseTo(0.28);
		expect(at(0)[4]).toBeCloseTo(0.136);
		expect(at(1 / 12)[3]).toBeCloseTo(0.15168, 4);
		expect(at(1)[2]).toBeCloseTo((0.12 * (22.5 - 13)) / 14);
		expect(at(2)[2]).toBeCloseTo(0.12 * (1 - 32 / 49));
		expect(at(3.9)[2]).toBe(0.03);
		expect(at(3.9)[4]).toBeCloseTo(0);
		expect(at(3.9)[0]).toBeCloseTo(0.34 / 28);
		expect(at(0)[4]).toBeCloseTo(0.136);
	});
	it("uses the previous Sobel color under partial coverage", () => {
		const { passes } = build({});
		expect(passes[2].vertex).toBe(topDownQuad);
		expect(passes[9].inputs).toEqual({
			srcTex: 0,
			combTex: 4,
			blurTex: 9,
			softlightTex: 7,
			retained: 5,
		});
		expect(passes[9].source).toContain("texture(retained,uv).rgb");
		expect(passes[11].uniforms.randomly).toBe(0.64);
		expect(passes[13]).toMatchObject({
			width: 256,
			height: 1280,
			inputs: { infoTexture: 13, inputImageTexture: 11 },
		});
		expect(passes[14].inputs).toEqual({
			inputImageTexture: 10,
			scaleTexture: 14,
			maskTexture: 12,
			infoTexture: 13,
		});
		expect(passes.at(-1)?.inputs).toEqual({ original: 0, rendered: 24 });
	});
	it("keeps small and odd render targets nonempty", () => {
		const { passes } = build({ width: 3, height: 7 });
		expect(passes[0]).toMatchObject({ width: 1, height: 1 });
		expect(passes[1]).toMatchObject({ width: 1, height: 3 });
		expect(passes[10]).toMatchObject({ width: 256, height: 7 });
	});
});
