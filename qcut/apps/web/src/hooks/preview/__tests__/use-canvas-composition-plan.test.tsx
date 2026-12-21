import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { createCanvasCompositionPreviewPlan } from "@/lib/preview/canvas-composition-frame";
import type { TimelineTrack } from "@/types/timeline";
import { useCanvasCompositionPlan } from "../use-canvas-composition-plan";

vi.mock("@/lib/preview/canvas-composition-frame", () => ({
	createCanvasCompositionPreviewPlan: vi.fn(() => null),
}));

it("preserves composition across mix edits while invalidating visual edits, order, media and dimensions", () => {
	const video: TimelineTrack = {
		id: "v",
		type: "media",
		name: "Scene",
		elements: [],
	};
	const audio: TimelineTrack = { ...video, id: "a", type: "audio" };
	const second = { ...video, id: "v2" };
	const initialProps = {
		tracks: [video, audio, second],
		mediaItems: [],
		width: 720,
		height: 1280,
		fps: 30,
	};
	const build = vi.mocked(createCanvasCompositionPreviewPlan);
	const { rerender, unmount } = renderHook(useCanvasCompositionPlan, {
		initialProps,
	});
	expect(build).toHaveBeenCalledTimes(1);
	expect(build.mock.calls[0][0].tracks.map((t) => t.id)).toEqual(["v", "v2"]);
	rerender({
		...initialProps,
		tracks: [{ ...audio, muted: true }, video, second],
	});
	rerender({ ...initialProps, tracks: [video, second] });
	expect(build).toHaveBeenCalledTimes(1);
	rerender({ ...initialProps, tracks: [video, { ...second, hidden: true }] });
	rerender({ ...initialProps, tracks: [second, video] });
	rerender({ ...initialProps, tracks: [second, video], fps: 60 });
	rerender({ ...initialProps, tracks: [second, video], fps: 60, width: 1080 });
	rerender({
		...initialProps,
		tracks: [second, video],
		fps: 60,
		width: 1080,
		mediaItems: [],
	});
	expect(build).toHaveBeenCalledTimes(6);
	unmount();
});
