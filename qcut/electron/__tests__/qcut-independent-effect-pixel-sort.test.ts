// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	pixelSortGraph,
	sortClock,
} from "../qcut-independent-effect/seek-pixel-sort.js";
import { SEEK_PIXEL_SORT_PRESETS } from "../qcut-independent-effect/seek-pixel-sort-presets.js";
import { topDownQuad } from "../qcut-independent-effect/source-composite.js";

const [preset] = SEEK_PIXEL_SORT_PRESETS;
function stageFixture({ index }: { index: number }) {
	switch (index) {
		case 0:
			return Buffer.from("void main(){ddir = angle * density / samples;}");
		case 2:
			return Buffer.from(`varying vec2 blurCoordinates[9];
void main(){vec2 topLeft=blurCoordinates[0];vec2 bottomRight=blurCoordinates[8];
SobelX = ApplyTemplate(SobelTemplateX, src);
SobelY = ApplyTemplate(SobelTemplateY, src);}`);
		case 5:
			return Buffer.from(`float screen(float base, float blend){return 1.0-((1.0-base)*(1.0-blend));}
 void main(){combColor=1. - (1. - srcColor) * (1. - combColor);gl_FragColor.a = srcColor.a;}`);
		case 7:
			return Buffer.from(`float hash21(vec2 p){vec2 p2=p;return fract((p2.x+p2.y)*p2.y);}
 void main(){float noise=hash21(uv0)+0.001;}`);
		default:
			return Buffer.from("void main(){}");
	}
}
function build({
	width = 1920,
	height = 1080,
	invalidStage = -1,
}: {
	width?: number;
	height?: number;
	invalidStage?: number;
}) {
	const fragment = Buffer.from("void main(){}");
	return pixelSortGraph({
		width,
		height,
		values: [0.72, 0.34, 0.64],
		data: {
			fragment,
			stages: preset.stages.map((_, index) =>
				index === invalidStage ? fragment : stageFixture({ index })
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
	it("matches the native threshold at two equal-luma boundaries", () => {
		const pose = sortClock({ values: [0.72, 0.34, 0.64] });
		const threshold = ({ frame }: { frame: number }) =>
			Math.fround(pose({ seconds: frame / 24, time: 0, duration: 80 / 24 })[1]);
		expect(threshold({ frame: 57 })).toBe(0.7930000424385071);
		expect(threshold({ frame: 67 })).toBe(0.8830001354217529);
		expect(threshold({ frame: 57 })).toBeGreaterThan(
			Math.fround((230 * 299 + 205 * 587 + 115 * 114) / 255000)
		);
	});
	it("preserves the order of ray stepping, screen blend and noise bias", () => {
		const { passes } = build({});
		expect(passes[1].source).toEqual(passes[2].source);
		expect(passes[1].source).toContain("min(screen.x,screen.y)*(.5/angleVal)");
		expect(passes[9].source).toContain("fma(base-1.");
		expect(passes[9].source).toContain("fma(srcColor-1.");
		expect(passes[11].source).toContain("(h+.001)-floor(h)");
		expect(passes[11].source).not.toContain("hash21(uv0)+0.001");
		for (const invalidStage of [0, 2, 5, 7])
			expect(() => build({ invalidStage })).toThrow(/shader expression/);
	});
	it("preserves Sobel evaluation order across opposite corners", () => {
		const { passes } = build({});
		const edges = passes[4].source;
		expect(edges).toContain("vec2(-1,-1)");
		expect(edges).toContain("vec2(1,1)");
		expect(edges).toContain(
			"SobelX=-src[0]+src[2]-2.*src[3]+2.*src[5]-src[6]+src[8];"
		);
		expect(edges).toContain(
			"SobelY=-src[0]-2.*src[1]-src[2]+src[6]+2.*src[7]+src[8];"
		);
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
