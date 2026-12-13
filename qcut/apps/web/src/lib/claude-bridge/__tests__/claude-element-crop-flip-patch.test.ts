import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyElementChanges } from "../claude-timeline-bridge-elements";

const storeMocks = vi.hoisted(() => {
	const state = {
		tracks: [
			{
				id: "track",
				name: "Media",
				type: "media",
				elements: [
					{
						id: "clip",
						type: "media" as const,
						mediaId: "media",
						name: "Clip",
						startTime: 0,
						duration: 8,
						trimStart: 0,
						trimEnd: 0,
					},
				],
			},
		],
		pushHistory: vi.fn(),
		updateElementStartTime: vi.fn(),
		updateElementTrim: vi.fn(),
		updateElementDuration: vi.fn(),
		updateMarkdownElement: vi.fn(),
		updateTextElement: vi.fn(),
		updateMediaElement: vi.fn(),
		updateMediaTiming: vi.fn(),
	};
	return { state };
});

vi.mock("@/stores/timeline/timeline-store", () => ({
	useTimelineStore: { getState: vi.fn(() => storeMocks.state) },
}));
vi.mock("@/stores/project-store", () => ({
	useProjectStore: { getState: vi.fn(() => ({ activeProject: null })) },
}));
vi.mock("@/lib/debug/debug-config", () => ({
	debugLog: vi.fn(),
	debugWarn: vi.fn(),
	debugError: vi.fn(),
}));

/**
 * `element patch --set '{"crop":…}'`: a clip's crop and flips had no field
 * in the API, so they could be set in the editor's panel only.
 */
describe("clip crop and flips through element patch", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("stores a crop with every side given, and the two flips", () => {
		expect(
			applyElementChanges({
				elementId: "clip",
				changes: {
					crop: { top: 0.2, left: 0.1 },
					flipHorizontal: true,
					flipVertical: false,
				} as never,
				pushHistory: false,
			})
		).toEqual({ applied: true });
		expect(storeMocks.state.updateMediaElement).toHaveBeenCalledWith(
			"track",
			"clip",
			expect.objectContaining({
				crop: { top: 0.2, right: 0, bottom: 0, left: 0.1 },
				flipHorizontal: true,
				flipVertical: false,
			}),
			false
		);
	});

	it("takes a crop of nothing to put a clip back as it was", () => {
		expect(
			applyElementChanges({
				elementId: "clip",
				changes: { crop: {} } as never,
				pushHistory: false,
			})
		).toEqual({ applied: true });
		expect(storeMocks.state.updateMediaElement).toHaveBeenCalledWith(
			"track",
			"clip",
			expect.objectContaining({
				crop: { top: 0, right: 0, bottom: 0, left: 0 },
			}),
			false
		);
	});

	it("refuses a crop the preview would not draw as given, and changes nothing", () => {
		for (const [crop, message] of [
			[{ top: 0.97 }, "crop.top must be between 0 and 0.95"],
			[{ left: 0.6, right: 0.4 }, "two facing sides add up to under 0.99"],
			[{ centre: 0.1 }, "crop has no side 'centre'"],
		] as const) {
			expect(
				applyElementChanges({
					elementId: "clip",
					changes: { crop } as never,
					pushHistory: false,
				})
			).toMatchObject({
				applied: false,
				error: expect.stringContaining(message),
			});
		}
		expect(
			applyElementChanges({
				elementId: "clip",
				changes: { flipVertical: "down" } as never,
				pushHistory: false,
			})
		).toMatchObject({
			applied: false,
			error: expect.stringContaining("flipVertical must be true or false"),
		});
		expect(storeMocks.state.updateMediaElement).not.toHaveBeenCalled();
	});
});
