import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
	MediaPortraitAdjustments,
	TrackedLegFrame,
} from "@qcut/editor-core";
import { act, fireEvent, render, screen, waitFor } from "@/test/test-utils";
import { DEFAULT_MEDIA_ENHANCEMENTS } from "@/lib/video/video-properties";
import { trackLegMotion } from "@/lib/portrait/leg-motion-tracker";
import { MediaPortraitProperties } from "../media-portrait-properties";

vi.mock("../../beauty-lab/beauty-lab-dialog", () => ({
	BeautyLabDialog: () => null,
}));
vi.mock("@/lib/portrait/use-independent-portrait-status", () => ({
	useIndependentPortraitStatus: () => ({
		status: null,
		error: "No models",
		loading: false,
	}),
}));
vi.mock("@/lib/portrait/leg-motion-tracker", () => ({
	trackLegMotion: vi.fn(),
}));
vi.mock("@/lib/i18n", () => ({
	useTranslation: () => ({
		locale: "zh",
		t: (key: string, { label }: { label?: string } = {}) =>
			label ? `${label}数值` : key,
	}),
}));

const start = vi.fn();
const end = vi.fn();
const media = { id: "video-1", file: new File(["video"], "clip.mp4") };
const source = { media, startTime: 1, endTime: 3, fps: 25 };
const original = {
	slim: 40,
	lengthen: 15,
	frames: [
		{
			time: 1,
			left: {
				confidence: 1,
				hip: { x: 0.4, y: 0.5, radius: 0.05 },
				knee: { x: 0.43, y: 0.67, radius: 0.03 },
				ankle: { x: 0.45, y: 0.9, radius: 0.02 },
			},
		},
	],
};

function Harness({
	mediaType = "video",
	engine = "independent",
	enabled = true,
}: {
	mediaType?: string;
	engine?: "independent" | "native";
	enabled?: boolean;
}) {
	const [adjustments, setAdjustments] = useState<MediaPortraitAdjustments>({
		engine,
		enabled,
		values: {},
	});
	return (
		<>
			<MediaPortraitProperties
				elementId="test"
				currentFrame={10}
				mediaType={mediaType}
				legSource={source}
				enhancements={DEFAULT_MEDIA_ENHANCEMENTS}
				adjustments={adjustments}
				onAdjustmentsChange={setAdjustments}
				onEnhancementsChange={vi.fn()}
				onInteractionStart={start}
				onInteractionEnd={end}
			/>
			<output data-testid="stored">{JSON.stringify(adjustments)}</output>
		</>
	);
}
function stored(): MediaPortraitAdjustments {
	return JSON.parse(screen.getByTestId("stored").textContent ?? "{}");
}
function openBody() {
	fireEvent.mouseDown(screen.getByRole("tab", { name: "美体" }), {
		button: 0,
		ctrlKey: false,
	});
}
function upload(track: unknown) {
	const file = new File([JSON.stringify(track)], "track.json");
	Object.defineProperty(file, "text", {
		value: async () => JSON.stringify(track),
	});
	fireEvent.change(screen.getByTestId("tracked-legs-import"), {
		target: { files: [file] },
	});
}

afterEach(() => {
	vi.restoreAllMocks();
	vi.clearAllMocks();
});

describe("timeline leg tracking", () => {
	it("accepts a track without a model, edits intensities independently and keeps both zeroes undoable", async () => {
		render(<Harness enabled={false} />);
		openBody();
		expect(screen.getByTestId("tracked-legs-import")).toBeDisabled();
		fireEvent.click(screen.getByRole("switch", { name: "启用自研美颜美体" }));
		expect(screen.getByLabelText("长腿数值")).toBeDisabled();
		upload(original);
		const slim = await screen.findByLabelText("动态瘦腿数值");
		expect(slim).toHaveValue(40);
		fireEvent.focus(slim);
		fireEvent.change(slim, { target: { value: "80" } });
		expect(stored().trackedLegs).toEqual({ ...original, slim: 80 });
		fireEvent.change(slim, { target: { value: "0" } });
		fireEvent.blur(slim);
		const lengthen = screen.getByLabelText("动态长腿数值");
		fireEvent.focus(lengthen);
		fireEvent.change(lengthen, { target: { value: "105" } });
		expect(stored().trackedLegs?.lengthen).toBe(100);
		fireEvent.change(lengthen, { target: { value: "0" } });
		fireEvent.blur(lengthen);
		expect(stored().trackedLegs).toEqual({ ...original, slim: 0, lengthen: 0 });
		expect(start).toHaveBeenCalledTimes(3);
		expect(end).toHaveBeenCalledTimes(3);
		const slider = screen.getByRole("slider", { name: "动态长腿" });
		fireEvent.keyDown(slider, { key: "ArrowRight" });
		fireEvent.keyUp(slider, { key: "ArrowRight" });
		expect(stored().trackedLegs?.lengthen).toBe(1);
		expect(start).toHaveBeenCalledTimes(4);
		expect(end).toHaveBeenCalledTimes(4);
		expect(trackLegMotion).not.toHaveBeenCalled();
	});

	it("preserves the active track on invalid imports and allows replacement and removal", async () => {
		render(<Harness />);
		openBody();
		upload(original);
		await screen.findByLabelText("动态瘦腿数值");
		upload({ ...original, frames: [] });
		await screen.findByText("请导入有效的双腿轨迹 JSON 文件");
		expect(stored().trackedLegs).toEqual(original);
		expect(start).toHaveBeenCalledOnce();
		upload({ ...original, lengthen: 70 });
		await waitFor(() => expect(stored().trackedLegs?.lengthen).toBe(70));
		fireEvent.click(screen.getByRole("button", { name: "移除轨迹" }));
		expect(stored().trackedLegs).toBeUndefined();
		expect(end).toHaveBeenCalledTimes(3);
	});

	it.each([
		{ engine: "native" as const },
		{ mediaType: "image" },
	])("hides tracking for %j", async (props) => {
		render(<Harness {...props} />);
		openBody();
		await waitFor(() =>
			expect(screen.queryByTestId("portrait-tracked-legs")).toBeNull()
		);
	});
});

function prepareSelection() {
	const loader = vi
		.spyOn(HTMLMediaElement.prototype, "load")
		.mockImplementation(() => {});
	const capture = vi.spyOn(HTMLMediaElement.prototype, "src", "set");
	const canvas: {
		getContext(kind: "2d"): Pick<CanvasRenderingContext2D, "drawImage"> | null;
	} = HTMLCanvasElement.prototype;
	vi.spyOn(canvas, "getContext").mockReturnValue({ drawImage: vi.fn() });
	render(<Harness />);
	openBody();
	fireEvent.click(screen.getByTestId("tracked-legs-mark"));
	const video = capture.mock.instances[0] as unknown as HTMLVideoElement;
	Object.defineProperties(video, {
		videoWidth: { value: 1080 },
		videoHeight: { value: 1920 },
		duration: { value: 5 },
	});
	fireEvent.loadedMetadata(video);
	expect(video.currentTime).toBeCloseTo(1.02);
	fireEvent.seeked(video);
	const button = screen.getByTestId("tracked-legs-frame");
	vi.spyOn(button, "getBoundingClientRect").mockReturnValue(
		new DOMRect(10, 20, 200, 300)
	);
	for (const x of [70, 130]) {
		for (const y of [150, 210, 270])
			fireEvent.click(button, { detail: 1, clientX: 10 + x, clientY: 20 + y });
	}
	fireEvent.click(screen.getByTestId("tracked-legs-start"));
	return { video, loader };
}

describe("leg marking on the trimmed source", () => {
	it("passes both legs and absolute media timestamps, and frees the decoder", async () => {
		vi.mocked(trackLegMotion).mockImplementationOnce(async ({ seed }) => [
			seed,
		]);
		const { video, loader } = prepareSelection();
		expect(trackLegMotion).toHaveBeenCalledWith(
			expect.objectContaining({
				video,
				fps: 25,
				endTime: 3,
				seed: expect.objectContaining({
					time: 1,
					left: expect.objectContaining({
						hip: expect.objectContaining({ x: 0.35, y: 0.5 }),
					}),
					right: expect.objectContaining({
						ankle: expect.objectContaining({ x: 0.65, y: 0.9 }),
					}),
				}),
			})
		);
		await waitFor(() => expect(stored().trackedLegs?.frames).toHaveLength(1));
		expect(loader).toHaveBeenCalled();
		expect(start).toHaveBeenCalledOnce();
	});

	it("cancels without creating a history entry or accepting stale frames", async () => {
		let finish!: (frames: TrackedLegFrame[]) => void;
		const pending = new Promise<TrackedLegFrame[]>((resolve) => {
			finish = resolve;
		});
		vi.mocked(trackLegMotion).mockReturnValueOnce(pending);
		prepareSelection();
		fireEvent.click(screen.getByRole("button", { name: "取消" }));
		expect(vi.mocked(trackLegMotion).mock.calls[0][0].signal.aborted).toBe(
			true
		);
		await act(async () => {
			finish(original.frames);
			await pending;
		});
		expect(start).not.toHaveBeenCalled();
		expect(stored().trackedLegs).toBeUndefined();
	});
});
