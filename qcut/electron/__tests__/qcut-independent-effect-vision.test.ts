import { PORTRAIT_ZOOM } from "../qcut-independent-effect/portrait-zoom-presets.js";
import { CAMERA_PORTRAITS } from "../qcut-independent-effect/camera-portrait-presets.js";
import { FACE_CAMERA_PROFILES } from "../qcut-independent-effect/face-camera-presets.js";
import { PORTRAIT_RIBBONS } from "../qcut-independent-effect/portrait-ribbon-presets.js";
import { FACE_CARDS } from "../qcut-independent-effect/face-card-presets.js";
import { PORTRAIT_SHAKE } from "../qcut-independent-effect/portrait-shake-presets.js";
import { PORTRAIT_SCANS } from "../qcut-independent-effect/portrait-scan-presets.js";
import { BODY_TITLES } from "../qcut-independent-effect/body-title-presets.js";
import { BODY_GEOMETRY } from "../qcut-independent-effect/body-geometry-presets.js";
import { BODY_NEON } from "../qcut-independent-effect/body-neon-presets.js";
import { BODY_BREAKOUT } from "../qcut-independent-effect/body-breakout-preset.js";
import { LIGHT_SCAN } from "../qcut-independent-effect/portrait-light-scan-preset.js";
import { PORTRAIT_RELIGHT } from "../qcut-independent-effect/portrait-relight-preset.js";
import { COLOR_CYCLE } from "../qcut-independent-effect/portrait-parsing-preset.js";
import { MOTION_ECHO } from "../qcut-independent-effect/motion-echo-preset.js";
import { PORTRAIT_LIGHTNING } from "../qcut-independent-effect/portrait-lightning-preset.js";
import { BODY_PATHS } from "../qcut-independent-effect/body-path-presets.js";
import { BODY_TRAILS } from "../qcut-independent-effect/body-trail-presets.js";
import { BODY_ELECTRICS } from "../qcut-independent-effect/body-electric-presets.js";
import { BODY_WAVES } from "../qcut-independent-effect/body-wave-presets.js";
import { BODY_MOUNTS } from "../qcut-independent-effect/body-mount-presets.js";
import { BODY_SHOULDERS } from "../qcut-independent-effect/body-shoulder-presets.js";
import { BODY_CLONES } from "../qcut-independent-effect/body-clone-presets.js";
import { BODY_BEAMS } from "../qcut-independent-effect/body-beam-presets.js";
import { BODY_PAIRS } from "../qcut-independent-effect/body-pair-presets.js";
import { BODY_EMITTERS } from "../qcut-independent-effect/body-emitter-presets.js";
import { BODY_SCENES } from "../qcut-independent-effect/body-scene-presets.js";
import { BODY_TECH } from "../qcut-independent-effect/body-tech-presets.js";
import { TRIGGER_PROFILES } from "../qcut-independent-effect/body-trigger-presets.js";
import { BODY_ANCHORS } from "../qcut-independent-effect/body-anchor-presets.js";
import { AVATAR_PROFILES } from "../qcut-independent-effect/avatar-presets.js";
import { LUMI_FACE_PROFILES } from "../qcut-independent-effect/lumi-face-presets.js";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { independentEffectLibrary } from "../qcut-independent-effect/profiles.js";
import { FACE_PROP_PROFILES } from "../qcut-independent-effect/face-prop-presets.js";
import { PORTRAIT_PROFILES } from "../qcut-independent-effect/portrait-presets.js";
import {
	availableVision,
	portraitLayout,
	openVisionSession,
} from "../qcut-independent-effect/vision-session.js";
import { decodeLandmarks } from "../qcut-independent-effect/effect-landmarks.js";
import { retainedHistoryFrames } from "../qcut-independent-effect/editor-history.js";
const stubs = vi.hoisted(() => ({
	host: vi.fn(() => true),
	posePaths: vi.fn(() => true),
	startPose: vi.fn(),
	portrait: vi.fn<({ backend }?: { backend?: string }) => boolean>(() => true),
	skin: vi.fn<
		typeof import("../qcut-independent-filter/skin-provider.js").filterSkinProvider
	>(),
	paths: vi.fn(() => true),
	detail: vi.fn(() => true),
	focus: vi.fn(),
	material: vi.fn(() => true),
	mask: vi.fn(),
	landmarks: vi.fn(),
	renderer: vi.fn(),
	face: vi.fn(),
}));
vi.mock("../qcut-independent-effect/effect-pose.js", () => ({
	posePaths: stubs.posePaths,
	startPose: stubs.startPose,
}));
vi.mock("../qcut-independent-effect/lumi-host.js", () => ({
	hasLumiHost: stubs.host,
}));
vi.mock("../qcut-independent-filter/scene-mask-source.js", () => ({
	portraitModelAvailable: stubs.portrait,
}));
vi.mock("../qcut-independent-filter/skin-provider.js", async (original) => ({
	...(await original<
		typeof import("../qcut-independent-filter/skin-provider.js")
	>()),
	filterSkinProvider: stubs.skin,
}));
vi.mock("../qcut-independent-filter/independent-skin-mask.js", () => ({
	startSkinWorker: stubs.mask,
	portraitWorkerFiles: () => {
		throw new Error("no installed test models");
	},
}));
vi.mock("../qcut-independent-effect/portrait-material.js", () => ({
	portraitMaterial: stubs.material,
	openPortrait: stubs.renderer,
}));
vi.mock("../qcut-independent-effect/face-prop.js", () => ({
	availableFaceProps: () =>
		new Set(
			[...FACE_PROP_PROFILES, ...LUMI_FACE_PROFILES].map((p) => p.effectId)
		),
	openFaceProp: stubs.face,
}));
vi.mock("../qcut-independent-effect/effect-landmarks.js", async (original) => ({
	...(await original<
		typeof import("../qcut-independent-effect/effect-landmarks.js")
	>()),
	landmarkPaths: stubs.paths,
	startLandmarks: stubs.landmarks,
}));

vi.mock("../qcut-independent-effect/avatar-stream.js", () => ({
	avatarPaths: stubs.paths,
	startAvatar: stubs.landmarks,
}));
vi.mock("../qcut-independent-effect/avatar-material.js", () => ({
	avatarAssets: stubs.material,
}));
vi.mock("../qcut-independent-effect/avatar-scene.js", () => ({
	openAvatar: stubs.face,
}));
vi.mock("../qcut-independent-effect/focus-stream.js", () => ({
	focusPaths: stubs.detail,
	startFocus: stubs.focus,
	startSingleLandmarks: stubs.landmarks,
	startMesh: stubs.landmarks,
}));
vi.mock("../qcut-independent-effect/follow-camera.js", () => ({
	hasFollowCamera: () => false,
}));
const cameraIds = new Set<string>(
	CAMERA_PORTRAITS.map(({ effectId }) => effectId)
);
const profiles = [
	...AVATAR_PROFILES,
	...FACE_PROP_PROFILES,
	...LUMI_FACE_PROFILES,
	...PORTRAIT_PROFILES,
];
const frame = { input: Buffer.alloc(16), seconds: 0, duration: 3 };
const options = {
	width: 2,
	height: 2,
	frameRate: 24,
	values: [],
	initialFrame: "timeline" as const,
};
describe("independent visual effects", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		stubs.paths.mockReturnValue(true);
		stubs.detail.mockReturnValue(true);
		stubs.skin.mockReturnValue("qcut-onnx-skin-v1");
		stubs.posePaths.mockReturnValue(true);
		stubs.portrait.mockReturnValue(true);
		stubs.host.mockReturnValue(true);
		stubs.material.mockReturnValue(true);
	});
	it("hides zoom and light sweeps that need the detail model", async () => {
		stubs.detail.mockReturnValue(false);
		const ready = await availableVision();
		for (const profile of PORTRAIT_PROFILES.filter(
			(p) => p.kind === "face-lens"
		)) {
			expect(ready.has(profile.effectId)).toBe(
				profile.layout !== "quick-zoom" && profile.layout !== "leak"
			);
		}
	});
	it.each([
		"sweep",
		"bokeh",
		"empty",
	] as const)("selects faces and releases detail tracking for %s", async (mode) => {
		const sweep = mode === "sweep";
		const profile = PORTRAIT_PROFILES.find((p) =>
			sweep
				? p.kind === "face-lens" && p.layout === "leak"
				: p.kind === "portrait-depth" && p.layout === "bokeh"
		);
		if (!profile) throw new Error("Missing focus effect.");
		stubs.detail.mockReturnValue(false);
		expect((await availableVision()).has(profile.effectId)).toBe(false);
		stubs.detail.mockReturnValue(true);
		const box = { x: 0.1, y: 0.3, width: 0.3, height: 0.4, roll: 0 };
		const largest = { ...box, width: 0.5 };
		const read = vi
			.fn()
			.mockResolvedValueOnce(mode === "empty" ? [] : [box, largest])
			.mockResolvedValueOnce([]);
		const close = vi.fn();
		stubs.focus.mockReturnValueOnce({ read, close });
		const observed: unknown[] = [];
		stubs.renderer.mockImplementationOnce(
			({ readFocus }: { readFocus: () => unknown }) => ({
				draw: () => {
					observed.push(readFocus());
					return frame.input;
				},
				close: vi.fn(),
			})
		);
		const session = openVisionSession({
			...options,
			profile,
			signal: new AbortController().signal,
		});
		await session.draw(frame);
		await session.draw({ ...frame, seconds: 1 / 24 });
		await session.close();
		const chosen = { sweep: box, bokeh: largest, empty: undefined };
		expect(observed).toEqual([chosen[mode], undefined]);
		expect(read).toHaveBeenCalledTimes(sweep ? 2 : 1);
		expect(stubs.focus).toHaveBeenCalledWith(
			expect.objectContaining({ detail: true })
		);
		expect(stubs.landmarks).not.toHaveBeenCalled();
		expect(close).toHaveBeenCalledOnce();
	});
	it.each([
		{ layout: "stretch", forwardOnly: true, reads: 1 },
		{ layout: "stretch", forwardOnly: false, reads: 2 },
		{ layout: "chromatic", forwardOnly: true, reads: 2 },
		{ layout: "chromatic", forwardOnly: false, reads: 2 },
		{ layout: "spin", forwardOnly: true, reads: 2 },
		{ layout: "spin", forwardOnly: false, reads: 2 },
	] as const)("keeps the $layout resolve and reads the face $reads times, forwardOnly=$forwardOnly", async ({
		layout,
		forwardOnly,
		reads,
	}) => {
		const profile = PORTRAIT_PROFILES.find(
			(p) => p.kind === "face-lens" && p.layout === layout
		);
		if (!profile) throw new Error("Missing tracked camera.");
		const read = vi.fn().mockResolvedValue(null);
		stubs.landmarks.mockReturnValue({ read, close: vi.fn() });
		const draw = vi.fn().mockResolvedValue(Buffer.alloc(frame.input.length, 3));
		stubs.renderer.mockReturnValueOnce({ draw, close: vi.fn() });
		const session = openVisionSession({
			...options,
			forwardOnly,
			profile,
			signal: new AbortController().signal,
		});
		await session.draw({ ...frame, seconds: 1 });
		const tail = await session.draw({ ...frame, seconds: 4, duration: 5 });
		await session.close();
		expect(stubs.landmarks).toHaveBeenCalledWith(
			expect.objectContaining({
				lumi: false,
				baseAlignment: layout === "spin",
				continuousDetection: true,
				multiFace: true,
				landmarksOnly: true,
			})
		);
		expect(stubs.mask).not.toHaveBeenCalled();
		expect(read).toHaveBeenCalledTimes(reads);
		expect(tail[0]).toBe(3);
		expect(draw).toHaveBeenCalledTimes(2);
	});
	it.each([
		{
			forwardOnly: true,
			speed: undefined,
			start: 0,
			edge: 34 / 24,
			tail: 35 / 24,
			reads: 2,
		},
		{
			forwardOnly: true,
			speed: 1,
			start: 0,
			edge: 0.7166664,
			tail: 0.7166666,
			reads: 2,
		},
		{ forwardOnly: true, speed: 0, start: 0, edge: 1, tail: 2, reads: 3 },
		{ forwardOnly: true, speed: 1, start: 1, edge: 1.5, tail: 2, reads: 1 },
		{ forwardOnly: false, speed: 1, start: 1, edge: 2, tail: 0, reads: 3 },
	])("keeps the portrait zoom matte live with $reads captures at speed $speed and start $start", async ({
		forwardOnly,
		speed,
		start,
		edge,
		tail,
		reads,
	}) => {
		const face = { read: vi.fn().mockResolvedValue(null), close: vi.fn() };
		const body = { read: vi.fn().mockResolvedValue(null), close: vi.fn() };
		stubs.landmarks.mockReturnValueOnce(face);
		stubs.startPose.mockReturnValueOnce(body);
		const { mask } = portraitLayout({ width: 2, height: 2, short: 128 });
		const render = vi.fn().mockResolvedValue({
			...mask,
			orientation: "top-left",
			bytes: new Uint8Array(mask.width * mask.height),
		});
		const dispose = vi.fn();
		stubs.mask.mockReturnValueOnce({ render, dispose });
		const draw = vi.fn().mockResolvedValue(frame.input);
		stubs.renderer.mockReturnValueOnce({ draw, close: vi.fn() });
		const session = openVisionSession({
			...options,
			profile: PORTRAIT_ZOOM,
			values: [0.8, speed],
			forwardOnly,
			signal: new AbortController().signal,
		});
		try {
			await session.draw({ ...frame, seconds: start });
			expect(face.read).toHaveBeenCalledOnce();
			expect(body.read).toHaveBeenCalledOnce();
			await session.draw({ ...frame, seconds: edge });
			expect(face.read).toHaveBeenCalledTimes(Math.min(2, reads));
			expect(body.read).toHaveBeenCalledTimes(Math.min(2, reads));
			await session.draw({ ...frame, seconds: tail });
			expect(face.read).toHaveBeenCalledTimes(reads);
			expect(body.read).toHaveBeenCalledTimes(reads);
			expect(render).toHaveBeenCalledTimes(3);
			expect(draw).toHaveBeenCalledTimes(3);
		} finally {
			await session.close();
		}
		expect(face.close).toHaveBeenCalledOnce();
		expect(body.close).toHaveBeenCalledOnce();
		expect(dispose).toHaveBeenCalledOnce();
	});
	it.each([
		{ forwardOnly: true, width: 320, expected: 1 },
		{ forwardOnly: true, width: 312, expected: 2 },
		{ forwardOnly: false, width: 320, expected: 2 },
	])("preserves the final crop with $expected capture reads at width $width", async ({
		forwardOnly,
		width,
		expected,
	}) => {
		const profile = PORTRAIT_PROFILES.find(
			(p) => p.kind === "face-lens" && p.layout === "quick-zoom"
		);
		if (!profile) throw new Error("Missing tracked zoom.");
		const height = 180;
		const read = vi.fn().mockResolvedValue(null);
		const close = vi.fn();
		stubs.landmarks.mockReturnValue({ read, close });
		const dispose = vi.fn();
		const { mask } = portraitLayout({ width, height, short: 360 });
		const render = vi.fn().mockResolvedValue({
			...mask,
			orientation: "top-left",
			bytes: new Uint8Array(mask.width * mask.height),
		});
		stubs.mask.mockReturnValue({ render, dispose });
		const draw = vi.fn().mockResolvedValue(Buffer.alloc(width * height * 4, 2));
		stubs.renderer.mockReturnValueOnce({ draw, close: vi.fn() });
		const session = openVisionSession({
			...options,
			width,
			height,
			forwardOnly,
			profile,
			signal: new AbortController().signal,
		});
		const input = Buffer.alloc(width * height * 4);
		await session.draw({ ...frame, input, seconds: 0.25 });
		const tail = await session.draw({ ...frame, input, seconds: 2.5 });
		expect(tail[0]).toBe(2);
		expect(draw).toHaveBeenCalledTimes(2);
		expect(read).toHaveBeenCalledTimes(expected);
		expect(render).toHaveBeenCalledTimes(expected);
		await session.close();
		expect(close).toHaveBeenCalledOnce();
		expect(dispose).toHaveBeenCalledOnce();
	});
	it.each([
		{ layout: "pan-camera", forwardOnly: true, reads: 1, draws: 2 },
		{ layout: "pan-camera", forwardOnly: false, reads: 2, draws: 2 },
		{ layout: "zoom-exposure", forwardOnly: true, reads: 1, draws: 1 },
		{ layout: "zoom-exposure", forwardOnly: false, reads: 2, draws: 2 },
		{ layout: "elastic-flash", forwardOnly: true, reads: 2, draws: 2 },
	] as const)("retains only required tracking for $layout, forwardOnly=$forwardOnly", async ({
		layout,
		forwardOnly,
		reads,
		draws,
	}) => {
		const profile = FACE_CAMERA_PROFILES.find((p) => p.layout === layout);
		if (!profile) throw new Error("Camera profile missing.");
		const read = vi.fn().mockResolvedValue(null);
		const close = vi.fn();
		stubs.landmarks.mockReturnValue({ read, close });
		const rendered = Buffer.alloc(frame.input.length, 127);
		const draw = vi.fn().mockResolvedValue(rendered);
		stubs.face.mockReturnValueOnce({ draw, close: vi.fn() });
		const session = openVisionSession({
			...options,
			profile,
			forwardOnly,
			signal: new AbortController().signal,
		});
		expect(await session.draw(frame)).toBe(rendered);
		expect(await session.draw({ ...frame, seconds: 2.75 })).toBe(
			draws === 1 ? frame.input : rendered
		);
		expect(read).toHaveBeenCalledTimes(reads);
		expect(draw).toHaveBeenCalledTimes(draws);
		await session.close();
		expect(close).toHaveBeenCalledOnce();
		await expect(session.draw(frame)).rejects.toThrow("closed");
	});
	it.each([
		...BODY_NEON,
		...BODY_PATHS,
		...PORTRAIT_SHAKE,
		PORTRAIT_ZOOM,
	])("uses the compact pose plane for $name independently of the matte worker", async (profile) => {
		const close = vi.fn();
		stubs.startPose.mockReturnValue({ read: vi.fn(), close });
		stubs.landmarks.mockReturnValue({ read: vi.fn(), close: vi.fn() });
		const session = openVisionSession({
			...options,
			signal: new AbortController().signal,
			profile,
		});
		expect(stubs.startPose).toHaveBeenCalledWith(
			expect.objectContaining({
				compact: true,
				paired: profile.kind === "portrait-shake",
				sharedInput: false,
			})
		);
		expect(stubs.landmarks).toHaveBeenCalledTimes(
			profile.kind === "portrait-shake" || profile.kind === "portrait-zoom"
				? 1
				: 0
		);
		expect(stubs.mask).not.toHaveBeenCalled();
		await session.close();
		expect(close).toHaveBeenCalledOnce();
	});
	it.each(
		BODY_SHOULDERS
	)("tracks through shoulder loss and seeks $name by absolute time", async (profile) => {
		const read = vi
			.fn()
			.mockResolvedValueOnce(null)
			.mockResolvedValueOnce({ points: [{}, { score: 0.749 }] })
			.mockResolvedValueOnce({ points: [{}, { score: 0.75 }] });
		const draw = vi.fn().mockResolvedValue(frame.input);
		stubs.startPose.mockReturnValue({ read, close: vi.fn() });
		stubs.renderer.mockReturnValue({ draw, close: vi.fn() });
		const session = openVisionSession({
			...options,
			signal: new AbortController().signal,
			profile,
		});
		expect(stubs.startPose).toHaveBeenCalledWith(
			expect.objectContaining({
				compact: profile.layout === "knives",
				sharedInput: false,
			})
		);
		expect(await session.draw(frame)).toBe(frame.input);
		expect(await session.draw({ ...frame, seconds: 0.25 })).toBe(frame.input);
		expect(draw).not.toHaveBeenCalled();
		await session.draw({ ...frame, seconds: 1.125 });
		expect(draw).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ seconds: 1.125 })
		);
		expect(read).toHaveBeenCalledTimes(3);
		expect(stubs.mask).not.toHaveBeenCalled();
		await session.close();
	});
	it("continues tracking on an empty card frame and resumes at the incoming timestamp", async () => {
		const read = vi
			.fn()
			.mockResolvedValueOnce(null)
			.mockResolvedValueOnce({ points: [] });
		const close = vi.fn(),
			draw = vi.fn().mockResolvedValue(frame.input);
		stubs.landmarks.mockReturnValue({ read, close });
		stubs.renderer.mockReturnValue({ draw, close: vi.fn() });
		const session = openVisionSession({
			...options,
			signal: new AbortController().signal,
			profile: FACE_CARDS[0],
		});
		expect(await session.draw(frame)).toBe(frame.input);
		expect(draw).not.toHaveBeenCalled();
		await session.draw({ ...frame, seconds: 1.375 });
		expect(read).toHaveBeenCalledTimes(2);
		expect(draw).toHaveBeenCalledWith(
			expect.objectContaining({ seconds: 1.375 })
		);
		expect(stubs.landmarks).toHaveBeenCalledWith(
			expect.objectContaining({
				multiFace: true,
				lumi: true,
				landmarksOnly: true,
			})
		);
		expect(stubs.mask).not.toHaveBeenCalled();
		await session.close();
		expect(close).toHaveBeenCalledTimes(1);
	});
	it("streams one image to body, face camera and foreground with independent histories", async () => {
		const profile = BODY_ANCHORS.find((p) => p.layout === "heart");
		if (!profile) throw new Error("Missing heart rig");
		const controller = new AbortController();
		const draw = vi.fn(),
			close = vi.fn(),
			end = vi.fn(),
			dispose = vi.fn(),
			stop = vi.fn();
		const body = { points: [{ x: 0.25 }] },
			bytes = Buffer.of(127);
		const joints = vi
			.fn()
			.mockResolvedValueOnce(body)
			.mockResolvedValueOnce(null);
		const face = vi
			.fn()
			.mockResolvedValueOnce({ points: [] })
			.mockResolvedValueOnce(null);
		const render = vi
			.fn()
			.mockResolvedValue({ width: 128, height: 128, bytes });
		stubs.startPose.mockReturnValue({ read: joints, close: stop });
		stubs.landmarks.mockReturnValue({ read: face, close: end });
		stubs.mask.mockReturnValue({ render, dispose });
		stubs.renderer.mockImplementation(
			({
				readPose,
				readFace,
			}: {
				readPose: () => unknown;
				readFace: () => unknown;
			}) => ({ close, draw: () => draw(readPose(), readFace()) })
		);
		const session = openVisionSession({
			...options,
			signal: controller.signal,
			profile,
		});
		await session.draw(frame);
		await session.draw({ ...frame, seconds: 1 / 24 });
		expect(draw.mock.calls).toEqual([
			[body, { points: [], matte: bytes }],
			[null, null],
		]);
		expect(stubs.landmarks).toHaveBeenCalledWith(
			expect.objectContaining({
				lumi: true,
				landmarksOnly: false,
				initialFrame: "timeline",
			})
		);
		expect(render.mock.calls[0][0].rgba).toBe(joints.mock.calls[0][0].input);
		expect(face).toHaveBeenCalledTimes(2);
		controller.abort();
		await session.close();
		for (const release of [end, stop, dispose, close])
			expect(release).toHaveBeenCalledOnce();
	});
	it("aborts the camera when the second tracker cannot start", () => {
		const profile = BODY_ANCHORS.find((p) => p.layout === "heart");
		if (!profile) throw new Error("Missing heart rig");
		const abort = vi.fn();
		stubs.landmarks.mockImplementationOnce(
			({ signal }: { signal: AbortSignal }) => {
				signal.addEventListener("abort", abort);
				return {};
			}
		);
		stubs.startPose.mockImplementationOnce(() => {
			throw new Error("Pose unavailable");
		});
		expect(() =>
			openVisionSession({
				...options,
				signal: new AbortController().signal,
				profile,
			})
		).toThrow("Pose unavailable");
		expect(abort).toHaveBeenCalledOnce();
	});
	it("passes the avatar driver observations to the renderer and clears them on loss", async () => {
		const tracked = {
			expressions: new Float32Array(52),
			acquired: true,
			camera: Array(12).fill(0),
		};
		const read = vi
			.fn()
			.mockResolvedValueOnce(tracked)
			.mockResolvedValueOnce(null);
		const close = vi.fn();
		stubs.landmarks.mockReturnValue({ read, close });
		const states: unknown[] = [];
		stubs.face.mockImplementationOnce(
			({ readAvatar }: { readAvatar: () => unknown }) => ({
				draw: () => {
					states.push(readAvatar());
					return frame.input;
				},
				close: vi.fn(),
			})
		);
		const profile = AVATAR_PROFILES[0];
		const session = openVisionSession({
			...options,
			profile,
			signal: new AbortController().signal,
		});
		await session.draw(frame);
		await session.draw({ ...frame, seconds: 1 });
		await session.close();
		expect(states).toEqual([tracked, null]);
		expect(stubs.landmarks).toHaveBeenCalledWith(
			expect.objectContaining({ compact: profile.compact })
		);
		expect(close).toHaveBeenCalledOnce();
		expect(stubs.mask).not.toHaveBeenCalled();
	});
	it("gates camera portraits on skin inference independently of portrait mattes", async () => {
		stubs.skin.mockReturnValue(undefined);
		expect(await availableVision()).toEqual(
			new Set(
				profiles
					.filter(({ effectId }) => !cameraIds.has(effectId))
					.map(({ effectId }) => effectId)
			)
		);
		stubs.skin.mockReturnValue("qcut-coreml-skin-v1");
		stubs.portrait.mockReturnValue(false);
		expect(await availableVision()).toEqual(
			new Set(
				profiles
					.filter((p) => !p.requiresMatte || cameraIds.has(p.effectId))
					.map(({ effectId }) => effectId)
			)
		);
	});
	it("keeps the v16 silhouette independent of photo and video matte availability", async () => {
		stubs.portrait.mockImplementation(
			({ backend } = {}) => backend !== "portrait-v16"
		);
		const eligible = await availableVision();
		expect(eligible).toEqual(
			new Set(
				profiles
					.filter(({ effectId }) => effectId !== BODY_BREAKOUT.effectId)
					.map(({ effectId }) => effectId)
			)
		);
		expect(stubs.portrait).toHaveBeenCalledWith({ backend: "portrait-v16" });
	});
	it("checks relight and v16 independently even though both ship in one pack", async () => {
		stubs.portrait.mockImplementation(
			({ backend } = {}) => backend !== "portrait-relight"
		);
		const eligible = await availableVision();
		expect(eligible).toEqual(
			new Set(
				profiles
					.filter(
						({ kind }) =>
							kind !== "portrait-glitter-fall" && kind !== "portrait-ixus"
					)
					.map(({ effectId }) => effectId)
			)
		);
		expect(stubs.portrait).toHaveBeenCalledWith({
			backend: "portrait-relight",
		});
		expect(eligible.has(BODY_BREAKOUT.effectId)).toBe(true);
	});
	it("exposes the intersection of verified assets, inference and GPU support", async () => {
		const vision = await availableVision();
		expect(vision.size).toBe(profiles.length);
		const { effects } = independentEffectLibrary({ vision });
		for (const profile of profiles) {
			expect(retainedHistoryFrames({ profile })).toBe(1);
			expect(
				effects.find((e) => e.effectId === profile.effectId)?.supported
			).toBe(true);
		}
		stubs.portrait.mockReturnValue(false);
		stubs.skin.mockReturnValue(undefined);
		expect(await availableVision()).toEqual(
			new Set(profiles.filter((p) => !p.requiresMatte).map((p) => p.effectId))
		);
		stubs.paths.mockReturnValue(false);
		stubs.detail.mockReturnValue(false);
		expect(await availableVision()).toEqual(
			new Set(
				[
					...PORTRAIT_LIGHTNING,
					MOTION_ECHO,
					COLOR_CYCLE,
					LIGHT_SCAN,
					...PORTRAIT_RELIGHT,
					...TRIGGER_PROFILES,
					...BODY_ANCHORS,
					...BODY_SCENES,
					...BODY_PAIRS,
					...BODY_SHOULDERS,
					...BODY_NEON,
					...BODY_PATHS,
					...BODY_TRAILS,
					...BODY_TITLES,
				]
					.filter((p) => !p.requiresMatte)
					.map((p) => p.effectId)
			)
		);
		stubs.portrait.mockReturnValue(true);
		stubs.skin.mockReturnValue("qcut-onnx-skin-v1");
		const noFace = await availableVision();
		for (const profile of PORTRAIT_PROFILES)
			expect(noFace.has(profile.effectId), profile.name).toBe(
				profile.kind !== "face-projection" &&
					profile.kind !== "face-lens" &&
					profile.kind !== "portrait-beam-shake" &&
					profile.kind !== "portrait-dispersion" &&
					profile.kind !== "portrait-billboard" &&
					profile.kind !== "portrait-hair" &&
					profile.kind !== "portrait-bokeh" &&
					(profile.kind !== "portrait-depth" || profile.requiresMatte) &&
					profile.kind !== "portrait-shake" &&
					profile.kind !== "portrait-zoom" &&
					profile.kind !== "portrait-door" &&
					(profile.kind !== "portrait-eraser" || profile.layout !== "paper") &&
					profile.kind !== "face-card" &&
					profile.kind !== "portrait-echo-trail" &&
					(profile.kind !== "portrait-lumi" || profile.layout !== "hearts") &&
					profile.kind !== "portrait-angel" &&
					profile.kind !== "body-geometry" &&
					profile.kind !== "body-beam" &&
					(profile.kind !== "body-anchor" || profile.layout !== "heart") &&
					!(
						(profile.kind === "body-wave" || profile.kind === "body-mount") &&
						profile.needsFace
					)
			);
		stubs.posePaths.mockReturnValue(false);
		const noBody = await availableVision();
		const poseProfiles = [
			BODY_BREAKOUT,
			...BODY_TITLES,
			...BODY_BEAMS,
			...BODY_CLONES,
			...BODY_SHOULDERS,
			...BODY_ANCHORS,
			...BODY_TECH,
			...BODY_MOUNTS,
			...BODY_WAVES,
			...BODY_ELECTRICS,
			...BODY_NEON,
			...BODY_PATHS,
			...BODY_TRAILS,
			...BODY_GEOMETRY,
			...PORTRAIT_SHAKE,
			PORTRAIT_ZOOM,
			...PORTRAIT_SCANS,
			...BODY_PAIRS,
			...BODY_EMITTERS.filter((p) => p.needsPose),
			...BODY_SCENES.filter((p) => p.needsPose),
			...TRIGGER_PROFILES.filter((p) => p.needsPose),
		];
		const poseIds = new Set<string>(poseProfiles.map((p) => p.effectId));
		expect(noBody).toEqual(
			new Set([...noFace].filter((id) => !poseIds.has(id)))
		);
		stubs.material.mockReturnValue(false);
		expect((await availableVision()).size).toBe(0);
		stubs.host.mockReturnValue(false);
		stubs.paths.mockReturnValue(true);
		expect((await availableVision()).size).toBe(0);
	});
	it("rejects truncated, stale and nonfinite packets while retaining top-left coordinates", () => {
		const bytes = Buffer.alloc(864);
		expect(decodeLandmarks({ bytes })).toBeNull();
		expect(() => decodeLandmarks({ bytes: bytes.subarray(1) })).toThrow();
		bytes.writeFloatLE(212, 8);
		expect(() => decodeLandmarks({ bytes })).toThrow();
		bytes.writeFloatLE(1, 0);
		bytes.writeFloatLE(123, 4);
		bytes.writeFloatLE(-0.25, 860);
		const result = decodeLandmarks({ bytes });
		expect(result?.points).toHaveLength(106);
		expect(result?.points[0]).toEqual({ x: 123, y: 212 });
		expect(result?.roll).toEqual(-0.25);
		bytes.writeFloatLE(Number.NaN, 16);
		expect(() => decodeLandmarks({ bytes })).toThrow();
	});
	it("decodes optional camera rows while treating an empty fit as landmarks only", () => {
		const bytes = Buffer.alloc(228 * 4);
		expect(decodeLandmarks({ bytes })).toBeNull();
		bytes.writeFloatLE(1, 0);
		expect(decodeLandmarks({ bytes })?.camera).toBeUndefined();
		const transform = [1, 0, 0, 0, 1, 0, 0, 0, 1, 2, -3, -16];
		for (const [index, value] of transform.entries())
			bytes.writeFloatLE(value, (216 + index) * 4);
		expect(decodeLandmarks({ bytes })?.camera).toEqual(transform);
		expect(() => decodeLandmarks({ bytes: bytes.subarray(0, -4) })).toThrow();
		bytes.writeFloatLE(Number.POSITIVE_INFINITY, 227 * 4);
		expect(() => decodeLandmarks({ bytes })).toThrow();
		bytes.writeFloatLE(0, 0);
		expect(() => decodeLandmarks({ bytes })).toThrow();
	});
	it.each([
		{ profile: FACE_PROP_PROFILES[2], backend: "portrait", short: 192 },
		...FACE_PROP_PROFILES.filter((p) => p.name === "阳光").map((profile) => ({
			profile,
			backend: "portrait",
			short: 128,
		})),
		...FACE_PROP_PROFILES.filter(
			(p) =>
				(p.kind === "seek-face" || p.kind === "face-caption") &&
				p.requiresMatte &&
				p.name !== "阳光"
		).map((profile) => ({ profile, backend: "portrait-effect", short: 360 })),
	])("shares the $short px matte for $profile.name and closes both workers on abort", async ({
		profile,
		backend,
		short,
	}) => {
		const controller = new AbortController();
		const close = vi.fn(),
			end = vi.fn(),
			dispose = vi.fn();
		const bytes = Buffer.of(127);
		const read = vi
			.fn()
			.mockResolvedValueOnce({ points: [] })
			.mockResolvedValueOnce(null);
		stubs.landmarks.mockReturnValue({ read, close: end });
		stubs.mask.mockReturnValue({
			render: async () => ({ width: 128, height: 128, bytes }),
			dispose,
		});
		const samples: unknown[] = [];
		stubs.face.mockImplementation(
			({ readFace }: { readFace: () => Promise<unknown> }) => ({
				close,
				async draw() {
					samples.push(await readFace());
					return frame.input;
				},
			})
		);
		const session = openVisionSession({
			...options,
			signal: controller.signal,
			profile,
		});
		await session.draw(frame);
		await session.draw({ ...frame, seconds: 1 / 24 });
		expect(samples).toEqual([{ points: [], matte: bytes }, null]);
		expect(stubs.face).toHaveBeenCalledTimes(1);
		expect(stubs.mask).toHaveBeenCalledWith({
			effectProtocol: true,
			backend,
			short,
		});
		controller.abort();
		await session.close();
		for (const fn of [dispose, close, end]) expect(fn).toHaveBeenCalledTimes(1);
		await expect(session.draw(frame)).rejects.toThrow(/closed/);
	});
	it("stops an aborted startup without opening a GPU worker", async () => {
		const controller = new AbortController();
		const dispose = vi.fn();
		stubs.mask.mockReturnValue({
			render: async () => {
				controller.abort();
				return {};
			},
			dispose,
		});
		const session = openVisionSession({
			...options,
			signal: controller.signal,
			profile: PORTRAIT_RIBBONS[1],
		});
		await expect(session.draw(frame)).rejects.toThrow();
		expect(stubs.mask).toHaveBeenCalledWith({
			effectProtocol: true,
			backend: "portrait",
			short: 128,
		});
		expect(stubs.renderer).not.toHaveBeenCalled();
		expect(dispose).toHaveBeenCalledOnce();
	});
	it.each(
		FACE_PROP_PROFILES.filter(
			(p) =>
				p.kind === "seek-face" ||
				p.kind === "face-caption" ||
				p.kind === "face-echo" ||
				(p.kind === "face-warp" && p.overlay?.layout !== "bruise")
		)
	)("uses authored first-frame capture for $name", async (profile) => {
		const close = vi.fn();
		stubs.landmarks.mockReturnValue({ close });
		const session = openVisionSession({
			...options,
			profile,
			initialFrame: "native",
			signal: new AbortController().signal,
		});
		const periodic = profile.name === "阳光";
		const compact =
			(profile.kind === "face-warp" && !profile.overlay) ||
			["拽酷红眼", "迷茫", "潮流入侵"].includes(profile.name);
		expect(stubs.landmarks).toHaveBeenCalledWith(
			expect.objectContaining({
				lumi: !compact && !periodic,
				landmarksOnly:
					profile.kind === "face-caption" ||
					profile.kind === "face-echo" ||
					(profile.kind === "face-warp" && !profile.overlay),
				continuousDetection: compact,
				initialFrame: periodic ? "native" : "timeline",
			})
		);
		await session.close();
		expect(close).toHaveBeenCalledOnce();
	});
	it("preserves the background plate before acquisition and requests the full portrait detector", async () => {
		const profile = LUMI_FACE_PROFILES.find((p) => p.material?.backdrop);
		if (!profile) throw new Error("Expected a background material");
		const bytes = Buffer.of(128);
		stubs.mask.mockReturnValue({
			render: async () => ({ width: 128, height: 128, bytes }),
			dispose: vi.fn(),
		});
		stubs.landmarks.mockReturnValue({ read: async () => null, close: vi.fn() });
		stubs.face.mockImplementation(
			({
				readFace,
				faceAbsent,
			}: {
				readFace: () => Promise<unknown>;
				faceAbsent: () => boolean;
			}) => ({
				close: vi.fn(),
				async draw() {
					expect(faceAbsent()).toBe(false);
					expect(await readFace()).toEqual({ points: [], matte: bytes });
					return frame.input;
				},
			})
		);
		const session = openVisionSession({
			...options,
			profile,
			signal: new AbortController().signal,
		});
		await session.draw(frame);
		expect(stubs.mask).toHaveBeenCalledWith({
			effectProtocol: true,
			backend: "portrait-effect",
			short: 360,
		});
		await session.close();
	});
	it("shares both tagged poses between the warp and the camera solve", async () => {
		const profile = LUMI_FACE_PROFILES.find((p) => p.warp);
		if (!profile) throw new Error("Missing tracked face warp");
		const close = vi.fn();
		stubs.landmarks.mockReturnValue({ close });
		const session = openVisionSession({
			...options,
			profile,
			initialFrame: "native",
			signal: new AbortController().signal,
		});
		expect(stubs.landmarks).toHaveBeenCalledWith(
			expect.objectContaining({
				initialFrame: "timeline",
				trackIds: true,
				multiFace: true,
				lumi: true,
				landmarksOnly: false,
			})
		);
		await session.close();
		expect(close).toHaveBeenCalledOnce();
	});
	it("seeds Lumi face capture on the first native frame", async () => {
		const close = vi.fn();
		stubs.landmarks.mockReturnValue({ close });
		const session = openVisionSession({
			...options,
			profile: LUMI_FACE_PROFILES[0],
			initialFrame: "native",
			signal: new AbortController().signal,
		});
		expect(stubs.landmarks).toHaveBeenCalledWith(
			expect.objectContaining({ initialFrame: "timeline" })
		);
		await session.close();
		expect(close).toHaveBeenCalledOnce();
	});
	it.each(
		PORTRAIT_PROFILES.filter((profile) => profile.requiresMatte)
	)("uses the correct mask sampling for $name", async (profile) => {
		const controller = new AbortController();
		const dispose = vi.fn();
		stubs.mask.mockReturnValue({
			render: async () => {
				controller.abort();
				return {};
			},
			dispose,
		});
		const session = openVisionSession({
			...options,
			signal: controller.signal,
			profile,
		});
		await expect(session.draw(frame)).rejects.toThrow();
		const compact =
			profile.kind === "portrait-depth" ||
			profile.kind === "portrait-zoom" ||
			profile.kind === "portrait-flash-camera" ||
			profile.kind === "portrait-ribbon" ||
			profile.kind === "portrait-pencil" ||
			profile.kind === "portrait-entrance" ||
			(profile.kind === "portrait-lumi" && profile.layout === "coins") ||
			(profile.kind === "portrait-camera" && profile.layout === "slide") ||
			(profile.kind === "portrait-clone" && profile.short === 128) ||
			((profile.kind === "portrait-pulse" ||
				profile.kind === "portrait-split" ||
				profile.kind === "portrait-pass" ||
				profile.kind === "portrait-stroke") &&
				profile.short === 128) ||
			(profile.kind === "portrait-surface" && profile.layout !== "halo") ||
			(profile.kind === "portrait-layer" &&
				["gold", "toon", "lateral"].includes(profile.layout)) ||
			(profile.kind === "portrait-sequence" && profile.layout !== "confetti") ||
			[
				"portrait-beam-shake",
				"audio-particles",
				"portrait-flash-zoom",
				"portrait-door",
				"portrait-rainbow",
				"portrait-shards",
				"portrait-electric-outline",
				"instant-blur",
				"aura",
				"portrait-light",
				"portrait-dash",
				"portrait-oil",
				"portrait-voltage",
				"portrait-digital",
				"portrait-thermal",
				"portrait-video",
				"portrait-phantom",
				"portrait-freeze",
				"portrait-plume",
				"body-clone",
			].includes(profile.kind);
		const region = [
			"portrait-thunder",
			"audio-curtain",
			"portrait-petals",
			"portrait-shadow",
			"portrait-liquid",
			"portrait-liquid-glitch",
			"portrait-flow",
			"portrait-vortex",
		].includes(profile.kind);
		const expected = () => {
			if (cameraIds.has(profile.effectId))
				return { backend: "cpu", short: 360, swing: false };
			if (profile.kind === "body-breakout")
				return { backend: "portrait-v16", short: 128 };
			if (
				profile.kind === "portrait-ixus" ||
				profile.kind === "portrait-glitter-fall"
			)
				return { backend: "portrait-relight", short: 128 };
			if (region) return { backend: "portrait-region", short: 128 };
			if (
				profile.kind === "portrait-doodle" ||
				profile.kind === "portrait-dust"
			)
				return { backend: "portrait-effect-region", short: 360 };
			if (profile.kind === "portrait-rays")
				return { backend: "portrait-video", short: 360 };
			if (profile.kind === "face-projection")
				return { backend: "portrait-binary", short: 128 };
			return compact
				? { backend: "portrait", short: 128 }
				: { backend: "portrait-effect", short: 360 };
		};
		const request = expected();
		expect(stubs.mask).toHaveBeenCalledWith(
			request.backend.startsWith("portrait")
				? { ...request, effectProtocol: true }
				: request
		);
		expect(dispose).toHaveBeenCalledOnce();
	});
	it.each([
		[1080, 1920, 360, 128, 224, 360, 640],
		[1080, 1920, 128, 128, 224, 128, 227],
		[1920, 1080, 360, 224, 128, 1920, 1080],
		[480, 640, 192, 128, 176, 480, 640],
		[282, 120, 360, 304, 128, 282, 120],
		[282, 120, 192, 256, 128, 282, 120],
		[120, 480, 128, 128, 512, 120, 480],
		[120, 780, 360, 128, 832, 120, 780],
		[3600, 120, 360, 3840, 128, 3600, 120],
		[4096, 16, 128, 4096, 128, 4096, 16],
	] as const)("matches the mask layout for %ix%i at %i", (width, height, short, mw, mh, w, h) => {
		const layout = portraitLayout({ width, height, short });
		expect(layout.mask).toEqual({ width: mw, height: mh });
		expect(layout.input).toEqual({ width: w, height: h });
	});
	it("overlaps renderer setup with detection and drains a late renderer on failure", async () => {
		const dispose = vi.fn();
		let finish = () => {};
		const close = vi.fn();
		const draw = vi.fn();
		stubs.mask.mockReturnValue({
			render: async () => ({ width: 1, height: 1 }),
			dispose,
		});
		stubs.renderer.mockImplementation(
			() =>
				new Promise((resolve) => {
					finish = () => resolve({ close, draw });
				})
		);
		const session = openVisionSession({
			...options,
			profile: PORTRAIT_RIBBONS[0],
			signal: new AbortController().signal,
		});
		const pending = session.draw(frame);
		expect(stubs.renderer).toHaveBeenCalledOnce();
		finish();
		await expect(pending).rejects.toThrow(/dimensions/);
		expect(close).toHaveBeenCalledOnce();
		expect(dispose).toHaveBeenCalledOnce();
		expect(draw).not.toHaveBeenCalled();
	});
	it("rejects oversized frames before launching any workers", () => {
		expect(() =>
			openVisionSession({
				...options,
				width: 1920,
				height: 1081,
				signal: new AbortController().signal,
				profile: FACE_PROP_PROFILES[0],
			})
		).toThrow(/1080/);
		expect(stubs.landmarks).not.toHaveBeenCalled();
	});
});
