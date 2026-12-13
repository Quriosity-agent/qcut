import { beforeEach, describe, expect, it } from "vitest";
import { mediaFilterStackLayers } from "@/lib/color/color-filter-stack";
import {
	collectSharedCubes,
	resetSharedCubeStore,
} from "@/lib/color/shared-cube-store";
import type {
	ColorCubeLut,
	MediaElement,
	MediaFilterStack,
	TimelineTrack,
} from "@/types/timeline";
import { sharedCubeId } from "../../../../../../electron/types/shared-cube-luts";
import { normalizeLoadedTracks } from "../timeline-store-normalization";

/**
 * A project saved up to v2026.12.13.1 holds a copy of a filter's 3D LUT in
 * every clip. It must open, draw the same picture, and share the cube from
 * then on.
 */

function cube({ seed = 0 }: { seed?: number } = {}): ColorCubeLut {
	const values: number[] = [];
	for (let index = 0; index < 4 ** 3 * 3; index += 1) {
		values.push(Math.fround(((index * 31 + seed * 7) % 255) / 255));
	}
	return { size: 4, domainMin: [0, 0, 0], domainMax: [1, 1, 1], values };
}

/** The stack as the older release stored it: its own cubes, written in place. */
function storedStack({ seed }: { seed: number }): MediaFilterStack {
	return {
		enabled: true,
		effects: [
			{
				id: "lut",
				enabled: true,
				resourceId: "111",
				version: "cafe0123",
				intensity: 70,
				implementation: "single-lut",
				fidelity: "lut",
				color: {
					lut: {
						enabled: true,
						presetId: "filter-lab:111:cafe0123",
						name: "去灰",
						intensity: 70,
						skinProtection: 0,
						cube: cube({ seed }),
					},
				},
			},
			{
				id: "glow",
				enabled: true,
				resourceId: "222",
				version: "cafe0123",
				intensity: 55,
				implementation: "shader",
				fidelity: "structural",
				color: {
					multiPass: {
						enabled: true,
						presetId: "jianying:222:cafe0123",
						name: "电影柔光",
						intensity: 55,
						fidelity: "structural",
						passes: [
							{ kind: "bloom", threshold: 0.86, radius: 13, amount: 70 },
							{ kind: "lut", cube: cube({ seed: seed + 1 }), intensity: 80 },
						],
					},
				},
			},
		],
	};
}

function storedClip({ id, seed }: { id: string; seed: number }): MediaElement {
	return {
		id,
		type: "media",
		name: id,
		mediaId: "m",
		startTime: 0,
		duration: 1,
		trimStart: 0,
		trimEnd: 0,
		filterStack: storedStack({ seed }),
	};
}

function storedTracks(): TimelineTrack[] {
	return [
		{
			id: "main",
			name: "Main",
			type: "media",
			isMain: true,
			elements: [
				storedClip({ id: "a", seed: 1 }),
				storedClip({ id: "b", seed: 1 }),
				storedClip({ id: "c", seed: 1 }),
			],
		},
	];
}

/** What a clip's filter layers draw with: each LUT and LUT pass, in order. */
function drawnCubes(element: MediaElement): Array<ColorCubeLut | undefined> {
	return mediaFilterStackLayers({ filterStack: element.filterStack }).map(
		(layer) => {
			const pass = layer.settings.multiPass?.passes.find(
				(candidate) => candidate.kind === "lut"
			);
			return pass?.kind === "lut" ? pass.cube : layer.settings.lut.cube;
		}
	);
}

describe("a project that holds a filter's cube in every clip", () => {
	beforeEach(() => {
		resetSharedCubeStore();
	});

	it("opens with each cube held once and the clips referring to it", () => {
		const stored = storedTracks();
		const storedBytes = JSON.stringify(stored).length;
		const loaded = normalizeLoadedTracks({ tracks: stored });
		const clips = loaded[0].elements as MediaElement[];
		const lutId = sharedCubeId({ cube: cube({ seed: 1 }) });
		const passId = sharedCubeId({ cube: cube({ seed: 2 }) });
		for (const clip of clips) {
			expect(clip.filterStack?.effects[0].color.lut?.cube).toEqual({
				sharedCubeId: lutId,
			});
			const pass = clip.filterStack?.effects[1].color.multiPass?.passes[1];
			expect(pass?.kind === "lut" && pass.cube).toEqual({
				sharedCubeId: passId,
			});
		}
		expect(Object.keys(collectSharedCubes({ tracks: loaded })).sort()).toEqual(
			[lutId, passId].sort()
		);
		// Six cubes went into the file; the loaded timeline carries none.
		expect(
			JSON.stringify(
				loaded[0].elements.map((clip) => (clip as MediaElement).filterStack)
			).length
		).toBeLessThan(storedBytes / 4);
		// What was read from storage is left as it was.
		expect(
			(stored[0].elements[0] as MediaElement).filterStack?.effects[0].color.lut
				?.cube
		).toHaveProperty("values");
	});

	it("draws the same cubes after loading as the stored clips did", () => {
		const stored = storedTracks();
		const before = (stored[0].elements as MediaElement[]).map(drawnCubes);
		const loaded = normalizeLoadedTracks({ tracks: storedTracks() });
		const after = (loaded[0].elements as MediaElement[]).map(drawnCubes);
		expect(after).toEqual(before);
		expect(after[0]).toHaveLength(2);
		// And every clip now draws with the very same cube objects.
		expect(after[1][0]).toBe(after[0][0]);
		expect(after[2][1]).toBe(after[0][1]);
	});

	it("leaves a clip without a filter stack, and a stack of references, as they are", () => {
		const plain: MediaElement = { ...storedClip({ id: "p", seed: 1 }) };
		plain.filterStack = undefined;
		const [track] = normalizeLoadedTracks({
			tracks: [{ id: "t", name: "T", type: "media", elements: [plain] }],
		});
		expect((track.elements[0] as MediaElement).filterStack).toBeUndefined();

		const once = normalizeLoadedTracks({ tracks: storedTracks() });
		const twice = normalizeLoadedTracks({ tracks: once });
		expect((twice[0].elements[0] as MediaElement).filterStack).toBe(
			(once[0].elements[0] as MediaElement).filterStack
		);
	});
});
