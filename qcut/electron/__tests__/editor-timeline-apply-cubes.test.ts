/**
 * `editor timeline apply` and the 3D LUT cubes of filter effects: a
 * manifest names a cube in place or through its `sharedCubes` table, and
 * the apply sends each cube once.
 */
import { describe, expect, it, vi } from "vitest";
import type { CLIRunOptions } from "../native-pipeline/cli/cli-runner/types.js";
import type { EditorApiClient } from "../native-pipeline/editor/editor-api-client.js";
import {
	shareManifestCubes,
	takeBatchWithCubes,
} from "../native-pipeline/editor/editor-timeline-apply-cubes.js";
import { timelineApplyManifest } from "../native-pipeline/editor/editor-timeline-apply.js";
import type { CubeLut } from "../types/color-cube-lut.js";
import {
	type SharedCubeTable,
	internIntoTable,
	isSharedCubeRef,
	referToSharedCubes,
	sharedCubeId,
	sharedCubeIdsOf,
} from "../types/shared-cube-luts.js";

function cube({ size = 4, seed = 0 } = {}): CubeLut {
	const values: number[] = [];
	for (let index = 0; index < size ** 3 * 3; index += 1) {
		values.push(Math.fround(((index * 31 + seed * 7) % 255) / 255));
	}
	return { size, domainMin: [0, 0, 0], domainMax: [1, 1, 1], values };
}

function stack({ lut }: { lut: unknown }) {
	return {
		enabled: true,
		effects: [
			{
				id: "filter-1",
				enabled: true,
				resourceId: "111",
				version: "cafe0123",
				intensity: 55,
				implementation: "single-lut",
				fidelity: "lut",
				color: { lut: { enabled: true, intensity: 55, cube: lut } },
			},
		],
	};
}

function clip({ index, lut }: { index: number; lut: unknown }) {
	return {
		alias: `clip-${index}`,
		type: "media",
		mediaId: "existing-media",
		startTime: index,
		duration: 1,
		filterStack: stack({ lut }),
	};
}

const lutOf = (element: unknown) =>
	(element as ReturnType<typeof clip>).filterStack.effects[0].color.lut.cube;

describe("a manifest's filter cubes", () => {
	it("turns cubes written in place into references and holds each once", () => {
		const warm = cube({ seed: 1 });
		const { manifest, cubes } = shareManifestCubes({
			manifest: {
				tracks: [
					{
						type: "media",
						elements: [
							clip({ index: 0, lut: warm }),
							clip({ index: 1, lut: JSON.parse(JSON.stringify(warm)) }),
							clip({ index: 2, lut: cube({ seed: 2 }) }),
						],
					},
				],
				updates: [{ elementId: "e9", filterStack: stack({ lut: warm }) }],
			},
		});
		const warmId = sharedCubeId({ cube: warm });
		expect(Object.keys(cubes.table)).toHaveLength(2);
		expect(cubes.table[warmId]).toBe(warm);
		expect(JSON.stringify(manifest.tracks)).not.toContain('"values"');
		expect(lutOf(manifest.tracks?.[0].elements?.[1])).toEqual({
			sharedCubeId: warmId,
		});
		expect(lutOf(manifest.updates?.[0])).toEqual({ sharedCubeId: warmId });
		// The table goes with the manifest, as `timeline export` writes it.
		expect(manifest.sharedCubes).toBe(cubes.table);
	});

	it("reads the table of an exported timeline, whatever its cubes are called", () => {
		const warm = cube({ seed: 1 });
		const { manifest, cubes } = shareManifestCubes({
			manifest: {
				sharedCubes: { "my-warm-lut": warm },
				tracks: [
					{
						type: "media",
						elements: [
							clip({ index: 0, lut: { sharedCubeId: "my-warm-lut" } }),
							clip({ index: 1, lut: { sharedCubeId: "held-by-the-project" } }),
						],
					},
				],
			},
		});
		const warmId = sharedCubeId({ cube: warm });
		expect(Object.keys(cubes.table)).toEqual([warmId]);
		expect(lutOf(manifest.tracks?.[0].elements?.[0])).toEqual({
			sharedCubeId: warmId,
		});
		// Not in the manifest: left for the editor, which may hold it.
		expect(lutOf(manifest.tracks?.[0].elements?.[1])).toEqual({
			sharedCubeId: "held-by-the-project",
		});
	});

	it("sends a cube with the first batch that uses it and never again", () => {
		const { manifest, cubes } = shareManifestCubes({
			manifest: {
				tracks: [
					{
						type: "media",
						elements: Array.from({ length: 5 }, (_, index) =>
							clip({ index, lut: cube({ seed: index < 4 ? 1 : 2 }) })
						),
					},
				],
			},
		});
		const elements = manifest.tracks?.[0].elements ?? [];
		const first = takeBatchWithCubes({
			items: elements.slice(0, 3),
			cubes,
			maxItems: 3,
		});
		expect(first.count).toBe(3);
		expect(isSharedCubeRef(lutOf(first.body[0]))).toBe(false);
		expect(isSharedCubeRef(lutOf(first.body[1]))).toBe(true);
		const second = takeBatchWithCubes({
			items: elements.slice(3),
			cubes,
			maxItems: 3,
		});
		expect(isSharedCubeRef(lutOf(second.body[0]))).toBe(true);
		expect(isSharedCubeRef(lutOf(second.body[1]))).toBe(false);
	});
});

/**
 * An editor that takes element batches as the real one does: a cube
 * written in place is kept and referred to, and a reference must name a
 * cube it holds.
 */
function fakeEditor() {
	const held: SharedCubeTable = {};
	const elements: Array<Record<string, unknown> & { id: string }> = [];
	const batches: Array<{ elements: unknown[] }> = [];
	const get = vi.fn(async (url: string) => {
		if (url === "/api/claude/navigator/projects") {
			return { activeProjectId: "project-1", projects: [] };
		}
		if (url === "/api/claude/media/project-1") return [];
		if (url === "/api/claude/timeline/project-1") {
			return {
				tracks: [
					{
						id: "main-track",
						index: 0,
						name: "Main",
						type: "media",
						isMain: true,
						elements: elements.map((element) => ({
							...element,
							endTime: Number(element.startTime) + Number(element.duration),
							timelineDuration: element.duration,
						})),
						transitions: [],
					},
				],
				...(Object.keys(held).length > 0 ? { sharedCubes: held } : {}),
			};
		}
		throw new Error(`Unexpected GET ${url}`);
	});
	const post = vi.fn(async (url: string, body: { elements: unknown[] }) => {
		if (url === "/api/claude/navigator/open") {
			return { navigated: true, projectId: "project-1" };
		}
		if (url === "/api/claude/transaction/begin") {
			return { transactionId: "transaction-1" };
		}
		if (url.endsWith("/commit")) return { committed: true };
		if (url.endsWith("/rollback")) return { rolledBack: true };
		if (url === "/api/claude/timeline/project-1/elements/batch") {
			batches.push(body);
			const taken = referToSharedCubes({
				holder: body.elements,
				intern: (value) => internIntoTable({ table: held, cube: value }),
			}) as Array<Record<string, unknown>>;
			const added = taken.map((element, index) => {
				const missing = [...sharedCubeIdsOf({ holder: element })].filter(
					(id) => !held[id]
				);
				if (missing.length > 0) {
					return {
						index,
						success: false,
						error: `filterStack refers to 3D LUT ${missing.join(", ")}, which this project does not hold`,
					};
				}
				const id = `element-${elements.length + 1}`;
				elements.push({ ...element, id });
				return { index, success: true, elementId: id };
			});
			return {
				added,
				failedCount: added.filter((item) => !item.success).length,
			};
		}
		throw new Error(`Unexpected POST ${url}`);
	});
	return {
		client: {
			get,
			post,
			patch: vi.fn(async () => ({})),
			delete: vi.fn(async () => ({ failedCount: 0 })),
		} as unknown as EditorApiClient,
		batches,
		held,
		elements,
	};
}

function options(manifest: object): CLIRunOptions {
	return {
		command: "editor:timeline:apply",
		projectId: "project-1",
		manifest: JSON.stringify(manifest),
		atomic: true,
		verify: true,
		outputDir: "./output",
		json: true,
		verbose: false,
		quiet: false,
		saveIntermediates: false,
	} as CLIRunOptions;
}

describe("editor timeline apply with filter cubes", () => {
	it("applies an exported timeline: 60 clips, one cube sent once, read back the same", async () => {
		const warm = cube({ size: 16, seed: 1 });
		const warmId = sharedCubeId({ cube: warm });
		const editor = fakeEditor();
		const result = await timelineApplyManifest(
			editor.client,
			options({
				sharedCubes: { [warmId]: warm },
				tracks: [
					{
						alias: "main",
						name: "Main",
						type: "media",
						isMain: true,
						elements: Array.from({ length: 60 }, (_, index) =>
							clip({ index, lut: { sharedCubeId: warmId } })
						),
					},
				],
			})
		);
		expect(result.error).toBeUndefined();
		expect(result).toMatchObject({ success: true, data: { verified: true } });
		expect(editor.batches.map((batch) => batch.elements.length)).toEqual([
			50, 10,
		]);
		const inPlace = editor.batches
			.flatMap((batch) => batch.elements)
			.filter((element) => !isSharedCubeRef(lutOf(element)));
		expect(inPlace).toHaveLength(1);
		expect(editor.batches[0].elements[0]).toBe(inPlace[0]);
		expect(Object.keys(editor.held)).toEqual([warmId]);
		expect(editor.elements).toHaveLength(60);
	});

	it("applies a manifest that writes the same cube into every clip", async () => {
		const editor = fakeEditor();
		const result = await timelineApplyManifest(
			editor.client,
			options({
				tracks: [
					{
						alias: "main",
						name: "Main",
						type: "media",
						isMain: true,
						elements: Array.from({ length: 3 }, (_, index) =>
							clip({ index, lut: cube({ size: 16, seed: 1 }) })
						),
					},
				],
			})
		);
		expect(result).toMatchObject({ success: true, data: { verified: true } });
		expect(editor.batches).toHaveLength(1);
		expect(
			editor.batches[0].elements.filter(
				(element) => !isSharedCubeRef(lutOf(element))
			)
		).toHaveLength(1);
	});

	it("reports a reference to a cube neither the manifest nor the project holds", async () => {
		const editor = fakeEditor();
		const result = await timelineApplyManifest(
			editor.client,
			options({
				tracks: [
					{
						alias: "main",
						name: "Main",
						type: "media",
						isMain: true,
						elements: [
							clip({ index: 0, lut: { sharedCubeId: "cube16-gone" } }),
						],
					},
				],
			})
		);
		expect(result.success).toBe(false);
		expect(result.error).toContain(
			"3D LUT cube16-gone, which this project does not hold"
		);
	});
});
