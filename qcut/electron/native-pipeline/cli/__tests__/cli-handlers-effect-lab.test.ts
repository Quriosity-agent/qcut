import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test, vi } from "vitest";
import type {
	JianyingEffectCategory,
	JianyingEffectDefinition,
} from "../../../jianying-effect/jianying-effect-contract";
import type { JianyingEffectRuntimeInspection } from "../../../jianying-effect/runtime-discovery";
import {
	handleEffectLabDoctor,
	handleEffectLabList,
	handleEffectLabRender,
	handleEffectLabSearch,
	type EffectLabHandlerDependencies,
} from "../cli-handlers-effect-lab";
import * as discovery from "../../../qcut-independent-effect/vignette-asset.js";
import { formatCommandOutput } from "../cli-output-formatters";
import { parseCliArgs } from "../cli";
import type { CLIRunOptions } from "../cli-runner/types";

const CATEGORIES: JianyingEffectCategory[] = [
	{
		id: "camera",
		name: "运镜",
		panel: "effects2",
		categoryIds: ["camera"],
	},
	{
		id: "portrait",
		name: "人物",
		panel: "face-prop",
		categoryIds: ["portrait"],
	},
];

function createEffect({
	effectId,
	name,
	panel = "effects2",
	categoryIds = ["camera"],
	supported = true,
	installed = true,
}: {
	effectId: string;
	name: string;
	panel?: JianyingEffectDefinition["panel"];
	categoryIds?: string[];
	supported?: boolean;
	installed?: boolean;
}): JianyingEffectDefinition {
	return {
		id: `jy-effect-${effectId}`,
		effectId,
		resourceId: `resource-${effectId}`,
		packageHash: effectId.padStart(32, "a").slice(0, 32),
		packagePath: installed ? `/cache/${effectId}` : "",
		name,
		panel,
		categoryIds,
		defaultDurationMs: 3000,
		adjustParameters: [
			{
				key: "effects_adjust_intensity",
				defaultValue: 0.5,
				minimum: 0,
				maximum: 1,
			},
		],
		access: "free",
		supported,
		unsupportedReason: supported ? undefined : "missing model",
		requiresAlgorithm: false,
		installed,
		downloadable: true,
	};
}

const EFFECTS = [
	createEffect({ effectId: "101", name: "镜头推进" }),
	createEffect({
		effectId: "202",
		name: "发光分身",
		panel: "face-prop",
		categoryIds: ["portrait"],
	}),
	createEffect({
		effectId: "303",
		name: "未解锁特效",
		supported: false,
		installed: false,
	}),
];

function baseOptions({
	command,
	outputDir = "/tmp",
}: {
	command: string;
	outputDir?: string;
}): CLIRunOptions {
	return {
		command,
		outputDir,
		saveIntermediates: false,
		json: true,
		verbose: false,
		quiet: true,
	};
}

function inspection(): JianyingEffectRuntimeInspection {
	return {
		status: {
			state: "ready",
			platform: "darwin",
			bridgeReady: true,
			availableCount: 2,
			effects: EFFECTS,
			categories: CATEGORIES,
			message: "ready",
		},
		appBundlePath: null,
		runtimeRootPath: "/runtime",
		bridgePath: "/bridge",
		effects: EFFECTS,
	};
}

function dependencies(
	overrides: Partial<EffectLabHandlerDependencies> = {}
): EffectLabHandlerDependencies {
	return {
		loadLibrary: async () => ({ effects: EFFECTS, categories: CATEGORIES }),
		inspectRuntime: async () => inspection(),
		ensurePackage: async ({ effectId }) => ({
			effectId,
			packageHash: "a".repeat(32),
			packagePath: `/managed/${effectId}`,
		}),
		renderEffect: async () => ({
			inputFrames: 60,
			effectFrames: 45,
			outputFrames: 60,
		}),
		probeVideo: async () => ({ width: 641, height: 361, duration: 2 }),
		...overrides,
	};
}

describe("effect-lab CLI", () => {
	test("parses grouped list, search, doctor, and render commands", () => {
		const list = parseCliArgs([
			"effect-lab",
			"list",
			"--supported-only",
			"--limit",
			"8",
		]);
		const search = parseCliArgs([
			"effect-lab",
			"search",
			"--query",
			"发光",
			"--panel",
			"face-prop",
		]);
		const doctor = parseCliArgs(["effect-lab", "doctor", "--json"]);
		const render = parseCliArgs([
			"effect-lab",
			"render",
			"--effect",
			"镜头推进",
			"--input",
			"input.mp4",
			"--adjust",
			"effects_adjust_intensity=0.8",
		]);

		expect(list).toMatchObject({
			command: "effect-lab-list",
			supportedOnly: true,
			limit: 8,
		});
		expect(search).toMatchObject({
			command: "effect-lab-search",
			query: "发光",
			panel: "face-prop",
		});
		expect(doctor.command).toBe("effect-lab-doctor");
		expect(render).toMatchObject({
			command: "effect-lab-render",
			effect: "镜头推进",
			input: "input.mp4",
			effectAdjustments: ["effects_adjust_intensity=0.8"],
		});
	});

	test("lists independent controls without probing packages or claiming availability", async () => {
		const discover = vi.spyOn(discovery, "discoverIndependentEffects");
		const print = vi.spyOn(console, "log").mockImplementation(() => {});
		try {
			const options = parseCliArgs([
				"effect-lab",
				"list-independent",
				"--catalog-only",
				"--query",
				"马赛克",
				"--limit",
				"1",
			]);
			const result = await handleEffectLabList(options, dependencies());
			expect(result.data).toMatchObject({
				availabilityChecked: false,
				matching: 4,
				returned: 1,
				effects: [
					{
						effectId: expect.any(String),
						supported: null,
						installed: null,
						inputCount: 1,
						adjustParameters: expect.any(Array),
					},
				],
			});
			expect(JSON.stringify(result.data)).not.toContain("unsupportedReason");
			formatCommandOutput(options.command, result);
			expect(print).toHaveBeenCalledWith(
				expect.stringContaining("[unchecked]")
			);
			expect(discover).not.toHaveBeenCalled();
		} finally {
			print.mockRestore();
			discover.mockRestore();
		}
	});
	test.each([
		"--supported-only",
		"--installed-only",
	])("rejects catalog-only with %s", async (flag) => {
		const cmd = parseCliArgs([
			"effect-lab",
			"list-independent",
			"--catalog-only",
			flag,
		]);
		await expect(handleEffectLabList(cmd, dependencies())).rejects.toThrow(
			/--catalog-only/
		);
	});
	test("rejects the unchecked catalog flag outside independent listing", async () => {
		const cmd = parseCliArgs(["effect-lab", "list", "--catalog-only"]);
		await expect(handleEffectLabList(cmd, dependencies())).rejects.toThrow(
			/list-independent/
		);
		const render = parseCliArgs([
			"effect-lab",
			"render-independent",
			"--effect",
			"马赛克",
			"--catalog-only",
		]);
		await expect(
			handleEffectLabRender(render, vi.fn(), dependencies())
		).rejects.toThrow(/list-independent/);
	});
	test("routes independent commands without discovery or a package download", async () => {
		const loadLibrary = vi.fn(async () => ({ effects: [], categories: [] }));
		const inspectRuntime = vi.fn(async () => inspection());
		const ensurePackage = vi.fn(dependencies().ensurePackage);
		const deps = dependencies({ loadLibrary, inspectRuntime, ensurePackage });
		const list = parseCliArgs([
			"effect-lab",
			"list-independent",
			"--query",
			"马赛克",
		]);
		expect(list.command).toBe("effect-lab-list-independent");
		const result = await handleEffectLabList(list, deps);
		expect(result.data).toMatchObject({
			availabilityChecked: true,
			matching: 4,
			effects: expect.arrayContaining([
				expect.objectContaining({ name: "马赛克", requiresAlgorithm: false }),
				expect.objectContaining({
					name: "马赛克变焦",
					requiresAlgorithm: false,
				}),
				expect.objectContaining({
					name: "扭曲马赛克",
					requiresAlgorithm: false,
				}),
				expect.objectContaining({
					name: "局部马赛克",
					effectId: "7399498619201654051",
					requiresAlgorithm: false,
				}),
			]),
		});
		const cmd = parseCliArgs([
			"effect-lab",
			"render-independent",
			"--input",
			import.meta.filename,
			"--effect",
			"马赛克",
			"--adjust",
			"effects_adjust_blur=",
		]);
		expect(cmd.command).toBe("effect-lab-render-independent");
		await expect(handleEffectLabRender(cmd, vi.fn(), deps)).rejects.toThrow(
			/between/
		);
		await expect(
			handleEffectLabRender(
				{ ...cmd, effect: "missing-card", effectAdjustments: [] },
				vi.fn(),
				deps
			)
		).rejects.toThrow(/matches/);
		expect(loadLibrary).not.toHaveBeenCalled();
		expect(inspectRuntime).not.toHaveBeenCalled();
		expect(ensurePackage).not.toHaveBeenCalled();
	});
	test("matches names containing extra spaces and marks unavailable results in plain text", async () => {
		const result = await handleEffectLabSearch(
			{ ...baseOptions({ command: "effect-lab-search" }), query: "开幕 II" },
			dependencies({
				loadLibrary: async () => ({
					categories: CATEGORIES,
					effects: [
						createEffect({
							effectId: "101",
							name: "开幕  II",
							supported: false,
						}),
					],
				}),
			})
		);
		expect(result.data).toMatchObject({
			matching: 1,
			effects: [{ effectId: "101", supported: false }],
		});
		const print = vi.spyOn(console, "log").mockImplementation(() => {});
		try {
			formatCommandOutput("effect-lab-search", result);
			expect(print).toHaveBeenCalledWith(
				expect.stringContaining("[unavailable]")
			);
		} finally {
			print.mockRestore();
		}
	});
	test("searches localized category names and stable IDs", async () => {
		const byCategory = await handleEffectLabSearch(
			{
				...baseOptions({ command: "effect-lab-search" }),
				query: "运镜",
			},
			dependencies()
		);
		const byId = await handleEffectLabSearch(
			{
				...baseOptions({ command: "effect-lab-search" }),
				query: "resource-202",
			},
			dependencies()
		);

		expect(byCategory.data).toMatchObject({
			total: 3,
			matching: 2,
			effects: [
				{ effectId: "101", categories: ["运镜"] },
				{ effectId: "303", categories: ["运镜"] },
			],
		});
		expect(byId.data).toMatchObject({
			matching: 1,
			effects: [{ effectId: "202", name: "发光分身" }],
		});
	});

	test("filters list results by renderability and installation", async () => {
		const result = await handleEffectLabList(
			{
				...baseOptions({ command: "effect-lab-list" }),
				supportedOnly: true,
				installedOnly: true,
			},
			dependencies()
		);

		expect(result.data).toMatchObject({
			total: 3,
			matching: 2,
			returned: 2,
		});
	});

	test("reports runtime health without dumping the complete catalog", async () => {
		const result = await handleEffectLabDoctor(
			baseOptions({ command: "effect-lab-doctor" }),
			dependencies()
		);

		expect(result).toMatchObject({
			success: true,
			data: {
				state: "ready",
				availableCount: 2,
				totalCount: 3,
				installedCount: 2,
				supportedCount: 2,
				lockedCount: 1,
				categoryCount: 2,
			},
		});
		expect(result.data).not.toHaveProperty("effects");
	});

	test("rejects invalid slider values before preparing a package", async () => {
		const directory = await mkdtemp(path.join(tmpdir(), "qcut-effect-lab-"));
		const input = path.join(directory, "input.mp4");
		await writeFile(input, "video");
		const ensurePackage = vi.fn(dependencies().ensurePackage);

		try {
			await expect(
				handleEffectLabRender(
					{
						...baseOptions({
							command: "effect-lab-render",
							outputDir: directory,
						}),
						effect: "镜头推进",
						input,
						effectAdjustments: ["effects_adjust_intensity=1.5"],
					},
					() => undefined,
					dependencies({ ensurePackage })
				)
			).rejects.toThrow("must be between 0 and 1");
			expect(ensurePackage).not.toHaveBeenCalled();
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});

	test("honors material-specific slider bounds on the CLI", async () => {
		const directory = await mkdtemp(path.join(tmpdir(), "qcut-effect-lab-"));
		const input = path.join(directory, "input.mp4");
		const output = path.join(directory, "out.mp4");
		const key = "effects_adjust_size";
		const effect = {
			...EFFECTS[0],
			adjustParameters: [{ key, minimum: 0.1, defaultValue: 1.4, maximum: 3 }],
		};
		const ensurePackage = vi.fn(dependencies().ensurePackage);
		const renderEffect = vi.fn(
			async ({ outputPath }: { outputPath: string }) => {
				await writeFile(outputPath, "rendered");
				return { inputFrames: 60, effectFrames: 45, outputFrames: 60 };
			}
		);
		const deps = dependencies({
			inspectRuntime: async () => ({ ...inspection(), effects: [effect] }),
			ensurePackage,
			renderEffect,
		});
		const run = ({ values }: { values: number[] }) =>
			handleEffectLabRender(
				{
					...baseOptions({
						command: "effect-lab-render",
						outputDir: directory,
					}),
					effect: effect.name,
					input,
					output,
					effectAdjustments: values.map((value) => key + "=" + value),
				},
				() => undefined,
				deps
			);
		try {
			await writeFile(input, "video");
			await expect(run({ values: [0.09] })).rejects.toThrow(
				"between 0.1 and 3"
			);
			await expect(run({ values: [3.01] })).rejects.toThrow(
				"between 0.1 and 3"
			);
			await expect(run({ values: [0.4, 1.4] })).rejects.toThrow("Duplicate");
			expect(ensurePackage).not.toHaveBeenCalled();
			expect(await run({ values: [3] })).toMatchObject({ success: true });
			expect(renderEffect).toHaveBeenCalledWith(
				expect.objectContaining({ adjustValues: [{ key, value: 3 }] })
			);
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});

	test("renders by title with probed dimensions and normalized adjustments", async () => {
		const directory = await mkdtemp(path.join(tmpdir(), "qcut-effect-lab-"));
		const input = path.join(directory, "input.mp4");
		const output = path.join(directory, "output.mp4");
		await writeFile(input, "video");
		const renderEffect = vi.fn(
			async ({ outputPath }: { outputPath: string }) => {
				await writeFile(outputPath, "rendered");
				return { inputFrames: 60, effectFrames: 45, outputFrames: 60 };
			}
		);

		try {
			const result = await handleEffectLabRender(
				{
					...baseOptions({
						command: "effect-lab-render",
						outputDir: directory,
					}),
					effect: "镜头推进",
					input,
					output,
					effectAdjustments: ["effects_adjust_intensity=0.8"],
				},
				() => undefined,
				dependencies({
					renderEffect:
						renderEffect as EffectLabHandlerDependencies["renderEffect"],
				})
			);

			expect(result).toMatchObject({ success: true, outputPath: output });
			expect(await readFile(output, "utf8")).toBe("rendered");
			expect(renderEffect).toHaveBeenCalledWith(
				expect.objectContaining({
					width: 640,
					height: 360,
					frameRate: 30,
					adjustValues: [{ key: "effects_adjust_intensity", value: 0.8 }],
					definition: expect.objectContaining({
						packagePath: "/managed/101",
					}),
				})
			);
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});
});
