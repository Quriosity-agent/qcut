// @vitest-environment node
import { describe, expect, it } from "vitest";
import { projectFaceProps } from "../qcut-independent-effect/face-prop-transform.js";
import { faceMaterialDraw } from "../qcut-independent-effect/lumi-face-material.js";
import { FACE_MATERIALS } from "../qcut-independent-effect/lumi-face-material-presets.js";
import { faceSpriteIndices } from "../qcut-independent-effect/lumi-face-motion.js";

function preset({ name }: { name: string }) {
	const profile = FACE_MATERIALS.find((item) => item.name === name);
	if (!profile?.material) throw new Error("Missing masked face profile");
	const sources = profile.sprites.map((sprite) => sprite.source);
	return {
		profile,
		draw: faceMaterialDraw({ sources, material: profile.material }),
	};
}

function project({
	name,
	turned,
	values = [],
}: {
	name: string;
	turned: boolean;
	values?: number[];
}) {
	return projectFaceProps({
		profile: preset({ name }).profile,
		width: 1080,
		height: 1920,
		values,
		camera: {
			axes: turned
				? [
						[0.8, 0, 0.6],
						[0, 1, 0],
						[-0.6, 0, 0.8],
					]
				: [
						[1, 0, 0],
						[0, 1, 0],
						[0, 0, 1],
					],
			origin: [0, 0, -20],
		},
	});
}

describe("Lumi portrait occlusion", () => {
	it("projects both food textures together but places the face between the two", () => {
		const name = "食物环绕";
		const { draw, profile } = preset({ name });
		const [rear, front] = project({ name, turned: true });
		expect(rear).toEqual(front);
		expect(rear.depth[0]).toBeCloseTo(-3.3);
		expect(rear.depth[2]).toBeCloseTo(19.48125);
		expect(faceSpriteIndices({ profile, seconds: 1 })).toEqual([30, 30]);
		expect(profile.streams.map((stream) => stream.strips[0].prefix)).toEqual([
			"h_",
			"q_",
		]);
		expect(draw).toMatch(
			/drawSprite\(tex0[\s\S]+coverage=smoothstep\(0\.01000000,0\.66000000[\s\S]+drawSprite\(tex1/
		);
	});
	it("keeps both butterflies behind the live matte on independent camera-facing planes", () => {
		const name = "手绘蝴蝶";
		const { draw } = preset({ name });
		expect(draw).toMatch(
			/drawSprite\(tex1[\s\S]+drawSprite\(tex0[\s\S]+coverage=smoothstep/
		);
		const full = project({ name, turned: false });
		expect(full).toEqual(project({ name, turned: true }));
		expect(full[0].rows[2]).toBeLessThan(0);
		expect(full[1].rows[2]).toBeGreaterThan(0);
	});
	it("keeps the screen-filling source independent from the tracked hat", () => {
		const { draw, profile } = preset({ name: "来财帽子" });
		expect(profile.material?.backdrop).toBe(true);
		expect(draw).not.toContain("drawSprite(tex0");
		expect(draw).toMatch(
			/texture\(tex0,uv\)[\s\S]+coverage=smoothstep[\s\S]+drawSprite\(tex1,4,qClock\[1\]/
		);
	});
	it("preserves each clip's authored camera space and size controls", () => {
		for (const name of ["金色光环", "佛光"]) {
			const { draw, profile } = preset({ name });
			expect(profile.clip?.packed).toBe(true);
			expect(draw).toContain("smoothstep(0.25000000,0.74000000");
			expect(project({ name, turned: true })).toEqual(
				project({ name, turned: false })
			);
			const [off] = project({ name, turned: false, values: [0] });
			expect(off.opacity).toBe(0);
		}
		const [flame] = project({ name: "头发着火", turned: true });
		expect(flame.depth[0]).toBeCloseTo(-3.24);
		expect(flame.depth[2]).toBeCloseTo(19.2);
	});
	it.each(
		FACE_MATERIALS
	)("requires a portrait matte and verified texture ownership for $name", (profile) => {
		expect(profile.requiresMatte).toBe(true);
		expect(profile.material).toBeDefined();
		const count = profile.clip ? 1 : profile.streams.length;
		const sources = profile.sprites.map((s) => s.source);
		expect([...sources].sort()).toEqual(
			Array.from({ length: count }, (_, i) => i)
		);
	});
	it.each([
		{ sources: [0], behind: 0 },
		{ sources: [0], behind: 2 },
		{ sources: [0, 1], behind: 1.5 },
		{ sources: [0, 1, 2, 3, 4], behind: 1 },
		{ sources: [-1], behind: 1 },
		{ sources: [0.5], behind: 1 },
		{ sources: [0], behind: 1, feather: Number.NaN },
		{ sources: [0], behind: 1, threshold: 1.1 },
	])("rejects invalid sampler or matte constants %j", ({
		sources,
		behind,
		feather = 0.5,
		threshold = 0.5,
	}) => {
		expect(() =>
			faceMaterialDraw({ sources, material: { behind, feather, threshold } })
		).toThrow(RangeError);
	});
});
