import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrackedLegFrame } from "@qcut/editor-core";
import {
	stabilizedFrameMatrix,
	type StabilizedSourceTransform,
} from "@/lib/stabilization/stabilization-plan";
import type { BeautyLabIndependentFrameRequest } from "@/types/electron";
import type { MediaPortraitAdjustments } from "@/types/timeline";
import { IndependentFaceSelectionError } from "../independent-face-selection-error";
import {
	independentPortraitErrorMessage,
	renderIndependentPortraitFrame,
} from "../independent-portrait-frame";

const adjustments: MediaPortraitAdjustments = {
	enabled: true,
	engine: "independent",
	values: { face_adjust_Whiten: 45 },
};

/** jsdom has no ImageData; this keeps the fields the frame module reads. */
class TestImageData {
	data: Uint8ClampedArray;
	width: number;
	height: number;
	colorSpace = "srgb";
	constructor(
		data: Uint8ClampedArray | number,
		width: number,
		height?: number
	) {
		this.data =
			typeof data === "number" ? new Uint8ClampedArray(data * width * 4) : data;
		this.width = typeof data === "number" ? data : width;
		this.height = typeof data === "number" ? width : (height ?? 1);
	}
}

function frame({ alpha }: { alpha: [number, number] }) {
	return new ImageData(
		new Uint8ClampedArray([10, 20, 30, alpha[0], 0, 0, 0, alpha[1]]),
		2,
		1
	);
}

let renderIndependentFrame: ReturnType<typeof vi.fn>;
let cancelIndependent: ReturnType<typeof vi.fn>;
beforeEach(() => {
	vi.stubGlobal("ImageData", TestImageData);
	renderIndependentFrame = vi.fn(
		async (request: BeautyLabIndependentFrameRequest) => ({
			requestId: request.requestId,
			width: request.width,
			height: request.height,
			rgba: new Uint8Array([90, 80, 70, 255, 5, 5, 5, 255]),
			cached: false,
		})
	);
	cancelIndependent = vi.fn(async () => ({ cancelled: true }));
	Object.defineProperty(window, "electronAPI", {
		configurable: true,
		value: { beautyLab: { renderIndependentFrame, cancelIndependent } },
	});
});
afterEach(() => {
	vi.unstubAllGlobals();
	Reflect.deleteProperty(window, "electronAPI");
});

const normalLeg = {
	hip: { x: 0.45, y: 0.3, radius: 0.11 },
	knee: { x: 0.48, y: 0.56, radius: 0.09 },
	ankle: { x: 0.51, y: 0.85, radius: 0.05 },
	confidence: 1,
};

function legFixture() {
	const source = new ImageData(144, 256);
	// Separate X and Y ramps expose even a small rotation of the warp vector.
	for (let i = 0; i < source.data.length; i += 4) {
		source.data[i] = (((i / 4) % source.width) * 48) % 256;
		source.data[i + 1] = (Math.floor(i / 4 / source.width) * 48) % 256;
		source.data[i + 3] = 255;
	}
	const render = ({
		sample,
		legTransform,
		slim = 80,
		lengthen = 65,
	}: {
		sample: TrackedLegFrame;
		legTransform?: StabilizedSourceTransform;
		slim?: number;
		lengthen?: number;
	}) =>
		renderIndependentPortraitFrame({
			source,
			timestampSeconds: sample.time,
			adjustments: {
				...adjustments,
				values: {},
				trackedLegs: { slim, lengthen, frames: [sample] },
			},
			legTransform,
		});
	return { source, render };
}

describe("independent portrait frame", () => {
	it("warps both legs at their translated positions after portrait downscaling", async () => {
		const { source, render } = legFixture();
		const leg = ({ x, y = 0.375 }: { x: number; y?: number }) => ({
			hip: { x, y, radius: 0.055 },
			knee: { x, y: y + 0.25, radius: 0.055 },
			ankle: { x, y: y + 0.5, radius: 0.055 },
			confidence: 1,
		});
		const sample = {
			time: 1,
			left: leg({ x: 0.25 }),
			right: leg({ x: 0.625 }),
		};
		const projected = await render({
			sample,
			legTransform: {
				width: 1080,
				height: 1920,
				matrix: [1, 0, 0, 1, 135, -120],
			},
		});
		const expected = await render({
			sample: {
				time: 1,
				left: leg({ x: 0.375, y: 0.3125 }),
				right: leg({ x: 0.75, y: 0.3125 }),
			},
		});
		const original = await render({ sample });
		expect(projected.data.every((v, i) => v === expected.data[i])).toBe(true);
		expect(projected.data.some((v, i) => v !== original.data[i])).toBe(true);
		const middleRow = (source.height / 2) * source.width;
		for (const center of [0.375, 0.75]) {
			const start = (middleRow + center * source.width) * 4;
			const changed = projected.data.subarray(start, start + 16);
			expect(changed.some((v, i) => v !== source.data[start + i])).toBe(true);
		}
	});
	it.each([
		{
			pose: "nearly horizontal thigh",
			knee: { ...normalLeg.knee, x: 0.6, y: 0.301 },
			slim: 80,
			lengthen: 65,
		},
		{ pose: "slim only", knee: normalLeg.knee, slim: 80, lengthen: 0 },
		{ pose: "lengthen only", knee: normalLeg.knee, slim: 0, lengthen: 65 },
	])("rotates the leg displacement after downscaling ($pose)", async ({
		knee,
		slim,
		lengthen,
	}) => {
		const { source, render } = legFixture();
		const size = { width: 1080, height: 1920 };
		const matrix = stabilizedFrameMatrix({
			...size,
			cropScale: 1,
			frame: { translationX: 0, translationY: 0, rotation: -0.02, scale: 1 },
		});
		const result = await render({
			slim,
			lengthen,
			legTransform: { ...size, matrix },
			sample: { time: 1, left: { ...normalLeg, knee } },
		});
		for (const axis of [0, 1]) {
			expect(
				result.data.some((v, i) => i % 4 === axis && v !== source.data[i])
			).toBe(true);
		}
	});
	it("uses the fractional trim clock for legs without an engine call or a mutation of the decoded frame", async () => {
		const { source } = legFixture();
		const original = source.data.slice();
		const local = {
			...adjustments,
			values: {},
			trackedLegs: {
				slim: 80,
				lengthen: 65,
				frames: [{ time: 0.01, left: normalLeg }],
			},
		};
		const result = await renderIndependentPortraitFrame({
			source,
			adjustments: local,
			timestampSeconds: 0,
			legTimeSeconds: 0.026,
		});
		expect(result.data.some((value, i) => value !== original[i])).toBe(true);
		expect(source.data.every((value, i) => value === original[i])).toBe(true);
		expect(
			await renderIndependentPortraitFrame({
				source,
				adjustments: local,
				timestampSeconds: 0,
			})
		).toBe(source);
		expect(renderIndependentFrame).not.toHaveBeenCalled();
	});
	it("rejects selected CoreML body edits when video sequence processing is unavailable", async () => {
		await expect(
			renderIndependentPortraitFrame({
				source: frame({ alpha: [255, 255] }),
				adjustments: {
					...adjustments,
					bodyVideoProfile: "swing-coreml-v1",
					values: { body_adjust_SlimBody: 40 },
				},
			})
		).rejects.toThrow("CoreML 美体需要可用的视频序列处理");
		expect(renderIndependentFrame).not.toHaveBeenCalled();
	});

	it("keeps a saved body profile out of face-only still requests", async () => {
		const selected = {
			...adjustments,
			bodyVideoProfile: "swing-coreml-v1" as const,
		};
		await renderIndependentPortraitFrame({
			source: frame({ alpha: [255, 255] }),
			adjustments: selected,
		});
		expect(renderIndependentFrame.mock.calls[0][0].adjustments).toEqual({
			enabled: true,
			values: { face_adjust_Whiten: 45 },
		});
		expect(selected.bodyVideoProfile).toBe("swing-coreml-v1");
	});

	it("sends an opaque frame and restores the source alpha", async () => {
		const output = await renderIndependentPortraitFrame({
			source: frame({ alpha: [255, 0] }),
			adjustments,
		});
		const [request] = renderIndependentFrame.mock.calls[0] as [
			BeautyLabIndependentFrameRequest,
		];
		expect(Array.from(request.rgba)).toEqual([10, 20, 30, 255, 0, 0, 0, 255]);
		expect(request.adjustments).toEqual({
			enabled: true,
			values: { face_adjust_Whiten: 45 },
		});
		expect(request.requestId).toMatch(/^timeline-/);
		expect(Array.from(output.data)).toEqual([90, 80, 70, 255, 5, 5, 5, 0]);
	});

	it.each([
		"available",
		"unavailable",
	] as const)("passes explicit %s source evidence without changing target pixels", async (status) => {
		const evidence =
			status === "available"
				? {
						policy: "single-face-bidirectional-v1" as const,
						status,
						targetTimestampSeconds: 2,
						frames: [1.8, 1.9, 2.1, 2.2].map((timestampSeconds) => ({
							timestampSeconds,
							rgba: new Uint8Array(8).fill(255),
						})),
					}
				: {
						policy: "single-face-bidirectional-v1" as const,
						status,
						reason: "Insufficient distinct source frames",
					};
		const readSourceEvidence = vi.fn(async () => evidence);
		const signal = new AbortController().signal;
		const output = await renderIndependentPortraitFrame({
			source: frame({ alpha: [255, 0] }),
			adjustments,
			timestampSeconds: 2,
			readSourceEvidence,
			signal,
		});
		expect(readSourceEvidence).toHaveBeenCalledWith({
			width: 2,
			height: 1,
			timestampSeconds: 2,
			signal,
		});
		expect(renderIndependentFrame.mock.calls[0][0]).toMatchObject({
			rgba: new Uint8Array([10, 20, 30, 255, 0, 0, 0, 255]),
			sourceEvidence: evidence,
		});
		expect(Array.from(output.data)).toEqual([90, 80, 70, 255, 5, 5, 5, 0]);
	});

	it("does not start IPC after cancellation while collecting source evidence", async () => {
		const controller = new AbortController();
		const readSourceEvidence = vi.fn(async () => {
			controller.abort(new Error("Seek superseded"));
			return {
				policy: "single-face-bidirectional-v1" as const,
				status: "unavailable" as const,
				reason: "Cancelled decode",
			};
		});
		await expect(
			renderIndependentPortraitFrame({
				source: frame({ alpha: [255, 255] }),
				adjustments,
				timestampSeconds: 2,
				readSourceEvidence,
				signal: controller.signal,
			})
		).rejects.toThrow("Seek superseded");
		expect(renderIndependentFrame).not.toHaveBeenCalled();
	});

	it("cancels the engine job when the caller aborts", async () => {
		let release!: () => void;
		renderIndependentFrame.mockImplementationOnce(
			(request: BeautyLabIndependentFrameRequest) =>
				new Promise((resolve) => {
					release = () =>
						resolve({
							requestId: request.requestId,
							width: 2,
							height: 1,
							rgba: new Uint8Array(8),
							cached: false,
						});
				})
		);
		const controller = new AbortController();
		const pending = renderIndependentPortraitFrame({
			source: frame({ alpha: [255, 255] }),
			adjustments,
			signal: controller.signal,
		});
		await Promise.resolve();
		controller.abort();
		const [request] = renderIndependentFrame.mock.calls[0] as [
			BeautyLabIndependentFrameRequest,
		];
		expect(cancelIndependent).toHaveBeenCalledWith({
			requestId: request.requestId,
		});
		release();
		await expect(pending).rejects.toThrow();
	});

	it("fails instead of falling back when the edit is out of scope", async () => {
		await expect(
			renderIndependentPortraitFrame({
				source: frame({ alpha: [255, 255] }),
				adjustments: { ...adjustments, faceTarget: { mode: "single" } },
			})
		).rejects.toThrow("自研美颜只能对全部人脸统一处理");
		expect(renderIndependentFrame).not.toHaveBeenCalled();
	});

	it("rejects frames above the engine's 4096 edge", async () => {
		await expect(
			renderIndependentPortraitFrame({
				source: new ImageData(4097, 1),
				adjustments,
			})
		).rejects.toThrow("4096");
	});

	it("preserves a 1080p vertical frame without resizing or changing pixel bytes", async () => {
		const source = new ImageData(1080, 1920);
		source.data.fill(127);
		renderIndependentFrame.mockImplementationOnce(
			async (request: BeautyLabIndependentFrameRequest) => ({
				...request,
				rgba: request.rgba.slice(),
				cached: false,
			})
		);
		const output = await renderIndependentPortraitFrame({
			source,
			adjustments,
		});
		expect(output.width).toBe(source.width);
		expect(output.height).toBe(source.height);
		expect(
			output.data.every((value, index) => value === source.data[index])
		).toBe(true);
	});

	it("rejects a frame above the pixel budget before IPC", async () => {
		await expect(
			renderIndependentPortraitFrame({
				source: new ImageData(4096, 2160),
				adjustments,
			})
		).rejects.toThrow("8294400");
		expect(renderIndependentFrame).not.toHaveBeenCalled();
	});

	it("rejects a result that belongs to another frame", async () => {
		renderIndependentFrame.mockResolvedValueOnce({
			requestId: "other",
			width: 2,
			height: 1,
			rgba: new Uint8Array(8),
			cached: false,
		});
		await expect(
			renderIndependentPortraitFrame({
				source: frame({ alpha: [255, 255] }),
				adjustments,
			})
		).rejects.toThrow("不匹配");
	});

	it("requires the desktop bridge", async () => {
		Reflect.deleteProperty(window, "electronAPI");
		await expect(
			renderIndependentPortraitFrame({
				source: frame({ alpha: [255, 255] }),
				adjustments,
			})
		).rejects.toThrow("桌面版");
	});

	it.each([
		0, 3,
	])("rejects a render with %i faces without substituting pixels", async (count) => {
		const cause = new Error(
			`slim-face requires exactly one accepted face; found ${count}`
		);
		renderIndependentFrame.mockRejectedValueOnce(cause);
		const render = renderIndependentPortraitFrame({
			source: frame({ alpha: [255, 255] }),
			adjustments,
		});
		await expect(render).rejects.toBeInstanceOf(IndependentFaceSelectionError);
		await expect(render).rejects.toMatchObject({ cause });
	});
	it("explains engine failures instead of showing the traceback", async () => {
		renderIndependentFrame.mockRejectedValueOnce(
			new Error(
				`Error invoking remote method 'beauty-lab:render-independent-frame': Error: Independent worker failed (1): {"passed": false, "error": "Traceback (most recent call last):\\n  File \\"skin_mask_frontend.py\\", line 66, in predict_skin_mask\\n    raise ValueError(\\"unverified skin segmentation profile\\")\\nValueError: unverified skin segmentation profile\\n"}`
			)
		);
		await expect(
			renderIndependentPortraitFrame({
				source: frame({ alpha: [255, 255] }),
				adjustments,
			})
		).rejects.toThrow("暂不支持这个画面比例");
	});
});

describe("independent portrait error message", () => {
	it.each([
		[0, "未识别到清晰人脸"],
		[3, "3 张脸，无法确定处理对象"],
	])("explains an ambiguous face selection with %i accepted faces", (count, expected) => {
		const error = new Error(
			`Error invoking remote method 'beauty-lab:render-independent-sequence-frame': Error: ValueError: slim-face requires exactly one accepted face; found ${count}`
		);
		const message = independentPortraitErrorMessage({ error });
		expect(message).toContain(expected);
		expect(message).toContain("关闭面部效果");
		expect(message).not.toContain("ValueError");
	});

	it("keeps the final Python exception", () => {
		expect(
			independentPortraitErrorMessage({
				error: new Error(
					'Independent worker failed (1): {"error": "Traceback\\n  File \\"a.py\\"\\nKeyError: missing\\nRuntimeError: landmark model failed\\n"}'
				),
			})
		).toBe("自研美颜引擎出错：RuntimeError: landmark model failed");
	});

	it("drops the IPC wrapper from QCut's own errors", () => {
		expect(
			independentPortraitErrorMessage({
				error: new Error(
					"Error invoking remote method 'beauty-lab:render-independent-frame': Error: Independent beauty does not support face_adjust_BrightEye"
				),
			})
		).toBe("Independent beauty does not support face_adjust_BrightEye");
	});
});
