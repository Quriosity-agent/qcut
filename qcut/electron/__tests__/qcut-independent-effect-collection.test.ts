// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	collectionGraph,
	type CollectionKind,
	filmLayout,
	isCollection,
} from "../qcut-independent-effect/seek-collection.js";
import { SEEK_COLLECTION_PRESETS } from "../qcut-independent-effect/seek-collection-presets.js";
import { pathPoints } from "../qcut-independent-effect/seek-collection-motion.js";

const motion = Array.from(
	{ length: 202 },
	(_, i) => "{x=" + i + ",y=640}"
).join(",");
const sizes = Array.from({ length: 202 }, () => "{x=100,y=100}").join(",");
const path = "{position={" + motion + "},scale={" + sizes + "}}";
const animation = Buffer.from(
	`local IMG1=${path}
local IMG2=${path}
local MOTION={${Array.from({ length: 32 }, (_, i) => i).join(",")}}
local clipname_idx1={1,0}
local clipname_idx2={8,0}
local clipname_idx3={11,0}`
);
function build({
	kind,
	values = [],
	data = animation,
}: {
	kind: CollectionKind;
	values?: number[];
	data?: Buffer;
}) {
	const preset = SEEK_COLLECTION_PRESETS.find((p) => p.kind === kind);
	if (!preset) throw new Error("Unknown collection.");
	return collectionGraph({
		kind,
		values,
		width: 1920,
		height: 1080,
		shaders: [preset.fragment, ...preset.stages].map(() =>
			Buffer.from("varying vec2 v_uv; void main() {}")
		),
		animation: data,
	});
}
describe("Seek photo compositions", () => {
	it.each(SEEK_COLLECTION_PRESETS)("binds $name to verified inputs", ({
		kind,
		textures,
		streams,
	}) => {
		expect(isCollection(kind)).toBe(true);
		const { passes } = build({ kind });
		for (const [index, { inputs }] of passes.entries()) {
			for (const source of Object.values(inputs)) {
				expect(Number.isInteger(source)).toBe(true);
				expect(source).toBeLessThanOrEqual(index);
				expect(source).toBeGreaterThanOrEqual(
					-streams.length - textures.length
				);
			}
		}
		for (const stream of streams) {
			for (const strip of stream.strips) {
				expect(strip.sha256).toMatch(/^[0-9a-f]{64}$/);
				expect(strip.frames).toBeGreaterThan(0);
			}
		}
	});
	it("freezes the scene before the first motion event, then wraps the last segment", () => {
		const kind = "moving-window";
		const idle = build({ kind });
		expect(idle.clock({ seconds: 0 })).toEqual(idle.clock({ seconds: 2 }));
		const still = build({ kind, values: [1, 0] });
		expect(still.clock({ seconds: 2 })[0]).toBe(0);
		const moved = build({ kind, values: [0, 0.6] });
		expect(moved.clock({ seconds: 1 / 32 })[0]).toBeCloseTo(0.5 / 720, 6);
		expect(moved.clock({ seconds: 201.5 / 16 })[4]).toBeCloseTo(100.5 / 720, 6);
		expect(moved.clock({ seconds: 202 / 16 })).toEqual(
			moved.clock({ seconds: 0 })
		);
	});
	it("rejects missing or truncated motion tables", () => {
		expect(isCollection("not-an-effect")).toBe(false);
		expect(() =>
			pathPoints({ name: "IMG1", text: "local IMG1={position={},scale={}}" })
		).toThrow(/window/);
		expect(() =>
			build({ kind: "film-five", data: Buffer.from("local MOTION={0}") })
		).toThrow(/film/);
		expect(() =>
			build({ kind: "flash-lamp", data: Buffer.alloc(0) })
		).toThrow();
	});
	it("scales the flash schedule independently of its blur envelope", () => {
		const lamp = build({ kind: "flash-lamp", values: [1] });
		if (!("indices" in lamp)) throw new Error("Missing lamp schedule.");
		expect(lamp.indices({ seconds: 0 })).toEqual([0, 1, 0]);
		expect(lamp.indices({ seconds: 1 })).toEqual([1, 1, 1]);
		expect(lamp.indices({ seconds: 33 / 32 })).toEqual([0, 0, 0]);
		expect(lamp.clock({ seconds: 1 })).toEqual([0.6]);
		expect(lamp.clock({ seconds: 1.4 })[0]).toBeCloseTo(0.3);
		expect(lamp.clock({ seconds: 2 })).toEqual([0]);
		expect(lamp.passes[0]).toMatchObject({ width: 960, height: 540 });
	});
	it("returns the film layers to frame zero while holding the end position", () => {
		const graph = build({ kind: "film-five" });
		if (!("indices" in graph)) throw new Error("Missing film schedule.");
		expect(graph.indices({ seconds: 1 / 16 })).toEqual([1, 1, 1, 1, 0]);
		expect(graph.indices({ seconds: 31 / 16 })).toEqual([31, 31, 31, 31, 0]);
		expect(graph.indices({ seconds: 2 })).toEqual([0, 0, 0, 0, 0]);
		expect(graph.clock({ seconds: 31 / 16 })).toEqual(
			graph.clock({ seconds: 25 })
		);
		expect(graph.clock({ seconds: 1 })).not.toEqual(
			graph.clock({ seconds: 0 })
		);
		const paused = build({ kind: "film-five", values: [1, 0] });
		expect(paused.clock({ seconds: 1 })).toEqual(paused.clock({ seconds: 0 }));
	});
	it("rotates the film and light leaks together for landscape aspect ratios", () => {
		for (const [width, height] of [
			[9, 16],
			[3, 4],
			[1, 1],
			[4, 3],
			[16, 9],
		]) {
			const { landscape, spots, border } = filmLayout({ width, height });
			expect(landscape).toBe(width > height);
			expect(spots.u_spot1_angle).toEqual(border.u_fg2_angle);
			expect(border.u_fg1_position).toEqual(
				width > height ? [0, height] : [0, 0]
			);
		}
	});
	it("keeps DV timecode, matte and grain deterministic after seeking", () => {
		const { clock, passes } = build({
			kind: "analog-dv",
			values: [0.7, 0.5, 0.4],
		});
		expect(clock({ seconds: 3661.25 }).slice(4)).toEqual([1, 1, 1, 366125]);
		expect(clock({ seconds: 0 }).slice(4)).toEqual([0, 0, 0, 0]);
		expect(passes[1].uniforms.amount).toBe(0);
		expect(passes[2].uniforms.slider_value).toBe(2);
		expect(passes[6].sourceAlpha).toBe(true);
		expect(passes[7].sourceAlpha).toBe(true);
	});
});
