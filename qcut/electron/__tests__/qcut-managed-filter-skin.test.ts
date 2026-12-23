import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
	truncateSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import payload from "../beauty-lab-runtime-payload.json" with { type: "json" };
import { beautyRuntimeParent } from "../model-manager/beauty-runtime-paths.js";
import { artifactName } from "../model-manager/cache.js";
import { managedFeaturePath } from "../model-manager/paths.js";
import { packEntries } from "../model-manager/manager.js";
import { HYBRID_DUAL_PROFILES } from "../qcut-independent-filter/graph-profiles-dual.js";
import { listIndependentFilters } from "../qcut-independent-filter/lut-catalog.js";
import { filterSkinProvider } from "../qcut-independent-filter/skin-provider.js";

let cache: string;
let root: string;
let python: string;
const backend = "QCUT_FILTER_SKIN_BACKEND";
const core = "qcut-coreml-skin-v1";
const environment = () => ({ QCUT_MODEL_CACHE: cache });
const resolveDefault = () =>
	filterSkinProvider({ environment: environment(), platform: "darwin" });

function activate() {
	const parent = beautyRuntimeParent({ environment: environment() });
	const name = "runtime-00000000-0000-4000-8000-000000000000";
	root = join(parent, name);
	python = join(root, ".venv/bin/python");
	mkdirSync(dirname(python), { recursive: true });
	writeFileSync(python, "", { mode: 0o700 });
	mkdirSync(join(root, "research"));
	for (const { path, bytes } of payload.files) {
		if (!path.startsWith("research/skin-")) continue;
		const file = join(root, path);
		writeFileSync(file, "");
		truncateSync(file, bytes);
	}
	symlinkSync(name, join(parent, "active"), "dir");
}
function installFilterShapes() {
	const folder = managedFeaturePath({
		feature: "filter-v51",
		environment: environment(),
	});
	mkdirSync(folder, { recursive: true });
	for (const entry of packEntries({ feature: "filter-v51" })) {
		const file = join(folder, artifactName({ entry }));
		writeFileSync(file, "");
		truncateSync(file, entry.bytes);
	}
	return folder;
}

beforeEach(() => {
	cache = mkdtempSync(join(tmpdir(), "managed-filter-"));
	vi.stubEnv("QCUT_MODEL_CACHE", cache);
	for (const key of [
		backend,
		"QCUT_INDEPENDENT_BEAUTY_PYTHON",
		"QCUT_INDEPENDENT_BEAUTY_RUNTIME",
		"QCUT_FILTER_V50_ROOT",
	])
		vi.stubEnv(key, undefined);
});
afterEach(() => {
	vi.unstubAllEnvs();
	rmSync(cache, { recursive: true, force: true });
});

describe("managed filter masks", () => {
	it("pins the ten extra shapes without adding duplicate beauty models", () => {
		const entries = packEntries({ feature: "filter-v51" });
		const existing = new Set(payload.files.map(({ path }) => path));
		expect(entries).toHaveLength(10);
		const paths = entries.map(({ member }) => member.slice("beauty/".length));
		expect(new Set(paths).size).toBe(10);
		for (const file of paths) {
			expect(existing.has(file)).toBe(false);
			expect(file).toMatch(/^research\/skin-mask-integer-\d+x\d+\.onnx$/);
		}
	});
	it.skipIf(process.platform === "win32")(
		"requires usable v5.1 assets and executable Python without falling back to a native session",
		() => {
			expect(resolveDefault()).toBeUndefined();
			activate();
			expect(resolveDefault()).toBeUndefined();
			expect(
				filterSkinProvider({
					environment: { ...environment(), [backend]: "independent-coreml" },
				})
			).toBe(core);
			const folder = installFilterShapes();
			expect(resolveDefault()).toBe(core);
			const landscape = join(folder, "skin-mask-integer-176x128.onnx");
			const ultrawide = join(folder, "skin-mask-integer-256x128.onnx");
			truncateSync(landscape, 1);
			expect(resolveDefault()).toBeUndefined();
			rmSync(landscape);
			symlinkSync(ultrawide, landscape);
			expect(resolveDefault()).toBeUndefined();
			rmSync(landscape);
			installFilterShapes();
			expect(resolveDefault()).toBe(core);
			expect(
				filterSkinProvider({ environment: environment(), platform: "linux" })
			).toBeUndefined();
			expect(
				filterSkinProvider({
					environment: { ...environment(), [backend]: "jianying-local" },
				})
			).toBe("jianying-local-skin-v1");
			expect(
				filterSkinProvider({
					environment: { ...environment(), [backend]: "independent" },
				})
			).toBe("qcut-onnx-skin-v1");
			chmodSync(python, 0o600);
			expect(resolveDefault()).toBeUndefined();
			chmodSync(python, 0o700);
			expect(resolveDefault()).toBe(core);
			truncateSync(join(root, "research/skin-seg-224x128.onnx"), 1);
			expect(resolveDefault()).toBeUndefined();
		}
	);
	it.skipIf(process.platform !== "darwin")(
		"activates and withdraws the managed catalog in the same process",
		async () => {
			const cards = HYBRID_DUAL_PROFILES.filter(
				({ dualLut }) => !dualLut?.skinModel
			).map(({ title, resourceId, version }) => ({
				title,
				resourceId,
				version,
				categories: [],
				implementation: "dual-lut" as const,
				available: true,
				cacheStatus: "cached" as const,
				verification: "unverified" as const,
				lutCount: 2,
				requirements: ["skin_seg"],
			}));
			const exporter = vi.fn(async () => ({ count: cards.length, cards }));
			const before = await listIndependentFilters({ exporter, refresh: true });
			expect(before.cards.some((card) => card.maskProvider)).toBe(false);
			activate();
			const stock = await listIndependentFilters({ exporter });
			expect(stock.cards.some((card) => card.maskProvider)).toBe(false);
			const folder = installFilterShapes();
			const ready = await listIndependentFilters({ exporter });
			expect(
				ready.cards.filter((card) => card.maskProvider === core)
			).toHaveLength(cards.length);
			expect(
				ready.cards.some(
					(card) => card.maskProvider === "jianying-local-skin-v1"
				)
			).toBe(false);
			rmSync(join(folder, "skin-mask-integer-256x128.onnx"));
			const after = await listIndependentFilters({ exporter });
			expect(after.cards.some((card) => card.maskProvider)).toBe(false);
			expect(exporter).toHaveBeenCalledTimes(3);
			installFilterShapes();
			rmSync(join(root, "research/skin-mask-integer-128x224.onnx"));
			expect(resolveDefault()).toBeUndefined();
		}
	);
});
