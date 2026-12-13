import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
	ColorCubeLut,
	MediaElement,
	MediaFilterEffect,
	TimelineTrack,
} from "@/types/timeline";
import { sharedCubeId } from "../../../../../../electron/types/shared-cube-luts";
import {
	collectSharedCubes,
	getSharedCube,
	internSharedCube,
	missingSharedCubeIds,
	registerSharedCubes,
	resetSharedCubeStore,
	resolveFilterEffectColor,
	shareCubes,
	takeInFilterStack,
} from "../shared-cube-store";

function cube({ seed = 0 }: { seed?: number } = {}): ColorCubeLut {
	const values: number[] = [];
	for (let index = 0; index < 2 ** 3 * 3; index += 1) {
		values.push(((index + seed) % 5) / 4);
	}
	return { size: 2, domainMin: [0, 0, 0], domainMax: [1, 1, 1], values };
}

function lutEffect({
	id = "a",
	lut,
}: {
	id?: string;
	lut: ColorCubeLut | { sharedCubeId: string };
}): MediaFilterEffect {
	return {
		id,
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
				name: "Filter 111",
				intensity: 70,
				skinProtection: 0,
				cube: lut,
			},
		},
	};
}

describe("the editor's shared cube store", () => {
	beforeEach(() => {
		resetSharedCubeStore();
	});

	it("keeps equal cubes once, under their content id", () => {
		const first = cube();
		const copy = cube();
		const id = internSharedCube({ cube: first });
		expect(id).toBe(sharedCubeId({ cube: first }));
		expect(internSharedCube({ cube: copy })).toBe(id);
		expect(getSharedCube({ id: id ?? "" })).toBe(first);
		expect(internSharedCube({ cube: cube({ seed: 1 }) })).not.toBe(id);
	});

	it("moves a filter stack's cubes to the store and refers to them", () => {
		const inPlace = cube();
		const filterStack = takeInFilterStack({
			filterStack: { enabled: true, effects: [lutEffect({ lut: inPlace })] },
		});
		const id = sharedCubeId({ cube: inPlace });
		expect(filterStack.effects[0].color.lut?.cube).toEqual({
			sharedCubeId: id,
		});
		expect(getSharedCube({ id })).toBe(inPlace);
		// A stack that already refers to a held cube is taken as it is.
		expect(takeInFilterStack({ filterStack })).toBe(filterStack);
	});

	it("refuses a filter stack that refers to a cube it does not hold", () => {
		expect(() =>
			takeInFilterStack({
				filterStack: {
					enabled: true,
					effects: [lutEffect({ lut: { sharedCubeId: "cube2-missing" } })],
				},
			})
		).toThrow(/cube2-missing, which this project does not hold/);
	});

	it("gives renderers the stored cube, the same object every time", () => {
		const held = cube();
		const id = internSharedCube({ cube: held }) ?? "";
		const first = lutEffect({ lut: { sharedCubeId: id } });
		const second = lutEffect({ id: "b", lut: { sharedCubeId: id } });
		const resolved = resolveFilterEffectColor({ color: first.color });
		expect(resolved?.lut?.cube).toBe(held);
		expect(resolveFilterEffectColor({ color: second.color })?.lut?.cube).toBe(
			held
		);
		// The same payload resolves to the same object, frame after frame.
		expect(resolveFilterEffectColor({ color: first.color })).toBe(resolved);
		// A cube written in place (an older project) is drawn as it is.
		const inPlace = lutEffect({ lut: cube({ seed: 3 }) });
		expect(resolveFilterEffectColor({ color: inPlace.color })).toBe(
			inPlace.color
		);
	});

	it("draws nothing for a missing cube, reports it once, and recovers when it arrives", () => {
		const report = vi.spyOn(console, "error").mockImplementation(() => {});
		const late = cube({ seed: 2 });
		const id = sharedCubeId({ cube: late });
		const effect = lutEffect({ lut: { sharedCubeId: id } });
		expect(resolveFilterEffectColor({ color: effect.color })).toBeNull();
		expect(resolveFilterEffectColor({ color: effect.color })).toBeNull();
		expect(
			missingSharedCubeIds({ holder: { filterStack: { effects: [effect] } } })
		).toEqual([id]);
		expect(report).toHaveBeenCalledTimes(1);
		expect(report).toHaveBeenCalledWith(
			`[SharedCubes] A filter refers to 3D LUT ${id}, which this project does not hold; the filter is not drawn.`
		);
		registerSharedCubes({ table: { [id]: late } });
		expect(resolveFilterEffectColor({ color: effect.color })?.lut?.cube).toBe(
			late
		);
		report.mockRestore();
	});

	it("takes in stored cubes by id and skips what is not a cube", () => {
		const stored = cube({ seed: 4 });
		registerSharedCubes({
			table: {
				"cube2-stored": stored,
				"cube2-broken": { size: 2, values: [1] },
			},
		});
		expect(getSharedCube({ id: "cube2-stored" })).toBe(stored);
		expect(getSharedCube({ id: "cube2-broken" })).toBeUndefined();
	});

	it("collects the cubes a timeline refers to, compound clips included", () => {
		const first = cube();
		const second = cube({ seed: 1 });
		const clip = (id: string, lut: ColorCubeLut): MediaElement => ({
			id,
			type: "media",
			name: id,
			mediaId: "m",
			startTime: 0,
			duration: 1,
			trimStart: 0,
			trimEnd: 0,
			filterStack: { enabled: true, effects: [lutEffect({ lut })] },
		});
		const tracks: TimelineTrack[] = shareCubes({
			holder: [
				{
					id: "main",
					name: "Main",
					type: "media",
					elements: [
						clip("a", first),
						clip("b", cube()),
						{
							...clip("c", first),
							filterStack: undefined,
							compound: {
								clips: [{ element: clip("inner", second) }],
							},
						} as unknown as MediaElement,
					],
				},
			],
		});
		const table = collectSharedCubes({ tracks });
		expect(Object.keys(table).sort()).toEqual(
			[sharedCubeId({ cube: first }), sharedCubeId({ cube: second })].sort()
		);
		expect(JSON.stringify(tracks)).not.toContain('"values"');
	});
});
