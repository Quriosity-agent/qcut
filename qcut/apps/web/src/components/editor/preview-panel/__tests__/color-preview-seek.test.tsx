import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as effect from "@/lib/color/jianying-local-effect-preview";
import { DEFAULT_MEDIA_COLOR_SETTINGS } from "@/lib/color/color-properties";
import { clearGradeCanvasPool } from "@/lib/color/browser-color-rendering";
import { ColorPreviewCanvas } from "../color-preview-canvas";
import { StabilizedVideoCanvas } from "../stabilized-video-canvas";

vi.mock("@/lib/color/color-pixel-processor", () => ({
	processColorImageData: ({ imageData }: { imageData: ImageData }) => imageData,
}));
vi.mock("@/lib/video/media-mask-canvas", () => ({
	drawMediaSourceWithMasks: vi.fn(),
}));

function settings({ skin = false, native = false } = {}) {
	const result = structuredClone(DEFAULT_MEDIA_COLOR_SETTINGS);
	result.enabled = true;
	result.multiPass = {
		enabled: true,
		name: "filter",
		presetId: "filter",
		intensity: 100,
		fidelity: "native-local",
		passes: [],
		nativeEffect: {
			provider: native ? "jianying-local-effect-v1" : "qcut-metal-graph-v1",
			resourceId: "1",
			version: "v1",
			...(skin ? { maskProvider: "qcut-coreml-skin-v1" as const } : {}),
		},
	};
	return result;
}

const plan = {
	sourceWidth: 16,
	sourceHeight: 9,
	cropScale: 1,
	frameIntervalUs: 40000,
	frames: [],
};
function preview({ stabilized = false, frameSeed = 0 } = {}) {
	return (
		<div data-preview-element-id={"a".repeat(512)}>
			<video src="blob:video" />
			{stabilized && (
				<StabilizedVideoCanvas
					sourceId="clip"
					sourceSelector="video"
					timeSourceSelector="video"
					sourceTimeOffset={0}
					plan={plan}
					fitMode="fill"
					hidden
				/>
			)}
			<ColorPreviewCanvas
				sourceSelector={stabilized ? "[data-stabilized-source-id]" : "video"}
				settings={settings()}
				additionalLayers={[
					{ settings: settings({ skin: true }), masks: [] },
					{ settings: settings({ native: true }), masks: [] },
				]}
				masks={[]}
				fitMode="fill"
				frameSeed={frameSeed}
			/>
		</div>
	);
}

const scheduled = new Map<number, FrameRequestCallback>();

function playFrame() {
	const callbacks = [...scheduled.values()];
	scheduled.clear();
	for (const callback of callbacks) callback(0);
}

beforeEach(() => {
	vi.spyOn(effect, "renderJianyingLocalEffectPreview").mockImplementation(
		async ({ source }) => source
	);
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			disconnect() {}
		}
	);
	let id = 0;
	vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
		id += 1;
		scheduled.set(id, callback);
		return id;
	});
	vi.stubGlobal("cancelAnimationFrame", (request: number) =>
		scheduled.delete(request)
	);
	vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockReturnValue(false);
	vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(2);
	vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(16);
	vi.spyOn(HTMLVideoElement.prototype, "videoHeight", "get").mockReturnValue(9);
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
		function (this: HTMLCanvasElement) {
			return {
				canvas: this,
				clearRect: vi.fn(),
				drawImage: vi.fn(),
				putImageData: vi.fn(),
				getImageData: () => ({
					data: new Uint8ClampedArray(4),
					width: 1,
					height: 1,
				}),
				setTransform: vi.fn(),
				save: vi.fn(),
				restore: vi.fn(),
				scale: vi.fn(),
			} as unknown as ReturnType<HTMLCanvasElement["getContext"]>;
		}
	);
});

afterEach(() => {
	scheduled.clear();
	clearGradeCanvasPool();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

function keys() {
	const calls = vi
		.mocked(effect.renderJianyingLocalEffectPreview)
		.mock.calls.slice(-3);
	const result = calls.map(([{ sourceKey }]) => sourceKey);
	expect(new Set(result).size).toBe(3);
	for (const key of result) expect(key?.length).toBeLessThanOrEqual(512);
	return result;
}

describe.each([false, true])("scene masks on stabilized=%s", (stabilized) => {
	it("restarts only the graph mask on seek, preserving playback and repeated frames", async () => {
		const view = render(preview({ stabilized }));
		const video = view.container.querySelector("video")!;
		await act(async () => {});
		const first = keys();
		const draw = async ({
			time,
			event = "seeked",
		}: {
			time: number;
			event?: string;
		}) => {
			await act(async () => {
				video.currentTime = time;
				if (event === "play") playFrame();
				else video.dispatchEvent(new Event(event));
			});
			expect(
				screen.getByTestId("color-preview-canvas").dataset
					.renderedSourceTimestampSeconds
			).toBe(String(time));
			return keys();
		};
		expect(await draw({ time: 0.04, event: "play" })).toEqual(first);
		const jumped = await draw({ time: 3 });
		expect(jumped[0]).not.toBe(first[0]);
		expect(jumped.slice(1)).toEqual(first.slice(1));
		expect(await draw({ time: 3 })).toEqual(jumped);
		view.rerender(preview({ stabilized, frameSeed: 75 }));
		await act(async () => {});
		expect(keys()).toEqual(jumped);
		expect(await draw({ time: 3.04, event: "play" })).toEqual(jumped);
		const backward = await draw({ time: 1 });
		expect(backward[0]).not.toBe(jumped[0]);
		expect(backward.slice(1)).toEqual(jumped.slice(1));
	});
});

function holdFirstRender() {
	let complete: () => void;
	const pending = new Promise<void>((resolve) => {
		complete = resolve;
	});
	vi.mocked(effect.renderJianyingLocalEffectPreview).mockImplementationOnce(
		async ({ source }) => {
			await pending;
			return source;
		}
	);
	return () => complete();
}

it.each([
	false,
	true,
])("drops stale output and waits for decode while seeking with stabilized=%s", async (stabilized) => {
	const complete = holdFirstRender();
	const view = render(preview({ stabilized }));
	const video = view.container.querySelector("video")!;
	const canvas = screen.getByTestId("color-preview-canvas");
	await act(async () => {});
	expect(effect.renderJianyingLocalEffectPreview).toHaveBeenCalledTimes(1);
	const seeking = vi
		.spyOn(HTMLMediaElement.prototype, "seeking", "get")
		.mockReturnValue(true);
	await act(async () => {
		video.currentTime = 3;
		video.dispatchEvent(new Event("seeking"));
		complete();
	});
	expect(canvas.dataset.renderedFrameCount).toBeUndefined();
	await act(async () => playFrame());
	const first = keys();
	expect(effect.renderJianyingLocalEffectPreview).toHaveBeenCalledTimes(3);
	seeking.mockReturnValue(false);
	await act(async () => {
		video.dispatchEvent(new Event("seeked"));
	});
	expect(canvas.dataset.renderedFrameCount).toBe("1");
	expect(keys()[0]).not.toBe(first[0]);
});

it.each([
	false,
	true,
])("invalidates work queued behind IPC before decoding with stabilized=%s", async (stabilized) => {
	const complete = holdFirstRender();
	const view = render(preview({ stabilized }));
	const video = view.container.querySelector("video")!;
	await act(async () => {});
	expect(effect.renderJianyingLocalEffectPreview).toHaveBeenCalledTimes(1);
	view.rerender(preview({ stabilized, frameSeed: 1 }));
	const seeking = vi
		.spyOn(HTMLMediaElement.prototype, "seeking", "get")
		.mockReturnValue(true);
	await act(async () => {
		video.currentTime = 3;
		video.dispatchEvent(new Event("seeking"));
		complete();
	});
	const canvas = screen.getByTestId("color-preview-canvas");
	expect(canvas.dataset.renderedFrameCount).toBeUndefined();
	expect(effect.renderJianyingLocalEffectPreview).toHaveBeenCalledTimes(3);
	seeking.mockReturnValue(false);
	await act(async () => {
		video.dispatchEvent(new Event("seeked"));
	});
	expect(canvas.dataset.renderedSourceTimestampSeconds).toBe("3");
});

it("rechecks video readiness when a queued draw starts", async () => {
	const complete = holdFirstRender();
	const view = render(preview());
	await act(async () => {});
	view.rerender(preview({ frameSeed: 1 }));
	const ready = vi
		.spyOn(HTMLMediaElement.prototype, "readyState", "get")
		.mockReturnValue(1);
	await act(async () => complete());
	const canvas = screen.getByTestId("color-preview-canvas");
	expect(canvas.dataset.renderedFrameCount).toBeUndefined();
	ready.mockReturnValue(2);
	await act(async () => {
		view.container
			.querySelector("video")!
			.dispatchEvent(new Event("loadeddata"));
	});
	expect(canvas.dataset.renderedFrameCount).toBe("1");
});

it.each([
	false,
	true,
])("resets the graph exactly once when decode finishes before seeked with stabilized=%s", async (stabilized) => {
	const view = render(preview({ stabilized }));
	const video = view.container.querySelector("video")!;
	await act(async () => {});
	const before = keys();
	const seeking = vi
		.spyOn(HTMLMediaElement.prototype, "seeking", "get")
		.mockReturnValue(true);
	video.currentTime = 3;
	video.dispatchEvent(new Event("seeking"));
	view.rerender(preview({ stabilized, frameSeed: 75 }));
	await act(async () => {});
	seeking.mockReturnValue(false);
	await act(async () => playFrame());
	const firstReady = keys();
	await act(async () => {
		video.dispatchEvent(new Event("seeked"));
	});
	const after = keys();
	expect(after[0]).not.toBe(before[0]);
	expect(after.slice(1)).toEqual(before.slice(1));
	if (stabilized) expect(firstReady).toEqual(after);
	await act(async () => {
		video.dispatchEvent(new Event("seeked"));
	});
	expect(keys()).toEqual(after);
});

it("resumes the original video when stabilization took over a pending seek", async () => {
	const view = render(preview());
	const video = view.container.querySelector("video")!;
	const canvas = screen.getByTestId("color-preview-canvas");
	await act(async () => {});
	const initial = keys();
	const seeking = vi
		.spyOn(HTMLMediaElement.prototype, "seeking", "get")
		.mockReturnValue(true);
	video.currentTime = 3;
	video.dispatchEvent(new Event("seeking"));
	view.rerender(preview({ stabilized: true, frameSeed: 1 }));
	await act(async () => {});
	const before = canvas.dataset.renderedFrameCount;
	expect(canvas.dataset.renderedFrameSeed).toBe("0");
	seeking.mockReturnValue(false);
	await act(async () => {
		video.dispatchEvent(new Event("seeked"));
	});
	expect(canvas.dataset.renderedFrameCount).not.toBe(before);
	expect(canvas.dataset.renderedSourceTimestampSeconds).toBe("3");
	expect(keys()[0]).not.toBe(initial[0]);
	view.rerender(preview({ frameSeed: 2 }));
	await act(async () => {});
	expect(view.container.querySelector("video")).toBe(video);
	await act(async () => {
		video.currentTime = 3.04;
		playFrame();
	});
	expect(canvas.dataset.renderedSourceTimestampSeconds).toBe("3.04");
	expect(canvas.dataset.renderedFrameSeed).toBe("2");
});

it("waits for seeked when switching back to a video that is still seeking", async () => {
	const view = render(preview({ stabilized: true }));
	const video = view.container.querySelector("video")!;
	const canvas = screen.getByTestId("color-preview-canvas");
	await act(async () => {});
	const seeking = vi
		.spyOn(HTMLMediaElement.prototype, "seeking", "get")
		.mockReturnValue(true);
	video.currentTime = 4;
	video.dispatchEvent(new Event("seeking"));
	view.rerender(preview({ frameSeed: 2 }));
	await act(async () => {});
	seeking.mockReturnValue(false);
	await act(async () => playFrame());
	expect(canvas.dataset.renderedSourceTimestampSeconds).toBe("0");
	await act(async () => {
		video.dispatchEvent(new Event("seeked"));
	});
	expect(canvas.dataset.renderedSourceTimestampSeconds).toBe("4");
	expect(canvas.dataset.renderedFrameSeed).toBe("2");
});
