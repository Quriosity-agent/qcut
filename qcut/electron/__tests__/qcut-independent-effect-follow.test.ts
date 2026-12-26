// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
	decodeFocus,
	decodeMesh,
	decodeMeshPose,
} from "../qcut-independent-effect/focus-stream.js";
import { createFollowCrop } from "../qcut-independent-effect/follow-crop.js";
import {
	createFollowMotion,
	followTracks,
} from "../qcut-independent-effect/follow-motion.js";
import { FOLLOW_PROFILES } from "../qcut-independent-effect/follow-presets.js";
import {
	availableVision,
	openVisionSession,
} from "../qcut-independent-effect/vision-session.js";

const stubs = vi.hoisted(() => ({
	installed: vi.fn(() => true),
	material: vi.fn(() => true),
	gpu: vi.fn(() => true),
	render: vi.fn(),
	start: vi.fn(),
}));
vi.mock(
	"../qcut-independent-effect/focus-stream.js",
	async (importOriginal) => ({
		...(await importOriginal<
			typeof import("../qcut-independent-effect/focus-stream.js")
		>()),
		focusPaths: stubs.installed,
		startFocus: stubs.start,
	})
);
vi.mock("../qcut-independent-effect/follow-camera.js", () => ({
	hasFollowCamera: stubs.material,
	openFollowCamera: stubs.render,
}));
vi.mock("../qcut-independent-effect/lumi-host.js", () => ({
	hasLumiHost: stubs.gpu,
}));

function packet({ slots }: { slots: number[][] }) {
	const bytes = Buffer.alloc(100);
	for (const [index, values] of slots.entries()) {
		for (const [offset, value] of values.entries())
			bytes.writeFloatLE(value, index * 20 + offset * 4);
	}
	return bytes;
}

describe("focus detector records", () => {
	it("keeps every surface but reads one primary camera after the entire crowd buffer", () => {
		const size = 2481 * 4;
		const bytes = Buffer.alloc(size + 228 * 4);
		const read = () => decodeMeshPose({ bytes, crowd: true });
		expect(read()).toBeNull();
		bytes.writeFloatLE(2, 0);
		bytes.writeFloatLE(136.25, 497 * 4);
		expect(read).toThrow(/presence/);
		bytes.writeFloatLE(1, size);
		bytes.writeFloatLE(-27, bytes.length - 4);
		const sample = read();
		expect(sample?.points).toHaveLength(496);
		expect(sample?.points[248].x).toBe(136.25);
		expect(sample?.camera?.at(-1)).toBe(-27);
		bytes.writeFloatLE(3, size - 4);
		expect(read).toThrow(/inactive/);
	});

	it("pairs the selected pose with the same dense subject or an empty packet", () => {
		const bytes = Buffer.alloc(1988 + 228 * 4);
		expect(decodeMeshPose({ bytes })).toBeNull();
		expect(() => decodeMeshPose({ bytes: bytes.subarray(4) })).toThrow(/size/);
		bytes.writeFloatLE(1, 1988);
		expect(() => decodeMeshPose({ bytes })).toThrow(/presence/);
		bytes.writeFloatLE(1, 0);
		bytes.writeFloatLE(72.5, 4);
		bytes.writeFloatLE(-62, bytes.length - 4);
		const subject = decodeMeshPose({ bytes });
		expect(subject?.points.length).toBe(248);
		expect(subject?.points[0].x).toBe(72.5);
		expect(subject?.camera?.at(-1)).toBe(-62);
		bytes.writeFloatLE(NaN, bytes.length - 4);
		expect(() => decodeMeshPose({ bytes })).toThrow(/pose/);
	});
	it("decodes all 248 vertices without clipping points off screen", () => {
		const bytes = Buffer.alloc(1988);
		expect(decodeMesh({ bytes })).toBeNull();
		bytes.writeFloatLE(1, 0);
		bytes.writeFloatLE(-16.5, 4);
		bytes.writeFloatLE(734.25, 1984);
		const result = decodeMesh({ bytes });
		expect(result?.points).toHaveLength(248);
		expect(result?.points[0]).toEqual({ x: -16.5, y: 0 });
		expect(result?.points[247]).toEqual({ x: 0, y: 734.25 });
	});
	it("rejects malformed mesh packets and stale coordinates after loss", () => {
		const bytes = Buffer.alloc(1988);
		expect(() => decodeMesh({ bytes: bytes.subarray(4) })).toThrow(/size/);
		bytes.writeFloatLE(2, 0);
		expect(() => decodeMesh({ bytes })).toThrow(/presence/);
		bytes.writeFloatLE(0, 0);
		bytes.writeFloatLE(1, 8);
		expect(() => decodeMesh({ bytes })).toThrow(/presence/);
		bytes.writeFloatLE(1, 0);
		for (const bad of [Number.NaN, Infinity, -65537]) {
			bytes.writeFloatLE(bad, 8);
			expect(() => decodeMesh({ bytes })).toThrow(/point/);
		}
	});
	it("keeps all five subjects in detection order including partial boxes", () => {
		const slots = Array.from({ length: 5 }, (_, i) => [
			i / 4,
			-0.03,
			0.25,
			0.25,
			0.1,
		]);
		const faces = decodeFocus({ bytes: packet({ slots }) });
		expect(faces.map((f) => f.x)).toEqual([0, 0.25, 0.5, 0.75, 1]);
		expect(faces[0].y).toBeCloseTo(-0.03);
		expect(decodeFocus({ bytes: Buffer.alloc(100) })).toEqual([]);
	});
	it("rejects gaps, short rows, invalid sizes and unknown poses", () => {
		expect(() => decodeFocus({ bytes: Buffer.alloc(99) })).toThrow(/size/);
		const row = [0, 0, 1, 1, 0];
		for (const slots of [
			[[], row],
			[[0, 0, 1, 0, 0]],
			[[0, 0, 1, 1, Infinity]],
			[[NaN, 0, 1, 1, 0]],
			[[0, 0, 1, 1, 4]],
		])
			expect(() => decodeFocus({ bytes: packet({ slots }) })).toThrow(/focus/);
	});
});
const face = { x: 0.375, y: 0.375, width: 0.25, height: 0.25, roll: 0.45 };
const settings = {
	speed: 0.01,
	velocity: 0.1,
	inertia: 0.5,
	scale: 0.75,
	finish: false,
};
const tracks = {
	size: { peak: 200, at: () => 100 },
	tilt: { peak: 45, at: () => 0 },
	push: {
		peak: 150,
		at: ({ progress }: { progress: number }) =>
			progress === 1 / 6 ? 150 : 100,
	},
};
describe("follow camera history", () => {
	it("keeps the combined bounds for a crowd and follows the largest tilting subject", () => {
		const faces = [
			{ ...face, x: 0.02, width: 0.1 },
			{ ...face, x: 0.74 },
		];
		const crowd = createFollowCrop({ aspect: 0.75, rotate: false });
		const tilt = createFollowCrop({ aspect: 0.75, rotate: true });
		for (const reset of [false, true]) {
			const all = crowd({ faces, reset, settings });
			const one = tilt({ faces, reset, settings });
			expect(all.ratio).toBe(1);
			expect(one.ratio).toBe(0.99);
			expect(one.angle).toBeCloseTo(reset ? 0.45 : 0);
		}
	});
	it("ignores tiny faces only for the multi-subject crop", () => {
		const faces = [{ ...face, width: 0.02, height: 0.02 }];
		for (const rotate of [false, true]) {
			const step = createFollowCrop({ aspect: 1, rotate });
			expect(step({ faces, settings, reset: false }).visible).toBe(rotate);
		}
	});
	it("permits a wide acquisition before the last second and samples the pulse after wrapping time", () => {
		const draw = createFollowMotion({
			layout: "pulse",
			tracks,
			aspect: 0.75,
			values: [1, 1, 1],
		});
		const frame = { faces: [face], duration: 5 };
		expect(draw({ ...frame, seconds: 0 }).zoom).toBeCloseTo(1.007, 6);
		expect(draw({ ...frame, seconds: 3.25 }).pulse).toBe(2);
		expect(draw({ ...frame, seconds: 5 })).toMatchObject({
			x: 0.5,
			y: 0.5,
			zoom: 1,
		});
	});
	it("retains decimal speed at long loop boundaries and rounds the exit clock once", () => {
		const at = vi.fn(
			({ progress }: { progress: number }) => 100 + 10 * progress
		);
		const run = ({ duration }: { duration: number }) => {
			const draw = createFollowMotion({
				layout: "pulse",
				aspect: 0.5625,
				values: [0.3, 0.5, 0.33],
				tracks: { ...tracks, push: { peak: 110, at } },
			});
			return Array.from({ length: 30 }, (_, i) =>
				draw({ seconds: (3374 + i) / 24, faces: i < 5 ? [face] : [], duration })
			);
		};
		const result = run({ duration: 3404 / 24 });
		const expected = ((141.791667 % (3 / 0.995)) / 3) * 0.995;
		expect(at.mock.calls.at(-1)?.[0].progress).toBeCloseTo(expected, 12);
		expect(result).toEqual(run({ duration: 141.833333 }));
	});
	it("restarts cleanly and keeps the no-face animation finite across loss and reacquisition", () => {
		for (const { layout } of FOLLOW_PROFILES) {
			if (layout === "push") continue;
			const create = () =>
				createFollowMotion({ layout, tracks, aspect: 0.5625, values: [] });
			const step = create();
			const initial = { seconds: 0, duration: 9, faces: [face] };
			const first = step(initial);
			for (let i = 1; i < 216; i++) {
				const value = step({
					...initial,
					seconds: i / 24,
					faces: i < 140 ? [] : [face],
				});
				expect(Object.values(value).every(Number.isFinite)).toBe(true);
			}
			expect(create()(initial)).toEqual(first);
		}
	});
	it("accepts literal animation data and ignores commented decoys", () => {
		const text = `-- local ae_attribute1={}
local ae_attribute1={["ADBE_Scale_0_0"]={{{0,0,1,1},{0,24},{{100},{125}}}}}`;
		const result = followTracks({ text, layout: "tilt" });
		expect(result.size.peak).toBe(125);
		expect(result.size.at({ progress: 0.5 })).toBeCloseTo(112.5, 1);
		expect(() =>
			followTracks({ text: text.replace("125", "50"), layout: "tilt" })
		).toThrow(/scale/);
		expect(() =>
			followTracks({ text: "local ae_attribute1=load()", layout: "tilt" })
		).toThrow();
	});
});
describe("independent camera sessions", () => {
	const profile = FOLLOW_PROFILES[0];
	const options = {
		width: 2,
		height: 2,
		frameRate: 24,
		initialFrame: "timeline" as const,
		profile,
		values: [],
	};
	const frame = { seconds: 0, duration: 5, input: Buffer.alloc(16) };
	it("checks only the selected camera and requires its model, material and GPU", async () => {
		const selection = { effectIds: new Set([profile.effectId]) };
		for (const missing of [stubs.gpu, stubs.installed, stubs.material]) {
			missing.mockReturnValueOnce(false);
			expect(await availableVision(selection)).toEqual(new Set());
		}
		expect(await availableVision(selection)).toEqual(selection.effectIds);
		expect(stubs.material).toHaveBeenCalledTimes(2);
	});
	it("shares one stream per session and closes it once with the renderer", async () => {
		const signal = new AbortController();
		const close = vi.fn(),
			end = vi.fn(),
			read = vi.fn(async () => [face]);
		stubs.start.mockReturnValue({ read, close });
		stubs.render.mockImplementation(({ readFaces }) => ({
			draw: readFaces,
			close: end,
		}));
		const camera = openVisionSession({ ...options, signal: signal.signal });
		await expect(camera.draw(frame)).resolves.toEqual([face]);
		expect(read).toHaveBeenCalledOnce();
		signal.abort();
		await camera.close();
		await expect(camera.draw(frame)).rejects.toThrow(/closed/);
		expect(close).toHaveBeenCalledOnce();
		expect(end).toHaveBeenCalledOnce();
	});
	it("closes the tracker on a missing animation before any GPU output", async () => {
		const close = vi.fn();
		stubs.start.mockReturnValue({ close, read: vi.fn() });
		stubs.render.mockRejectedValueOnce(new Error("invalid track"));
		const camera = openVisionSession({
			...options,
			signal: new AbortController().signal,
		});
		await expect(camera.draw(frame)).rejects.toThrow(/invalid track/);
		await camera.close();
		expect(close).toHaveBeenCalledOnce();
	});
});
