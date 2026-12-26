import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import * as catalog from "../../../qcut-independent-effect/vignette-asset";
import * as renderer from "../../../qcut-independent-effect/render";
import { independentEffectLibrary } from "../../../qcut-independent-effect/profiles";
import {
	handleEffectLabList,
	handleEffectLabRender,
} from "../cli-handlers-effect-lab";
import { parseCliArgs } from "../cli";

const library = independentEffectLibrary();
const matches = library.effects.filter(({ name }) => name.includes("马赛克"));

function inspectPage() {
	return vi
		.spyOn(catalog, "discoverIndependentEffects")
		.mockImplementation(async ({ effectIds } = {}) => ({
			...library,
			effects: matches
				.filter(({ effectId }) => effectIds?.has(effectId))
				.map((effect) => ({
					...effect,
					supported: effect.effectId === matches[1].effectId,
					installed: true,
				})),
		}));
}
function list(...flags: string[]) {
	return handleEffectLabList(
		parseCliArgs([
			"effect-lab",
			"list-independent",
			"--query",
			"马赛克",
			"--limit",
			"1",
			...flags,
		])
	);
}

describe("CLI independent effect selection", () => {
	afterEach(() => vi.restoreAllMocks());
	test("only opens materials on the requested page without truncating the match count", async () => {
		const spy = inspectPage();
		expect((await list()).data).toMatchObject({
			total: library.effects.length,
			matching: matches.length,
			returned: 1,
			effects: [{ effectId: matches[0].effectId, supported: false }],
		});
		expect(spy).toHaveBeenCalledWith({
			effectIds: new Set([matches[0].effectId]),
		});
	});
	test("filters availability before paginating and never inspects unrelated material", async () => {
		const spy = inspectPage();
		expect((await list("--supported-only")).data).toMatchObject({
			matching: 1,
			returned: 1,
			effects: [{ effectId: matches[1].effectId }],
		});
		expect((await list("--installed-only")).data).toMatchObject({
			matching: matches.length,
			returned: 1,
		});
		expect(spy).toHaveBeenCalledWith({
			effectIds: new Set(matches.map(({ effectId }) => effectId)),
		});
	});
	test("a query miss and an ambiguous selector read no material bytes", async () => {
		const spy = inspectPage();
		const result = await handleEffectLabList(
			parseCliArgs([
				"effect-lab",
				"list-independent",
				"--query",
				"no-such-effect-001a",
			])
		);
		expect(result.data).toMatchObject({ matching: 0, returned: 0 });
		const opts = parseCliArgs([
			"effect-lab",
			"render-independent",
			"--input",
			__filename,
			"--effect",
			"马赛",
		]);
		await expect(handleEffectLabRender(opts, vi.fn())).rejects.toThrow(
			/matches/
		);
		expect(spy).not.toHaveBeenCalled();
	});
	test("passes a single verified definition, local flags and cancellation through to the session", async () => {
		const directory = await mkdtemp(path.join(tmpdir(), "qcut-cli-selected-"));
		const input = path.join(directory, "source.mp4");
		try {
			await writeFile(input, "video");
			const spy = inspectPage();
			const effectId = matches[1].effectId;
			const controller = new AbortController();
			const render = vi
				.spyOn(renderer, "renderIndependentEffect")
				.mockResolvedValue({
					inputFrames: 5,
					outputFrames: 5,
					effectFrames: 5,
				});
			const native = vi
				.fn()
				.mockRejectedValue(new Error("unexpected native runtime"));
			const opts = parseCliArgs([
				"effect-lab",
				"render-independent",
				"--input",
				input,
				"--effect",
				effectId,
				"--duration",
				"1",
				"--fps",
				"5",
				"--force",
				"--output",
				path.join(directory, "render.mp4"),
			]);
			const result = await handleEffectLabRender(
				opts,
				vi.fn(),
				{
					loadLibrary: native,
					ensurePackage: native,
					inspectRuntime: native,
					renderEffect: native,
					probeVideo: async () => ({ width: 640, height: 360, duration: 1 }),
				},
				controller.signal
			);
			expect(spy).toHaveBeenCalledWith({
				effectIds: new Set([effectId]),
				signal: controller.signal,
			});
			expect(native).not.toHaveBeenCalled();
			expect(result.data).toMatchObject({
				backend: "qcut-independent",
				effectFrames: 5,
			});
			expect(render).toHaveBeenCalledWith(
				expect.objectContaining({
					inputPath: input,
					definition: expect.objectContaining({ effectId, supported: true }),
					force: true,
					frameRate: 5,
					signal: controller.signal,
				})
			);
		} finally {
			await rm(directory, { force: true, recursive: true });
		}
	});
});
