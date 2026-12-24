// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	albumGraph,
	isSceneAlbum,
	type SceneAlbumKind,
} from "../qcut-independent-effect/scene-album.js";
import { SCENE_ALBUM_PRESETS } from "../qcut-independent-effect/scene-album-presets.js";
import {
	stripFrame,
	sliceFrame,
	sliceFaces,
} from "../qcut-independent-effect/scene-album-layout.js";
import { cardCamera } from "../qcut-independent-effect/scene-card-camera.js";
import { lumiPhase } from "../qcut-independent-effect/lumi-material.js";

const plain =
	"fragmentShader: `uniform sampler2D uMap; varying vec2 vUv; void main(){gl_FragColor=texture2D(uMap,vUv);}`";
function graphFor({
	kind,
	width = 1920,
	height = 1080,
	text = plain,
	speed = 0.5,
}: {
	kind: SceneAlbumKind;
	width?: number;
	height?: number;
	text?: string;
	speed?: number;
}) {
	return albumGraph({ width, height, kind, values: [speed], text });
}
function sample({
	graph,
	seconds,
}: {
	graph: ReturnType<typeof albumGraph>;
	seconds: number;
}) {
	const b = graph.timing({ time: seconds, seconds, duration: 30 });
	const skip = graph.clockSlots * 32 + 48;
	return Array.from({ length: (b.length - skip) / 4 }, (_, k) =>
		b.readFloatLE(skip + 4 * k)
	);
}
describe("local album scenes", () => {
	it("pins each fallback without confusing the ten photo slots", () => {
		const fingerprints = new Set<string>();
		for (const profile of SCENE_ALBUM_PRESETS) {
			expect(isSceneAlbum(profile.kind)).toBe(true);
			expect(profile.textures).toHaveLength(10);
			expect(new Set(profile.textures.map((t) => t.sha256)).size).toBe(10);
			expect(
				profile.textures.every(
					(t) => t.jpegTable && t.width === 300 && t.height === 300
				)
			).toBe(true);
			fingerprints.add(JSON.stringify(profile.textures));
		}
		expect(fingerprints.size).toBe(1);
		expect(isSceneAlbum("other")).toBe(false);
	});
	it("builds ten aspect-fit passes, one depth layer and one source composite", () => {
		for (const [width, height, scale] of [
			[1920, 1080, [16 / 9, 1]],
			[1080, 1920, [1, 16 / 9]],
			[540, 540, [1, 1]],
		] as const) {
			const graph = graphFor({ kind: "strip-album", width, height });
			expect(graph.passes).toHaveLength(12);
			for (const [i, pass] of graph.passes.slice(0, 10).entries()) {
				expect(pass.inputs).toEqual({ photo: -i - 1 });
				expect(pass.uniforms.scale).toEqual(scale);
			}
			const surface = graph.passes[10];
			expect(surface.mesh).toEqual({ vertices: 404, indices: 606 });
			expect(surface.depthClear).toBe("transparent");
			expect(surface.inputs).toMatchObject({
				photo0: 1,
				photo9: 10,
				backdrop: 0,
			});
			expect(surface.vectorTracks).toEqual([
				{ name: "qCards", width: 4, count: 303 },
			]);
			expect(graph.passes[11].inputs).toEqual({ original: 0, rendered: 11 });
		}
	});
	it("repeats at the authored period even after a backwards seek", () => {
		for (const { kind, defaultDurationMs } of SCENE_ALBUM_PRESETS) {
			const graph = graphFor({ kind });
			const initial = sample({ graph, seconds: 0 });
			const moving = sample({ graph, seconds: 0.375 });
			expect(initial.every(Number.isFinite)).toBe(true);
			expect(moving).not.toEqual(initial);
			expect(sample({ graph, seconds: defaultDurationMs / 1000 })).toEqual(
				initial
			);
			expect(sample({ graph, seconds: 0.375 })).toEqual(moving);
		}
	});
	it("rejects changed sampler names and invalid camera or clock inputs", () => {
		expect(() =>
			graphFor({
				kind: "spiral-album",
				text: plain.replaceAll("uMap", "wrong"),
			})
		).toThrow();
		for (const v of [0, -1, Number.NaN, Infinity]) {
			expect(() => cardCamera({ focal: v })).toThrow();
			expect(() => lumiPhase({ seconds: 1, speed: 0.5, period: v })).toThrow();
		}
		expect(lumiPhase({ seconds: 2.5, speed: 1, period: 5 })).toBe(0);
		expect(lumiPhase({ seconds: 2.5, speed: 0, period: 5 })).toBe(0.25);
	});
	it("matches a full cycle across the two alternating stacks", () => {
		const graph = graphFor({ kind: "zigzag-album" });
		const cells = sample({ graph, seconds: 0.45 });
		expect(cells).toHaveLength(120);
		expect(cells[10]).toBe(48);
		expect(cells.at(-2)).toBe(12);
		expect(cells.at(-9)).toBe(9);
		const vortex = sample({
			graph: graphFor({ kind: "spiral-album" }),
			seconds: 2,
		});
		expect(vortex).toHaveLength(360);
		expect(new Set(vortex.filter((_, i) => i % 12 === 3)).size).toBe(10);
	});
	it("keeps paired triangles on different diagonals and in front of the base", () => {
		const { indices, points } = sliceFaces();
		const cells = Array.from({ length: indices.length / 2 }, (_, i) =>
			indices.readUInt16LE(i * 2)
		);
		expect(cells.length).toBe(72);
		expect(new Set(cells.slice(12, 18))).toEqual(
			new Set([9, 8, 11, 12, 14, 15])
		);
		expect(Math.max(...cells)).toBeLessThan(points.length / 16);
		const frame = sliceFrame({ ms: 4750 });
		expect(frame).toHaveLength(21 * 12);
		expect(frame[10]).toBe(19.5);
		expect(frame.at(-2)).toBe(9.5);
		expect(frame.at(-10)).toBeCloseTo(-frame[frame.length - 22]);
	});
	it("holds all five lanes through the delay, then reverses adjacent lanes", () => {
		expect(stripFrame({ ms: 110 })).toEqual(stripFrame({ ms: 0 }));
		const rows = stripFrame({ ms: 3000 });
		expect(rows).toHaveLength(1200);
		const depths = rows.filter((_, i) => i % 12 === 10);
		expect(depths).toEqual([...depths].sort((a, b) => b - a));
	});
});
