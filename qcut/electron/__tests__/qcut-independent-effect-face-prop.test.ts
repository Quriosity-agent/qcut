import { LUMI_FACE_PROFILES } from "../qcut-independent-effect/lumi-face-presets.js";
import { describe, expect, it, vi } from "vitest";
import {
	availableFaceProps,
	FACE_PROP_PROFILES,
	openFaceProp,
	type FacePropSample,
} from "../qcut-independent-effect/face-prop.js";
import {
	estimateFaceCamera,
	projectFaceProps,
} from "../qcut-independent-effect/face-prop-transform.js";

const [hammer, tired, puzzled] = FACE_PROP_PROFILES;
const settings = { width: 480, height: 640 };
const sample = (): FacePropSample => {
	const points = Array.from({ length: 106 }, () => ({ x: 240, y: 320 }));
	points[104] = { x: 192, y: 200 };
	points[105] = { x: 288, y: 200 };
	return { points, pitch: -0.1, yaw: 0.1, roll: 0.02 };
};
const request = ({ seconds }: { seconds: number }) => ({
	input: new Uint8Array(4),
	duration: 5,
	seconds,
});

const calibration = vi.hoisted(() => vi.fn(() => false));
vi.mock("../qcut-independent-effect/effect-landmarks.js", async (original) => ({
	...(await original<
		typeof import("../qcut-independent-effect/effect-landmarks.js")
	>()),
	landmarkPaths: () => undefined,
	alignmentPaths: () => undefined,
	hasSceneCamera: calibration,
}));
vi.mock("../qcut-independent-effect/face-fit-camera.js", () => ({
	fitCameraPaths: () => undefined,
}));
const video = vi.hoisted(() => ({
	available: vi.fn(async () => true),
	close: vi.fn(async () => {}),
	commit: vi.fn(),
}));
vi.mock("../qcut-independent-effect/layer-video.js", () => ({
	hasLayerClips: video.available,
	openLayerClips: async () => ({
		textures: [
			{ width: 1600, height: 400, packed: true, yuv420p: true, stream: true },
		],
		close: video.close,
		prepare: async ({ indices }: { indices: number[] }) => ({
			packets: [Buffer.from(indices)],
			commit: video.commit,
		}),
	}),
}));
vi.mock("../qcut-independent-effect/lumi-host.js", () => ({
	lumiBinary: async () => "test",
}));
vi.mock("../qcut-independent-effect/texture-asset.js", () => ({
	readEffectAsset: async () => null,
}));
vi.mock("../qcut-independent-effect/seek-stream.js", () => ({
	hasTextureSequences: ({ profile }: { profile: { requiresMatte: boolean } }) =>
		!profile.requiresMatte,
	openTextureSequences: ({
		profile,
		speed,
	}: {
		profile: (typeof FACE_PROP_PROFILES)[number];
		speed: number;
	}) => ({
		textures: profile.streams.map(({ strips }) => strips[0]),
		prepare: ({ timing }: { timing: Buffer }) => [
			timing,
			Buffer.from([speed * 100]),
		],
	}),
}));
vi.mock("../qcut-independent-effect/lumi-session.js", () => ({
	openFrameWorker: ({
		bypass,
		prepare,
	}: {
		prepare: (frame: ReturnType<typeof request>) => Promise<Buffer[]>;
		bypass?: (frame: ReturnType<typeof request>) => boolean;
	}) => ({
		draw: async (frame: ReturnType<typeof request>) =>
			bypass?.(frame)
				? Buffer.from(frame.input)
				: Buffer.concat(await prepare(frame)),
		close: async () => {},
	}),
}));

function options() {
	return {
		...settings,
		effectId: hammer.effectId,
		values: [],
		signal: new AbortController().signal,
		readFace: async () => sample(),
	};
}
function camera() {
	const pose = estimateFaceCamera({ ...settings, sample: sample() });
	if (!pose) throw new Error("Expected a valid test pose.");
	return pose;
}

describe("tracked face props", () => {
	it("requires both the displacement fields and the sprite textures", async () => {
		const profile = LUMI_FACE_PROFILES.find((p) => p.warp);
		if (!profile) throw new Error("Missing deformed face profile");
		const active = await availableFaceProps();
		expect(active.has(profile.effectId)).toBe(false);
		await expect(
			openFaceProp({ ...options(), effectId: profile.effectId })
		).rejects.toThrow(/deformation assets/);
	});
	it("checks split video availability independently of the image strips", async () => {
		const profile = LUMI_FACE_PROFILES.find((p) => p.clip);
		if (!profile) throw new Error("Expected a video profile");
		video.available.mockResolvedValue(false);
		try {
			const active = await availableFaceProps();
			expect(active.has(profile.effectId)).toBe(false);
			expect(active.has(hammer.effectId)).toBe(true);
		} finally {
			video.available.mockResolvedValue(true);
		}
	});
	it("sends one video index per draw and closes a clip only once", async () => {
		const profile = LUMI_FACE_PROFILES.find((p) => p.name === "雪花光环");
		if (!profile) throw new Error("Expected a video profile");
		const session = await openFaceProp({
			...options(),
			effectId: profile.effectId,
			initialFrame: "timeline",
		});
		try {
			expect((await session.draw(request({ seconds: 0.25 }))).at(-1)).toBe(5);
			// A direct seek crosses the decoder threshold. Stepping at 4 fps yields 36.
			expect((await session.draw(request({ seconds: 1.5 }))).at(-1)).toBe(37);
			expect(video.commit).toHaveBeenCalledTimes(2);
		} finally {
			await Promise.all([session.close(), session.close()]);
		}
		expect(video.close).toHaveBeenCalledTimes(1);
	});
	it("uses the solved pose in both acquisition and tracking, with worker rows mapped to local axes", () => {
		const camera = [0, -1, 0, 1, 0, 0, 0, 0, 1, 0.25, 0.5, -16];
		for (const acquiring of [true, false]) {
			const view = estimateFaceCamera({
				...settings,
				acquiring,
				sample: { ...sample(), camera },
			});
			expect(view).toEqual({
				axes: [
					[0, 1, 0],
					[-1, 0, 0],
					[0, 0, 1],
				],
				origin: [0.25, 0.5, -16],
			});
		}
		for (const invalid of [
			camera.slice(1),
			[...camera.slice(0, 11), 0],
			[NaN, ...camera.slice(1)],
		]) {
			expect(() =>
				estimateFaceCamera({
					...settings,
					sample: { ...sample(), camera: invalid },
				})
			).toThrow("camera");
		}
	});

	it("requires a scene calibration in addition to all sprite strips", async () => {
		const effectIds = new Set(
			FACE_PROP_PROFILES.filter((p) => p.kind === "face-scene").map(
				(p) => p.effectId
			)
		);
		expect(effectIds.size).toBeGreaterThan(0);
		expect(await availableFaceProps({ effectIds })).toEqual(new Set());
		const needsDetail = FACE_PROP_PROFILES.find(
			(p) => p.kind === "face-scene" && p.layout === "stars"
		)!;
		expect(needsDetail).toBeDefined();
		calibration.mockReturnValueOnce(true);
		const available = await availableFaceProps({ effectIds });
		expect(available).toEqual(
			new Set([...effectIds].filter((id) => id !== needsDetail.effectId))
		);
	});

	it("checks every required strip and advertises only installed packages", async () => {
		expect(await availableFaceProps()).toEqual(
			new Set([
				hammer.effectId,
				tired.effectId,
				...FACE_PROP_PROFILES.filter(
					(p) =>
						(p.kind === "seek-face" && !p.requiresMatte) ||
						(p.kind === "face-echo" && p.motion === "orbit")
				).map((p) => p.effectId),
				...LUMI_FACE_PROFILES.filter(
					(p) => !p.warp && !p.head && !p.frames && (!p.requiresMatte || p.clip)
				).map((p) => p.effectId),
			])
		);
		expect(
			FACE_PROP_PROFILES.filter((p) => p.kind === "face-prop").map((p) =>
				p.streams.map((s) => [s.fps, s.hold, s.strips[0].frames])
			)
		).toEqual([
			[[25, false, 52]],
			[
				[16, true, 11],
				[10, false, 25],
				[10, false, 25],
			],
			[
				[30, true, 50],
				[30, true, 49],
			],
		]);
	});

	it("bypasses GPU work on absent unmasked faces without hiding the next capture", async () => {
		let absent = true;
		const readFace = vi.fn(async () => sample());
		const session = await openFaceProp({
			...options(),
			readFace,
			faceAbsent: () => absent,
		});
		const first = request({ seconds: 0 });
		const result = await session.draw(first);
		expect(result).toEqual(Buffer.from(first.input));
		expect(result.buffer).not.toBe(first.input.buffer);
		expect(readFace).not.toHaveBeenCalled();
		absent = false;
		await session.draw(request({ seconds: 0.1 }));
		expect(readFace).toHaveBeenCalledOnce();
		await session.close();
	});
	it("validates all pose inputs, allows off-screen points and hides a degenerate frame", () => {
		const points = [...sample().points];
		points[0] = { x: -10, y: 640 };
		const estimate = () =>
			estimateFaceCamera({ ...settings, sample: { points } });
		expect(estimate()).not.toBeNull();
		points[104] = points[105];
		expect(estimate()).toBeNull();
		points[0] = { x: NaN, y: 0 };
		expect(estimate).toThrow("landmarks");
		points.pop();
		expect(estimate).toThrow("landmarks");
		expect(() =>
			estimateFaceCamera({
				...settings,
				sample: { ...sample(), roll: Infinity },
			})
		).toThrow("landmarks");
	});

	it("uses the current eye axis for fast tilts and rejects an inverted chin", () => {
		const input = sample();
		const base = estimateFaceCamera({ ...settings, sample: input });
		const lateRoll = estimateFaceCamera({
			...settings,
			sample: { ...input, roll: -0.4 },
		});
		expect(base).toEqual(lateRoll);
		const points = [...input.points];
		points[16] = { x: 240, y: 100 };
		expect(estimateFaceCamera({ ...settings, sample: { points } })).toBeNull();
	});

	it("preserves projection under resolution changes and places nearer faces closer", () => {
		const input = sample();
		const points = input.points.map(({ x, y }) => ({ x: x * 2, y: y * 2 }));
		const larger = estimateFaceCamera({
			width: 960,
			height: 1280,
			sample: { ...input, points },
		});
		expect(larger).toEqual(camera());
		points[16] = { x: 480, y: 800 };
		const closer = estimateFaceCamera({
			width: 960,
			height: 1280,
			sample: { ...input, points },
		});
		expect(closer?.origin[2]).toBeGreaterThan(camera().origin[2]);
	});

	it("projects the three asset pivots with the camera perspective and top-down origin", () => {
		const planes = projectFaceProps({
			...settings,
			profile: tired,
			values: [],
			camera: {
				origin: [0, 0, -20],
				axes: [
					[1, 0, 0],
					[0, 1, 0],
					[0, 0, 1],
				],
			},
		});
		const pivots = [
			[-0.08, 1.6, -0.2],
			[-2, 2.4, 0.1],
			[2.6, 0.2, 0.1],
		];
		for (const [i, [x, y, z]] of pivots.entries()) {
			const [a, b, c, d, e, f, g, h, k] = planes[i].rows;
			const u = ((32 / 9) * x) / (20 - z);
			const v = ((32 / 9) * (0.75 * y)) / (20 - z);
			expect(a * u + b * v + c).toBeCloseTo(0, 8);
			expect(d * u + e * v + f).toBeCloseTo(0, 8);
			expect(g * u + h * v + k).toBeCloseTo(1 / (20 - z), 8);
		}
	});

	it("keeps background geometry independent of size and vertical shift, and distinguishes unset opacity", () => {
		const scene = { ...settings, camera: camera(), profile: tired };
		const base = projectFaceProps({ ...scene, values: [] });
		const changed = projectFaceProps({ ...scene, values: [1, 0, 0] });
		expect(changed[0].opacity).toBe(0);
		expect(changed[0].rows).toEqual(base[0].rows);
		expect(changed[1].rows).not.toEqual(base[1].rows);
		expect(changed[2].rows).not.toEqual(base[2].rows);
		const props = (values: number[]) =>
			projectFaceProps({ ...scene, profile: puzzled, values }).map(
				(p) => p.opacity
			);
		expect(props([])).toEqual([1, 0.2]);
		expect(props([0, 1])).toEqual([0, 1]);
	});

	it("uses the last successfully tracked orientation across gaps and resets it on rewind", async () => {
		const readFace = async ({ seconds }: { seconds: number }) =>
			seconds === 1 ? null : sample();
		const session = await openFaceProp({
			...options(),
			initialFrame: "timeline",
			readFace,
			values: [1],
		});
		const packet = async (seconds: number) =>
			Buffer.from(await session.draw(request({ seconds })));
		const start = await packet(0);
		expect(start.readFloatLE(12)).toBe(1);
		expect(start.at(-1)).toBe(200);
		expect((await packet(1)).readFloatLE(12)).toBe(0);
		const recovered = await packet(2);
		expect(recovered).not.toEqual(start);
		expect(recovered).toEqual(await packet(3));
		expect(await packet(0)).toEqual(start);
	});

	it("does not show a sprite until capture starts, then uses the mask red channel", async () => {
		const readFace = async () => ({
			...sample(),
			matte: new Uint8Array([17, 231]),
		});
		const config = {
			...options(),
			effectId: puzzled.effectId,
			matteWidth: 2,
			matteHeight: 1,
		};
		const session = await openFaceProp({ ...config, readFace });
		const cold = Buffer.from(await session.draw(request({ seconds: 0 })));
		expect(cold.readFloatLE(12)).toBe(0);
		const active = Buffer.from(await session.draw(request({ seconds: 0.1 })));
		expect(active.readFloatLE(12)).toBe(1);
		expect([...active.subarray(-9)]).toEqual([1, 17, 0, 0, 0, 231, 0, 0, 0]);
		const invalid = await openFaceProp({ ...config, initialFrame: "timeline" });
		await expect(invalid.draw(request({ seconds: 0 }))).rejects.toThrow(
			"matte"
		);
	});

	it("fails invalid or cancelled sessions before opening assets", async () => {
		await expect(
			openFaceProp({ ...options(), values: [1.01] })
		).rejects.toThrow("adjustment");
		await expect(openFaceProp({ ...options(), width: 0 })).rejects.toThrow(
			"dimensions"
		);
		await expect(
			openFaceProp({ ...options(), effectId: "unknown" })
		).rejects.toThrow("Unsupported");
		await expect(
			openFaceProp({ ...options(), signal: AbortSignal.abort() })
		).rejects.toThrow();
	});
});
