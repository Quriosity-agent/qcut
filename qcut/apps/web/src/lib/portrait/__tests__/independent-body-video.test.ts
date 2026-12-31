import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
	BeautyLabIndependentSequenceFrameRequest,
	BeautyLabIndependentSequenceFrameResult,
} from "@/types/electron";
import type { MediaItem } from "@/stores/media/media-store-types";
import type { MediaElement, MediaPortraitAdjustments } from "@/types/timeline";
import { normalizeMediaElement } from "@/stores/timeline/timeline-store-normalization";
import {
	createIndependentBodyVideoDecoder,
	hasIndependentBodyVideoContentSource,
	independentBodyVideoApplies,
	independentBodyVideoCapability,
	independentBodyVideoClipIdentity,
	independentBodyVideoFrameCount,
	independentBodyVideoFrameIndex,
	independentBodyVideoSourceTime,
	renderIndependentBodyVideoFrame,
	resetIndependentBodyVideoCapability,
} from "../independent-body-video";

const bodyEdit: MediaPortraitAdjustments = {
	enabled: true,
	engine: "independent",
	values: { body_adjust_SlimBody: 40, face_adjust_Whiten: 0 },
};

function element(overrides: Partial<MediaElement> = {}): MediaElement {
	return {
		id: "clip-1",
		type: "media",
		name: "clip",
		mediaId: "media-1",
		startTime: 2.5,
		duration: 10,
		trimStart: 1,
		trimEnd: 2,
		portraitAdjustments: bodyEdit,
		...overrides,
	} as MediaElement;
}

function mediaItem(overrides: Partial<MediaItem> = {}): MediaItem {
	return {
		id: "media-1",
		name: "clip.mp4",
		type: "video",
		file: new File([new Uint8Array(16)], "clip.mp4", {
			type: "video/mp4",
			lastModified: 1_700_000_000_000,
		}),
		...overrides,
	} as MediaItem;
}

const clip = { element: element(), mediaItem: mediaItem(), fps: 24 };

describe("independent body video applicability", () => {
	it("needs an independent body edit on a video clip at a usable frame rate", () => {
		expect(
			independentBodyVideoApplies({
				adjustments: bodyEdit,
				mediaType: "video",
				fps: 24,
			})
		).toBe(true);
		for (const change of [
			{ adjustments: { ...bodyEdit, engine: undefined } },
			{ adjustments: { ...bodyEdit, enabled: false } },
			{ adjustments: { ...bodyEdit, values: { face_adjust_Whiten: 40 } } },
			{ adjustments: { ...bodyEdit, values: { body_adjust_SlimBody: 0 } } },
			{ mediaType: "image" },
			{ fps: 9 },
			{ fps: 241 },
			{ fps: Number.NaN },
		])
			expect(
				independentBodyVideoApplies({
					adjustments: bodyEdit,
					mediaType: "video",
					fps: 24,
					...(change as object),
				})
			).toBe(false);
	});

	it("accepts loaded media bytes regardless of a mutable display URL", () => {
		const item = mediaItem({ url: "app://local-media/clip.mp4" });
		expect(hasIndependentBodyVideoContentSource({ mediaItem: item })).toBe(
			true
		);
		const changedPreview = { ...item, url: "blob:replacement-preview" };
		expect(
			hasIndependentBodyVideoContentSource({
				mediaItem: changedPreview,
			})
		).toBe(true);
	});

	it.each([
		{ url: "blob:preview-only", file: undefined },
		{
			url: "app://local-media/clip.mp4",
			localPath: "/media/clip.mp4",
			file: new File([], "clip.mp4"),
		},
		{ url: "https://example.com/clip.mp4", file: undefined },
	])("rejects URL-only history admission for $url", (source) => {
		expect(
			hasIndependentBodyVideoContentSource({ mediaItem: mediaItem(source) })
		).toBe(false);
	});

	it("checks loaded-source eligibility without reading its media bytes", () => {
		const file = new File([new Uint8Array(16)], "clip.mp4");
		const slices = vi.spyOn(file, "slice");
		const reads = vi.spyOn(file, "arrayBuffer");
		expect(
			hasIndependentBodyVideoContentSource({
				mediaItem: mediaItem({ file }),
			})
		).toBe(true);
		expect(slices).not.toHaveBeenCalled();
		expect(reads).not.toHaveBeenCalled();
	});
});

describe("independent body video clip frames", () => {
	it("separates body profile histories and keeps a saved CoreML clip identity after reopening", async () => {
		const warm = { ...bodyEdit, enabled: true as const };
		const selected = {
			...warm,
			bodyVideoProfile: "swing-coreml-v1" as const,
		};
		const selectedClip = {
			...clip,
			element: element({ portraitAdjustments: selected }),
		};
		const identity = await independentBodyVideoClipIdentity({
			clip: selectedClip,
			adjustments: selected,
		});
		expect(identity).not.toBe(
			await independentBodyVideoClipIdentity({ clip, adjustments: warm })
		);
		const reopened = normalizeMediaElement({
			element: JSON.parse(JSON.stringify(selectedClip.element)),
		}) as MediaElement;
		expect(reopened.portraitAdjustments?.bodyVideoProfile).toBe(
			"swing-coreml-v1"
		);
		if (!reopened.portraitAdjustments)
			throw new Error("Missing saved portrait edit");
		expect(
			await independentBodyVideoClipIdentity({
				clip: {
					...selectedClip,
					element: reopened,
					mediaItem: mediaItem({
						file: new File([new Uint8Array(16)], "stored-media", {
							lastModified: 1_800_000_000_000,
						}),
					}),
				},
				adjustments: { ...reopened.portraitAdjustments, enabled: true },
			})
		).toBe(identity);
		expect(
			await independentBodyVideoClipIdentity({
				clip,
				adjustments: { ...warm, bodyVideoProfile: undefined },
			})
		).toBe(await independentBodyVideoClipIdentity({ clip, adjustments: warm }));
	});

	it("counts the clip's timeline frames and clamps timeline times into them", () => {
		// 7 s of source at 1x: 168 frames at 24 fps.
		expect(independentBodyVideoFrameCount({ clip })).toBe(168);
		expect(
			independentBodyVideoFrameCount({
				clip: { ...clip, element: element({ playbackRate: 2 }) },
			})
		).toBe(84);
		expect(independentBodyVideoFrameIndex({ clip, timelineTime: 2.5 })).toBe(0);
		expect(
			independentBodyVideoFrameIndex({ clip, timelineTime: 2.5 + 10 / 24 })
		).toBe(10);
		expect(independentBodyVideoFrameIndex({ clip, timelineTime: 1 })).toBe(0);
		expect(independentBodyVideoFrameIndex({ clip, timelineTime: 60 })).toBe(
			167
		);
	});
	it("samples each clip frame's source time like the export does", () => {
		expect(independentBodyVideoSourceTime({ clip, frame: 0 })).toBeCloseTo(
			1 + 0.5 / 24,
			12
		);
		expect(independentBodyVideoSourceTime({ clip, frame: 24 })).toBeCloseTo(
			2 + 0.5 / 24,
			12
		);
		expect(
			independentBodyVideoSourceTime({
				clip: { ...clip, element: element({ playbackRate: 2 }) },
				frame: 24,
			})
		).toBeCloseTo(1 + 2 + 1 / 24, 12);
	});
	it("names the clip by its element, media, timing and edit, not by its timeline position", async () => {
		const identity = await independentBodyVideoClipIdentity({ clip });
		expect(identity).toMatch(/^[a-f0-9]{64}$/);
		const trackedLegs = {
			slim: 80,
			lengthen: 65,
			frames: [
				{
					time: 0.01,
					left: {
						hip: { x: 0.45, y: 0.3, radius: 0.11 },
						knee: { x: 0.48, y: 0.56, radius: 0.09 },
						ankle: { x: 0.51, y: 0.85, radius: 0.05 },
						confidence: 1,
					},
				},
			],
		};
		expect(
			await independentBodyVideoClipIdentity({
				clip: {
					...clip,
					element: element({
						portraitAdjustments: { ...bodyEdit, trackedLegs },
					}),
				},
			})
		).toBe(identity);
		expect(
			await independentBodyVideoClipIdentity({
				clip: { ...clip, element: element({ startTime: 7 }) },
			})
		).toBe(identity);
		for (const changed of [
			{ ...clip, element: element({ id: "clip-2" }) },
			{ ...clip, element: element({ trimStart: 1.5 }) },
			{ ...clip, element: element({ playbackRate: 2 }) },
			{ ...clip, element: element({ reverse: true }) },
			{
				...clip,
				element: element({
					portraitAdjustments: {
						...bodyEdit,
						values: { body_adjust_SlimBody: 41 },
					},
				}),
			},
			{ ...clip, fps: 30 },
			{ ...clip, mediaItem: mediaItem({ id: "media-2" }) },
			{
				...clip,
				mediaItem: mediaItem({
					file: new File([new Uint8Array(17)], "clip.mp4", {
						lastModified: 1_700_000_000_000,
					}),
				}),
			},
		])
			expect(
				await independentBodyVideoClipIdentity({ clip: changed })
			).not.toBe(identity);
	});
	it("keeps its identity when the project is reopened and storage rebuilds the media File", async () => {
		const identity = await independentBodyVideoClipIdentity({ clip });
		// After a restart the storage layer hands back the OPFS file: named by
		// the media id, stamped with the write time, holding the same bytes.
		const reopened = mediaItem({
			file: new File([new Uint8Array(16)], "media-1", {
				lastModified: 1_800_000_000_000,
			}),
		});
		expect(
			await independentBodyVideoClipIdentity({
				clip: { ...clip, mediaItem: reopened },
			})
		).toBe(identity);
		// Renaming the media in the panel changes neither the bytes nor the identity.
		expect(
			await independentBodyVideoClipIdentity({
				clip: { ...clip, mediaItem: mediaItem({ name: "renamed.mp4" }) },
			})
		).toBe(identity);
	});
	it("changes its identity when the media is relinked to other bytes of the same length", async () => {
		const identity = await independentBodyVideoClipIdentity({ clip });
		// Relink keeps the media id and, here, the byte length: only the content differs.
		const relinked = mediaItem({
			file: new File([new Uint8Array(16).fill(255)], "clip.mp4", {
				type: "video/mp4",
				lastModified: 1_700_000_000_000,
			}),
		});
		expect(
			await independentBodyVideoClipIdentity({
				clip: { ...clip, mediaItem: relinked },
			})
		).not.toBe(identity);
		const large = (fill: number) =>
			mediaItem({
				file: new File([new Uint8Array(3 * 1024 * 1024).fill(fill)], "big.mp4"),
			});
		const tailChanged = new Uint8Array(3 * 1024 * 1024);
		tailChanged[tailChanged.length - 1] = 1;
		expect(
			await independentBodyVideoClipIdentity({
				clip: { ...clip, mediaItem: large(0) },
			})
		).not.toBe(
			await independentBodyVideoClipIdentity({
				clip: {
					...clip,
					mediaItem: mediaItem({ file: new File([tailChanged], "big.mp4") }),
				},
			})
		);
	});
	it("invalidates history when a relink changes only the middle of the media", async () => {
		const bytes = new Uint8Array(3 * 1024 * 1024);
		const changed = bytes.slice();
		changed[1_500_000] = 1;
		const original = mediaItem({ file: new File([bytes], "clip.mp4") });
		const relinked = mediaItem({ file: new File([changed], "clip.mp4") });
		expect(
			await independentBodyVideoClipIdentity({
				clip: { ...clip, mediaItem: relinked },
			})
		).not.toBe(
			await independentBodyVideoClipIdentity({
				clip: { ...clip, mediaItem: original },
			})
		);
	});
	it("hashes bounded chunks once for concurrent and repeated frames", async () => {
		const chunkSize = 4 * 1024 * 1024;
		const file = new File([new Uint8Array(2 * chunkSize + 1)], "large.mp4");
		const slices = vi.spyOn(file, "slice");
		const wholeFileReads = vi.spyOn(file, "arrayBuffer");
		const input = { clip: { ...clip, mediaItem: mediaItem({ file }) } };
		const [first, concurrent] = await Promise.all([
			independentBodyVideoClipIdentity(input),
			independentBodyVideoClipIdentity(input),
		]);
		expect(concurrent).toBe(first);
		expect(await independentBodyVideoClipIdentity(input)).toBe(first);
		expect(slices.mock.calls).toEqual([
			[0, chunkSize],
			[chunkSize, 2 * chunkSize],
			[2 * chunkSize, file.size],
		]);
		expect(wholeFileReads).not.toHaveBeenCalled();
	});
	it("retries a failed content read without retaining its rejected promise", async () => {
		const file = new File([new Uint8Array(16)], "retry.mp4");
		const failure = new Error("Media temporarily unavailable");
		const slices = vi.spyOn(file, "slice").mockImplementationOnce(() => {
			throw failure;
		});
		const input = { clip: { ...clip, mediaItem: mediaItem({ file }) } };
		const attempts = await Promise.allSettled([
			independentBodyVideoClipIdentity(input),
			independentBodyVideoClipIdentity(input),
		]);
		expect(attempts).toEqual([
			{ status: "rejected", reason: failure },
			{ status: "rejected", reason: failure },
		]);
		expect(slices).toHaveBeenCalledTimes(1);
		const identity = await independentBodyVideoClipIdentity(input);
		expect(identity).toMatch(/^[a-f0-9]{64}$/);
		expect(await independentBodyVideoClipIdentity(input)).toBe(identity);
		expect(slices).toHaveBeenCalledTimes(2);
	});
	it("keeps its identity when the timeline loader canonicalizes the stored element", async () => {
		// The panel writes the edit in its own key order with zero-valued
		// entries; reopening the project runs the element through the loader's
		// normalizer, which rewrites the edit canonically and fills defaults.
		const written = element({
			portraitAdjustments: {
				enabled: true,
				values: {
					face_adjust_Whiten: 0,
					body_adjust_StretchLeg: 30,
					body_adjust_SlimBody: 40,
				},
				engine: "independent",
			},
		});
		const loaded = normalizeMediaElement({ element: written }) as MediaElement;
		expect(loaded).not.toEqual(written);
		expect(
			await independentBodyVideoClipIdentity({
				clip: { ...clip, element: loaded },
			})
		).toBe(
			await independentBodyVideoClipIdentity({
				clip: { ...clip, element: written },
			})
		);
	});
});

describe("independent body video frame driver", () => {
	const width = 2,
		height = 1;
	let render: ReturnType<typeof vi.fn>;
	let inspect: ReturnType<typeof vi.fn>;
	let cancelIndependent: ReturnType<typeof vi.fn>;
	const decoded: number[] = [];
	const decoder: ReturnType<typeof createIndependentBodyVideoDecoder> = {
		frame: vi.fn(async ({ frame }: { frame: number }) => {
			decoded.push(frame);
			return {
				rgba: new Uint8Array([frame, 0, 0, 255, 0, frame, 0, 255]),
				sourceTimestampSeconds: frame / clip.fps,
			};
		}),
		dispose: vi.fn(async () => {}),
	};
	const createDecoder = vi.fn(() => decoder);
	function rendered(
		request: BeautyLabIndependentSequenceFrameRequest
	): BeautyLabIndependentSequenceFrameResult {
		return {
			status: "rendered",
			requestId: request.requestId,
			width,
			height,
			rgba: new Uint8Array([9, 9, 9, 255, request.sequence.frame, 1, 1, 255]),
			cached: false,
		};
	}
	beforeEach(() => {
		decoded.length = 0;
		vi.mocked(decoder.dispose).mockClear();
		createDecoder.mockClear();
		render = vi.fn(async (request: BeautyLabIndependentSequenceFrameRequest) =>
			rendered(request)
		);
		inspect = vi.fn(async () => ({ available: true, bodyVideo: true }));
		cancelIndependent = vi.fn(async () => ({ cancelled: true }));
		Object.defineProperty(window, "electronAPI", {
			configurable: true,
			value: {
				beautyLab: {
					renderIndependentSequenceFrame: render,
					inspectIndependent: inspect,
					cancelIndependent,
				},
			},
		});
		resetIndependentBodyVideoCapability();
	});
	afterEach(() => {
		Reflect.deleteProperty(window, "electronAPI");
		resetIndependentBodyVideoCapability();
	});
	const adjustments = {
		enabled: true as const,
		values: { body_adjust_SlimBody: 40 },
	};

	it("submits the decoded clip frame with its session identity", async () => {
		const output = await renderIndependentBodyVideoFrame({
			frame: { clip, frame: 5 },
			width,
			height,
			adjustments,
			createDecoder,
		});
		expect(Array.from(output)).toEqual([9, 9, 9, 255, 5, 1, 1, 255]);
		expect(decoded).toEqual([5]);
		const [request] = render.mock.calls[0] as [
			BeautyLabIndependentSequenceFrameRequest,
		];
		expect(request.sequence).toEqual({
			clip: await independentBodyVideoClipIdentity({ clip, adjustments }),
			frame: 5,
			fps: 24,
			replay: false,
		});
		expect(Array.from(request.rgba)).toEqual([5, 0, 0, 255, 0, 5, 0, 255]);
		expect(request.requestId).toMatch(/^body-video-/);
		expect(decoder.dispose).toHaveBeenCalledTimes(1);
	});

	it("preserves the selected profile on the target and every history replay request", async () => {
		const selected = {
			...adjustments,
			bodyVideoProfile: "swing-coreml-v1" as const,
		};
		render.mockImplementationOnce(
			async (request: BeautyLabIndependentSequenceFrameRequest) => ({
				status: "replay",
				requestId: request.requestId,
				from: 0,
			})
		);
		await renderIndependentBodyVideoFrame({
			frame: { clip, frame: 2 },
			width,
			height,
			adjustments: selected,
			createDecoder,
		});
		const requests = render.mock.calls.map(
			([request]) => request as BeautyLabIndependentSequenceFrameRequest
		);
		expect(requests.map((request) => request.sequence.frame)).toEqual([
			2, 0, 1, 2,
		]);
		expect(
			requests.every(
				(request) => request.adjustments.bodyVideoProfile === "swing-coreml-v1"
			)
		).toBe(true);
		expect(new Set(requests.map((request) => request.sequence.clip)).size).toBe(
			1
		);
		expect(requests[0].sequence.clip).not.toBe(
			await independentBodyVideoClipIdentity({ clip, adjustments })
		);
	});

	it("rebuilds the history the engine asks for, in order, before the frame itself", async () => {
		render.mockImplementationOnce(
			async (request: BeautyLabIndependentSequenceFrameRequest) => ({
				status: "replay",
				requestId: request.requestId,
				from: 3,
			})
		);
		const output = await renderIndependentBodyVideoFrame({
			frame: { clip, frame: 6 },
			width,
			height,
			adjustments,
			createDecoder,
		});
		expect(Array.from(output)).toEqual([9, 9, 9, 255, 6, 1, 1, 255]);
		expect(decoded).toEqual([6, 3, 4, 5, 6]);
		expect(
			render.mock.calls.map(([request]) => [
				(request as BeautyLabIndependentSequenceFrameRequest).sequence.frame,
				(request as BeautyLabIndependentSequenceFrameRequest).sequence.replay,
			])
		).toEqual([
			[6, false],
			[3, true],
			[4, true],
			[5, true],
			[6, false],
		]);
	});

	it("rebuilds all prior controls when a resolved edit changes without changing the stored element", async () => {
		const sessions = new Map<string, { next: number; total: number }>();
		render.mockImplementation(
			async (request: BeautyLabIndependentSequenceFrameRequest) => {
				const { clip: identity, frame } = request.sequence;
				const state = sessions.get(identity) ?? { next: 0, total: 0 };
				if (state.next !== frame)
					return {
						status: "replay",
						requestId: request.requestId,
						from: state.next,
					};
				state.next += 1;
				state.total += request.adjustments.values.face_adjust_BrightEye ?? 0;
				sessions.set(identity, state);
				const result = rendered(request);
				if (result.status === "rendered") result.rgba[0] = state.total;
				return result;
			}
		);
		const input = { width, height, createDecoder };
		await renderIndependentBodyVideoFrame({
			...input,
			frame: { clip, frame: 2 },
			adjustments: {
				...adjustments,
				values: { ...adjustments.values, face_adjust_BrightEye: 10 },
			},
		});
		const output = await renderIndependentBodyVideoFrame({
			...input,
			frame: { clip, frame: 3 },
			adjustments: {
				...adjustments,
				values: { ...adjustments.values, face_adjust_BrightEye: 20 },
			},
		});
		expect(output[0]).toBe(80);
		expect(sessions.size).toBe(2);
		expect(decoded).toEqual([2, 0, 1, 2, 3, 0, 1, 2, 3]);
	});

	it.each([
		undefined,
		"swing-coreml-v1",
	] as const)("snapshots an edit before decoding so a parameter update cannot change its replay (%s)", async (profile) => {
		const changing = {
			...adjustments,
			bodyVideoProfile: profile,
			values: { ...adjustments.values },
			manualBody: { stretch: { intensity: 20, upper: 0.45, bottom: 0.2 } },
		};
		render.mockImplementationOnce(
			async (request: BeautyLabIndependentSequenceFrameRequest) => {
				changing.bodyVideoProfile = profile ? undefined : "swing-coreml-v1";
				changing.values.body_adjust_SlimBody = 80;
				changing.manualBody.stretch.upper = 0.6;
				return { status: "replay", requestId: request.requestId, from: 0 };
			}
		);
		await renderIndependentBodyVideoFrame({
			frame: { clip, frame: 2 },
			width,
			height,
			adjustments: changing,
			createDecoder,
		});
		expect(decoded).toEqual([2, 0, 1, 2]);
		for (const [request] of render.mock.calls as [
			BeautyLabIndependentSequenceFrameRequest,
		][]) {
			expect(request.adjustments.bodyVideoProfile).toBe(profile);
			expect(request.adjustments.values.body_adjust_SlimBody).toBe(40);
			expect(request.adjustments.manualBody?.stretch?.upper).toBe(0.45);
		}
	});

	it("keeps a restored edit's session after an intervening zero-value bypass", async () => {
		const input = {
			frame: { clip, frame: 2 },
			width,
			height,
			adjustments,
			createDecoder,
		};
		await renderIndependentBodyVideoFrame(input);
		const disabled = { ...bodyEdit, values: { body_adjust_SlimBody: 0 } };
		expect(
			independentBodyVideoApplies({
				adjustments: disabled,
				mediaType: "video",
				fps: clip.fps,
			})
		).toBe(false);
		const reopened = normalizeMediaElement({
			element: clip.element,
		}) as MediaElement;
		await renderIndependentBodyVideoFrame({
			...input,
			frame: { clip: { ...clip, element: reopened }, frame: 2 },
			adjustments: {
				enabled: true,
				values: { face_adjust_Whiten: 0, body_adjust_SlimBody: 40 },
			},
		});
		const submitted = render.mock.calls.map(
			([request]) => request as BeautyLabIndependentSequenceFrameRequest
		);
		expect(submitted).toHaveLength(2);
		expect(submitted[1].sequence.clip).toBe(submitted[0].sequence.clip);
	});

	it("does not open a decoder or submit after cancellation before or during identity hashing", async () => {
		const aborted = new AbortController();
		aborted.abort();
		await expect(
			renderIndependentBodyVideoFrame({
				frame: { clip, frame: 2 },
				width,
				height,
				adjustments,
				createDecoder,
				signal: aborted.signal,
			})
		).rejects.toThrow();
		const duringHash = new AbortController();
		const file = new File([new Uint8Array(16)], "cancel-hash.mp4");
		const slice = file.slice.bind(file);
		vi.spyOn(file, "slice").mockImplementation((...args) => {
			duringHash.abort();
			return slice(...args);
		});
		await expect(
			renderIndependentBodyVideoFrame({
				frame: { clip: { ...clip, mediaItem: mediaItem({ file }) }, frame: 2 },
				width,
				height,
				adjustments,
				createDecoder,
				signal: duringHash.signal,
			})
		).rejects.toThrow();
		expect(createDecoder).not.toHaveBeenCalled();
		expect(render).not.toHaveBeenCalled();
		expect(cancelIndependent).not.toHaveBeenCalled();
	});

	it("restarts a rebuild from the new point when a replayed frame meets a gap", async () => {
		let calls = 0;
		render.mockImplementation(
			async (request: BeautyLabIndependentSequenceFrameRequest) => {
				const { frame, replay } = request.sequence;
				calls += 1;
				// Frame 6 lacks history; replaying 4 finds its checkpoint gone and restarts at 2.
				if (calls === 1)
					return { status: "replay", requestId: request.requestId, from: 3 };
				if (calls === 3 && replay && frame === 4)
					return { status: "replay", requestId: request.requestId, from: 2 };
				return rendered(request);
			}
		);
		const output = await renderIndependentBodyVideoFrame({
			frame: { clip, frame: 6 },
			width,
			height,
			adjustments,
			createDecoder,
		});
		expect(Array.from(output)).toEqual([9, 9, 9, 255, 6, 1, 1, 255]);
		expect(
			render.mock.calls.map(([request]) => [
				(request as BeautyLabIndependentSequenceFrameRequest).sequence.frame,
				(request as BeautyLabIndependentSequenceFrameRequest).sequence.replay,
			])
		).toEqual([
			[6, false],
			[3, true],
			[4, true],
			[2, true],
			[3, true],
			[4, true],
			[5, true],
			[6, false],
		]);
	});

	it("gives up when the history cannot be rebuilt or the replay start is invalid", async () => {
		render.mockImplementation(
			async (request: BeautyLabIndependentSequenceFrameRequest) => ({
				status: "replay",
				requestId: request.requestId,
				from: 0,
			})
		);
		await expect(
			renderIndependentBodyVideoFrame({
				frame: { clip, frame: 2 },
				width,
				height,
				adjustments,
				createDecoder,
			})
		).rejects.toThrow("无法重建");
		render.mockImplementation(
			async (request: BeautyLabIndependentSequenceFrameRequest) => ({
				status: "replay",
				requestId: request.requestId,
				from: 9,
			})
		);
		await expect(
			renderIndependentBodyVideoFrame({
				frame: { clip, frame: 2 },
				width,
				height,
				adjustments,
				createDecoder,
			})
		).rejects.toThrow("重放起点");
	});

	it.each([
		undefined,
		"swing-coreml-v1",
	] as const)("stops at the next frame once cancelled and rejects mismatched results (%s)", async (profile) => {
		const selectedAdjustments = {
			...adjustments,
			...(profile ? { bodyVideoProfile: profile } : {}),
		};
		const controller = new AbortController();
		render.mockImplementationOnce(
			async (request: BeautyLabIndependentSequenceFrameRequest) => {
				controller.abort();
				return { status: "replay", requestId: request.requestId, from: 0 };
			}
		);
		await expect(
			renderIndependentBodyVideoFrame({
				frame: { clip, frame: 4 },
				width,
				height,
				adjustments: selectedAdjustments,
				signal: controller.signal,
				createDecoder,
			})
		).rejects.toThrow();
		expect(render).toHaveBeenCalledTimes(1);
		// The waiting request is withdrawn from the engine queue by its id.
		const [request] = render.mock.calls[0] as [
			BeautyLabIndependentSequenceFrameRequest,
		];
		expect(request.adjustments.bodyVideoProfile).toBe(profile);
		expect(cancelIndependent).toHaveBeenCalledWith({
			requestId: request.requestId,
		});
		cancelIndependent.mockClear();
		await renderIndependentBodyVideoFrame({
			frame: { clip, frame: 1 },
			width,
			height,
			adjustments,
			signal: new AbortController().signal,
			createDecoder,
		});
		expect(cancelIndependent).not.toHaveBeenCalled();
		render.mockImplementationOnce(
			async (request: BeautyLabIndependentSequenceFrameRequest) => ({
				...rendered(request),
				requestId: "other",
			})
		);
		await expect(
			renderIndependentBodyVideoFrame({
				frame: { clip, frame: 4 },
				width,
				height,
				adjustments,
				createDecoder,
			})
		).rejects.toThrow("不匹配");
	});

	it("rechecks an unavailable policy immediately after installation", async () => {
		inspect.mockRejectedValueOnce(new Error("not installed"));
		expect(await independentBodyVideoCapability()).toBe(false);
		expect(await independentBodyVideoCapability()).toBe(false);
		window.dispatchEvent(new CustomEvent("qcut:beauty-runtime-installed"));
		expect(await independentBodyVideoCapability()).toBe(true);
		expect(await independentBodyVideoCapability()).toBe(true);
		expect(inspect).toHaveBeenCalledTimes(2);
	});

	function deferPolicyInspection() {
		let finish = () => {};
		let timeout = () => {};
		inspect.mockReturnValueOnce(
			new Promise((resolve, reject) => {
				finish = () => resolve({ available: true, bodyVideo: false });
				timeout = () => reject(new Error("Inspection timed out"));
			})
		);
		return { finish, timeout };
	}

	it("joins the latest video policy check when installation races a preview", async () => {
		const { finish } = deferPolicyInspection();
		const pending = independentBodyVideoCapability();
		window.dispatchEvent(new CustomEvent("qcut:beauty-runtime-installed"));
		expect(await independentBodyVideoCapability()).toBe(true);
		finish();
		expect(await pending).toBe(true);
		expect(inspect).toHaveBeenCalledTimes(2);
	});

	it("joins the new check when an expired inspection times out", async () => {
		const { timeout } = deferPolicyInspection();
		const first = independentBodyVideoCapability({ now: 0 });
		expect(independentBodyVideoCapability({ now: 60_000 })).toBe(first);
		const next = independentBodyVideoCapability({ now: 60_001 });
		timeout();
		expect(await Promise.all([first, next])).toEqual([true, true]);
		expect(inspect).toHaveBeenCalledTimes(2);
	});

	it("hands off both expired and current previews when the runtime is installed", async () => {
		const expired = deferPolicyInspection();
		const current = deferPolicyInspection();
		const first = independentBodyVideoCapability({ now: 0 });
		const next = independentBodyVideoCapability({ now: 60_001 });
		window.dispatchEvent(new CustomEvent("qcut:beauty-runtime-installed"));
		const installed = independentBodyVideoCapability();
		current.timeout();
		expired.finish();
		expect(await Promise.all([first, next, installed])).toEqual([
			true,
			true,
			true,
		]);
		expect(independentBodyVideoCapability()).toBe(installed);
		expect(inspect).toHaveBeenCalledTimes(3);
	});

	it("reads the capability once per minute from the engine status", async () => {
		expect(await independentBodyVideoCapability()).toBe(true);
		expect(await independentBodyVideoCapability()).toBe(true);
		expect(inspect).toHaveBeenCalledTimes(1);
		inspect.mockResolvedValueOnce({ available: true, bodyVideo: false });
		expect(
			await independentBodyVideoCapability({ now: Date.now() + 61_000 })
		).toBe(false);
		Reflect.deleteProperty(window, "electronAPI");
		resetIndependentBodyVideoCapability();
		expect(await independentBodyVideoCapability()).toBe(false);
	});
});
