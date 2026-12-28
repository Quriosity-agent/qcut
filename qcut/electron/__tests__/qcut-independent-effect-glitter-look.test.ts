import { lookCoordinates } from "../qcut-independent-effect/face-look-profile.js";
import { VAMPIRE_LOOK } from "../qcut-independent-effect/face-look-vampire.js";
import { describe, it, expect } from "vitest";
import {
	angelLook,
	gothicFlash,
	gothicGrid,
	gothicLook,
	haloPlane,
} from "../qcut-independent-effect/face-look-glitter.js";
import { ANGEL_LOOK } from "../qcut-independent-effect/face-look-angel.js";
import { GOTHIC_LOOK } from "../qcut-independent-effect/face-look-gothic.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	lookAssets,
	lookGraph,
	type LookDraw,
} from "../qcut-independent-effect/face-look.js";

function glintScene({
	profile,
	iris = false,
}: Pick<LookDraw, "profile"> & { iris?: boolean }) {
	const size = { width: 480, height: 640 };
	const graph = layerGraph(size);
	const geometry = {
		points: Buffer.alloc(48),
		indices: Buffer.from(Uint16Array.of(0, 1, 2).buffer),
	};
	return {
		...size,
		graph,
		profile,
		active: () => 12,
		camera: () => undefined,
		smoke: () => [],
		values: [0.25, 0.4, 0.7, 0.6],
		assets: {
			mask: geometry,
			sparkleMask: geometry,
			eyes: geometry,
			pupils: iris ? { iris: geometry, mask: geometry } : undefined,
			fit:
				profile.layout === "gothic" || profile.layout === "vampire"
					? geometry
					: undefined,
			files: profile.files.map(() => Buffer.from("void main(){}")),
			images: [],
		},
	};
}

describe("Portrait glints", () => {
	it("retains the 1.5 s loop and the four subframe flashes", () => {
		for (const seconds of [0, 0.1, 0.2, 0.3, 1.5, 1.62, 4.82])
			expect(gothicFlash({ seconds })).toBe(true);
		for (const seconds of [-1, 0.075, 0.19, 0.28, 0.4, 1.49, 2.54])
			expect(gothicFlash({ seconds })).toBe(false);
	});
	it("builds a stable subset of the 30 × 30 tiles with bounded quad indices", () => {
		const grid = gothicGrid();
		const vertices = grid.points.length / 16;
		const indices = Array.from(
			new Uint16Array(
				grid.indices.buffer,
				grid.indices.byteOffset,
				grid.indices.length / 2
			)
		);
		expect(vertices / 4).toBeGreaterThan(300);
		expect(vertices / 4).toBeLessThan(405);
		expect(indices).toHaveLength((vertices / 4) * 6);
		expect(Math.max(...indices)).toBe(vertices - 1);
		expect(indices.slice(0, 6)).toEqual([0, 1, 3, 1, 2, 3]);
		expect(grid.points.equals(gothicGrid().points)).toBe(true);
	});
	it("projects the halo from the head transform and clears it on face loss", () => {
		const model = Float32Array.of(
			12,
			0,
			0,
			0,
			0,
			12,
			0,
			0,
			0,
			0,
			12,
			0,
			0,
			20,
			0,
			1
		);
		const frame = { width: 1080, height: 1920, model };
		expect(haloPlane(frame)).toEqual(Array(9).fill(0));
		const camera = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, -60];
		const m = haloPlane({ ...frame, camera });
		const uv = ({ x, y }: { x: number; y: number }) => {
			const row = (i: number) => m[i] * x + m[i + 1] * y + m[i + 2];
			return [0.5 + (0.5 * row(0)) / row(6), 0.5 - (0.5 * row(3)) / row(6)];
		};
		const center = uv({ x: 0, y: 2 / 3 });
		expect(center[0]).toBeCloseTo(0.5);
		expect(center[1]).toBeCloseTo(0.5);
		const edge = uv({ x: 32 / 45, y: 4 / 15 });
		expect(edge[0]).toBeCloseTo(1);
		expect(edge[1]).toBeCloseTo(1);
		expect(() => haloPlane({ ...frame, camera: [0] })).toThrow(/camera/);
	});
	it("grades the bloom before adding straight-alpha stars and the final texture", () => {
		const draw = glintScene({ profile: ANGEL_LOOK });
		const { graph } = draw;
		const base = graph.stage({
			source: "void main(){}",
			inputs: {},
			uniforms: {},
		});
		const result = angelLook({ ...draw, base });
		const [, peak, horizontal, bloom, grade, mask, stars, composite, final] =
			graph.passes;
		expect(peak.inputs.u_albedo).toBe(base);
		expect(peak.uniforms.lowValue).toBe(0.75);
		expect(horizontal.inputs.inputImageTexture).toBe(2);
		expect(bloom.inputs).toEqual({
			inputImageTexture: 3,
			oriImageTexture: base,
		});
		expect(grade.inputs).toEqual({ base: 4, palette: -6 });
		expect(grade.uniforms.strength).toBe(0.6);
		expect(mask.inputs).toEqual({ surface: -2, falloff: -15 });
		expect(mask).toMatchObject({ width: 180, height: 320 });
		expect(mask.depthClear).toBe("transparent-replace");
		expect(stars.inputs.u_mask).toBe(6);
		expect(stars.source).toContain("pixel.rgb*=pixel.a;");
		expect(composite.inputs).toEqual({ image: 5, glints: 7 });
		expect(final.inputs).toEqual({
			inputImageTexture: 8,
			alphaTexture: base,
			sucaiTexture: -14,
		});
		expect(final.uniforms.sucaiAlpha).toBe(0.6);
		expect(result).toBe(graph.passes.length);
	});
	it("applies silver paint before the negative and primes glint controls on restart", () => {
		const draw = glintScene({ profile: GOTHIC_LOOK });
		draw.assets.files[7] = Buffer.from(
			"void main(){float gray=-0.4;float strength=pow(gray,1./2.2);}"
		);
		const { graph } = draw;
		gothicLook({ ...draw, base: 0 });
		const [silver, composite, fxaa, mask, average, stars, final] = graph.passes;
		expect(silver.inputs).toMatchObject({ base: 0, powder: -9, glitter: -10 });
		expect(composite.inputs).toMatchObject({ background: 0, foreground: 1 });
		expect(fxaa.inputs.scene).toBe(2);
		expect(mask.inputs).toEqual({ surface: -2, falloff: -13 });
		expect(mask).toMatchObject({ width: 180, height: 320 });
		expect(mask.depthClear).toBe("transparent-replace");
		expect(average).toMatchObject({
			width: 180,
			height: 320,
			inputs: { image: 3 },
		});
		expect(stars.depthClear).toBe("transparent-additive");
		expect(stars.source).toContain("pow(abs(gray),");
		expect(stars.source).not.toContain("pow(gray,");
		expect(stars.inputs).toMatchObject({
			maskTexture: 4,
			avgTexture: 5,
			kiraTexture: -11,
		});
		expect(final.inputs).toEqual({
			u_albedo: 3,
			kira2Texture: 6,
			u_greyFilterTexture: -5,
		});
		const read = ({ seconds }: { seconds: number }) => {
			const bytes = graph.timing({ seconds, time: seconds, duration: 2 });
			const [size, rotation] = [0, 4].map((offset) =>
				bytes.readFloatLE(5 * 32 + offset)
			);
			return [
				size,
				rotation,
				bytes.readFloatLE(6 * 32),
				bytes.readFloatLE(6 * 32 + 4),
			];
		};
		expect(read({ seconds: 0 })).toEqual([Math.fround(1.7), 0, 1, 1]);
		expect(read({ seconds: 0.25 })).toEqual([Math.fround(1.7), 0, 1, 1]);
		expect(read({ seconds: 0.5 })).toEqual([
			Math.fround(0.8),
			Math.fround(0.6 * Math.PI),
			0.25,
			0,
		]);
		expect(read({ seconds: 0 })).toEqual([Math.fround(1.7), 0, 1, 1]);
	});
	it("feeds fitted silver from both the eyelid and face composites", () => {
		const draw = glintScene({ profile: GOTHIC_LOOK });
		expect(lookGraph(draw)).toBeTypeOf("function");
		expect(draw.graph.passes[4].inputs).toMatchObject({
			base: 4,
			surface: -4,
			powder: -9,
			glitter: -10,
		});
		expect(draw.graph.passes[5].inputs).toMatchObject({
			background: 4,
			foreground: 5,
		});
		expect(draw.graph.passes.at(-1)?.inputs).toMatchObject({
			u_albedo: 7,
			kira2Texture: 10,
		});
	});
	it("keeps the iris stencil independent of the eyelid and lip rectangles", () => {
		expect(lookCoordinates(ANGEL_LOOK)).toEqual({
			paint: "classic",
			stencil: "compact",
		});
		for (const profile of [VAMPIRE_LOOK, GOTHIC_LOOK]) {
			const draw = glintScene({ profile, iris: true });
			lookGraph(draw);
			const { passes } = draw.graph;
			const paint = passes.map(({ source }) => source).join("\n");
			const iris = passes.find(
				({ inputs }) => "iris" in inputs && "mask" in inputs
			);
			if (profile.layout === "gothic") {
				expect(paint).toContain("eyelids=(vUv-vec2(.275,.44))");
				expect(paint).toContain("lips=(vUv-vec2(.385,.255))");
			} else {
				expect(paint).toContain("eyelids=vUv*vec2(2.,4.)-vec2(.5,1.75)");
				expect(paint).toContain("lips=vUv*vec2(4.,8.)-vec2(1.5,1.8)");
			}
			expect(iris?.source).toContain(
				profile.layout === "vampire"
					? "uv=vUv*vec2(2.,4.)-vec2(.5,1.75)"
					: "uv=(vUv-vec2(.271,.439))"
			);
		}
	});
	it("filters the tracked face before the eye overlay and composites smoke over the original", () => {
		const draw = glintScene({ profile: VAMPIRE_LOOK, iris: true });
		lookGraph(draw);
		const { passes } = draw.graph;
		const aa = passes.findIndex(({ inputs }) => "scene" in inputs);
		expect(aa).toBeGreaterThan(0);
		const eye = passes.find(({ inputs }) => "u_dst" in inputs);
		expect(eye?.inputs.u_dst).toBe(aa + 1);
		expect(passes.at(-2)?.inputs).toMatchObject({
			smoke: -6,
			matte: -5,
			flight: -7,
		});
		expect(passes.at(-1)?.inputs).toMatchObject({
			background: 0,
			foreground: passes.length - 1,
		});
	});
	it("checks material slots before allocating textures", async () => {
		expect(ANGEL_LOOK.files).toHaveLength(14);
		expect(ANGEL_LOOK.images).toHaveLength(15);
		for (const profile of [GOTHIC_LOOK, ANGEL_LOOK]) {
			expect(profile.files.at(-1)?.segments.at(-1)).toBe(
				"mask_faceuv22994_mesh.mesh"
			);
			expect(profile.images.at(-1)?.segments.at(-1)).toBe("mask.png");
		}
		expect(GOTHIC_LOOK.files).toHaveLength(11);
		expect(GOTHIC_LOOK.images).toHaveLength(14);
		await expect(
			lookAssets({ profile: { ...ANGEL_LOOK, files: [] } })
		).resolves.toBeUndefined();
		await expect(
			lookAssets({ profile: { ...GOTHIC_LOOK, images: [] } })
		).resolves.toBeUndefined();
	});
});
