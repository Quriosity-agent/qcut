// @vitest-environment node
import { describe, expect, it } from "vitest";
import { retainedHistoryFrames } from "../qcut-independent-effect/editor-history.js";
import { LAYER_SNAPSHOT_PRESETS } from "../qcut-independent-effect/layer-snapshot-presets.js";
import {
	createSnapshotClock,
	isSnapshot,
	snapshotSource,
	snapshotGraph,
} from "../qcut-independent-effect/layer-snapshot.js";
import {
	snapshotWindow,
	snapshotTrack,
} from "../qcut-independent-effect/layer-snapshot-tracks.js";
import { seekAttributes } from "../qcut-independent-effect/seek-attributes.js";

function fixture() {
	const rows: string[] = [];
	for (const [group, count] of [
		[1, 2],
		[2, 3],
	]) {
		for (let slot = 1; slot <= count; slot++) {
			const labels = [
				"Scale",
				"Exposure",
				group === 1 ? "Position" : "Rotate_Z",
			];
			for (const label of labels) {
				const value =
					label === "Position"
						? "680,908,0"
						: label === "Scale"
							? "80,80,100"
							: "0";
				rows.push(
					`["ADBE_${label}_Flims_${group}_${slot}"]={{{0,0,1,1},{0,90},{{${value}},{${value}}},{6414},{1}}}`
				);
			}
		}
	}
	return Buffer.from(
		"local data={}\ndata.ae_attribute = {" + rows.join(",") + "}"
	);
}

const animation = fixture();
const flat = Buffer.from("void main(){}");
const card = Buffer.from(
	"uniform sampler2D u_GrabFrameTex;uniform float u_Alpha1;void main(){gl_FragColor=" +
		Array(3).fill("texture2D(u_GrabFrameTex,vec2(0.5))").join("+") +
		";}"
);
const portrait = { width: 1080, height: 1920, animation };
const at = ({ tick }: { tick: number }) => ({
	time: tick / 30,
	seconds: tick / 30,
	duration: 6,
});

describe("snapshot stack", () => {
	it("retains a graded frame per editor session", () => {
		const profile = LAYER_SNAPSHOT_PRESETS[0];
		expect(isSnapshot(profile.kind)).toBe(true);
		expect(isSnapshot("vhs-memory")).toBe(false);
		expect(profile.clips.map((c) => c.frames)).toEqual([7, 7, 20]);
		expect(retainedHistoryFrames({ profile })).toBe(1);
	});

	it.each([
		{ tick: 21.999, group: 0 },
		{ tick: 22, group: 1 },
		{ tick: 30.99, group: 1 },
		{ tick: 31, group: 0 },
		{ tick: 49, group: 2 },
		{ tick: 62.19, group: 2 },
		{ tick: 62.2, group: 0 },
	])("changes capture at tick $tick", ({ tick, group }) => {
		expect(snapshotWindow(at({ tick }))).toBe(group);
	});
	it("keeps the initial third border only until the first capture or three-card window", () => {
		const sample = snapshotTrack(portrait);
		expect([...sample(at({ tick: 24 })).slice(40, 43)]).toEqual([1, 0, 1]);
		expect([...sample(at({ tick: 5 })).slice(40, 43)]).toEqual([0, 0, 0]);
		expect([...sample(at({ tick: 26 })).slice(40, 43)]).toEqual([1, 1, 0]);
		expect([...sample(at({ tick: 53 })).slice(40, 43)]).toEqual([1, 1, 0]);
		expect([...sample(at({ tick: 56.4 })).slice(40, 43)]).toEqual([1, 1, 1]);
		expect([...sample(at({ tick: 63 })).slice(40, 43)]).toEqual([0, 0, 0]);
	});
	it("uses square frame coordinates without rotating the outer position", () => {
		const square = snapshotTrack({ ...portrait, height: 1080 })(
			at({ tick: 55 })
		);
		const tall = snapshotTrack(portrait)(at({ tick: 55 }));
		const wide = snapshotTrack({ ...portrait, width: 1920, height: 1080 })(
			at({ tick: 55 })
		);
		expect(square[2]).toBeCloseTo((305.6 - 540) / 1080);
		expect(square[2]).toBe(tall[2]);
		expect(square[20]).toBeCloseTo(0.927);
		expect(tall[20]).toBeCloseTo(0.7583);
		expect(wide[2]).toBe(tall[3]);
		expect(wide[3]).toBe(-tall[2]);
		expect(wide[34]).toBeCloseTo(-0.06);
		expect(tall[35]).toBeCloseTo(-0.06);
	});
	it("samples legacy spatial and relative keys without running script code", () => {
		const track = seekAttributes({
			animation: Buffer.from(`data.ae_attribute = {
   x={{{0,0,1,1},{0,1},{{0,0},{10,0},{0,0},{10,0}},{6415}}},
   gain={{{0,0,1,1},{0,1},{{0},{0}},{6417}}}
  }`),
		});
		expect(track({ name: "x" })({ time: 0.5 })).toBeCloseTo(5, 1);
		expect(track({ name: "gain" })({ time: 0.5 })).toBeCloseTo(0.375, 2);
		expect(() => seekAttributes({})).toThrow();
		expect(() =>
			seekAttributes({
				animation: Buffer.from("data.ae_attribute = {x=load()}"),
			})
		).toThrow();
		expect(() => snapshotSource({ bytes: flat })).toThrow(/snapshot/);
	});
	it("distinguishes a direct entry from a seek with a retained photo", () => {
		const graph = snapshotGraph({
			...portrait,
			stages: [flat, card, flat, flat, flat, flat],
			values: [0, 0, 0, 0, 0],
		});
		const offset = graph.passes[1].clockSlot * 32;
		function read({ tick }: { tick: number }) {
			const timing = graph.timing(at({ tick }));
			return Array.from({ length: 4 }, (_, i) =>
				timing.readFloatLE(offset + i * 4)
			);
		}
		expect(read({ tick: 24 })).toEqual([0, 0, 0, 1]);
		expect(read({ tick: 31 })).toEqual([1, 0, 1, 1]);
		expect(read({ tick: 58 })).toEqual([1, 0, 0, 1]);
		expect(graph.passes[1].history).toEqual({
			u_GrabFrameTex: { cache: 0, age: 1 },
		});
		expect(graph.passes[1].vectorTracks).toEqual([
			{ name: "qCards", width: 4, count: 11 },
		]);
		expect(graph.passes).toHaveLength(9);
		expect(graph.passes[6].inputs).toEqual({ u_InputTex: 6 });
		expect(graph.passes[7].inputs).toEqual({ u_InputTex: 7, baseFrame: 5 });
		expect(graph.passes[7].source).toContain(
			"texture(baseFrame,vUv)*(1.-pixel)"
		);
	});
	it("primes the first decode and tracks wraps independently for all three clips", () => {
		const clips = createSnapshotClock();
		const frame = ({ tick }: { tick: number }) => clips(at({ tick }));
		expect(frame({ tick: 29.625 })).toEqual([0, 0, 0]);
		expect(frame({ tick: 33.575 })).toEqual([4, 0, 0]);
		expect(frame({ tick: 69.125 })).toEqual([0, 5, 11]);
		expect(frame({ tick: 75.05 })).toEqual([0, 0, 17]);
		expect(frame({ tick: 28.5 })).toEqual([0, 0, 0]);
		expect(frame({ tick: 30.475 })).toEqual([2, 0, 0]);
		expect(frame({ tick: 58.125 })).toEqual([0, 0, 0]);
		expect(frame({ tick: 60.1 })).toEqual([0, 0, 2]);
		expect(frame({ tick: 0 })).toEqual([0, 0, 0]);
		expect(frame({ tick: 28.5 })).toEqual([0, 0, 0]);
		expect(frame({ tick: 30.475 })).toEqual([1, 0, 0]);
		expect(frame({ tick: 60.1 })).toEqual([0, 0, 2]);
	});
});
