import { fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { JianyingTimelineTransitionOverlay } from "../jianying-timeline-transition-overlay";
import type { JianyingTimelineTransitionPreviewState } from "../use-jianying-timeline-transition-preview";

afterEach(() => vi.restoreAllMocks());

it("seeks paused frame 68 to the center of proxy frame 23 only once", () => {
	const identity = {
		presetId: "jianying-local-6726711499676455435",
		packageHash: "0f270429a317b5db68d2b0f18255f5f5",
		duration: 1,
	} as const;
	const video = {
		kind: "video",
		sourceStart: 0,
		sourceDuration: 0.5,
		playbackRate: 1,
		reverse: false,
	} as const;
	const preview: JianyingTimelineTransitionPreviewState = {
		status: "ready",
		candidate: {
			windowStart: 1.5,
			windowEnd: 2.5,
			cacheKey: "left",
			transitionId: "ab",
			request: {
				...identity,
				width: 1280,
				height: 720,
				fps: 30,
				inputA: { ...video, inputPath: "a.mp4" },
				inputB: { ...video, inputPath: "b.mp4" },
			},
		},
		result: {
			...identity,
			previewUrl: "app://preview/left.mp4",
			posterTime: 0.5,
			cached: true,
		},
	};
	vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(
		() => undefined
	);
	const seeks = vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set");
	const overlay = ({ frame }: { frame: number }) => (
		<JianyingTimelineTransitionOverlay
			preview={preview}
			isPlaying={false}
			currentTime={frame / 30}
		/>
	);
	const view = render(overlay({ frame: 68 }));
	const proxy = view.getByTestId("jianying-timeline-transition-preview");
	expect(seeks).toHaveBeenLastCalledWith(23.5 / 30);
	fireEvent.canPlay(proxy);
	expect(seeks).toHaveBeenCalledTimes(1);
	view.rerender(overlay({ frame: 45 }));
	expect(seeks).toHaveBeenLastCalledWith(0.5 / 30);
	view.rerender(overlay({ frame: 75 }));
	expect(proxy).not.toBeInTheDocument();
});
