import { createHash } from "node:crypto";
import {
	mkdir,
	mkdtemp,
	rename,
	rm,
	symlink,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createVideoSkeletonResolver } from "../beauty-lab/beauty-lab-video-models";
import { managedFeaturePath } from "../model-manager/paths";

vi.mock("../model-manager/registry.json", () => ({
	default: {
		assets: [],
		models: Array.from({ length: 26 }, (_, index) => ({
			id: String(index),
			member: `body-v1-v3/runtime/body-portable/${index}.onnx`,
			bytes: 1,
			sha256: createHash("sha256")
				.update(Buffer.from([index]))
				.digest("hex"),
		})),
	},
}));

describe("warm video skeleton selection", () => {
	let cache: string;
	let environment: NodeJS.ProcessEnv;
	let root: string;
	const input = { engineSha256: "a".repeat(64) };
	beforeEach(async () => {
		cache = await mkdtemp(path.join(tmpdir(), "qcut-video-skeleton-"));
		environment = {
			QCUT_MODEL_CACHE: cache,
			QCUT_BODY_VIDEO_SKELETON_ROOT: "untrusted",
		};
		root = managedFeaturePath({ feature: "body-photo", environment });
	});
	afterEach(async () => {
		await rm(cache, { recursive: true, force: true });
	});
	async function install() {
		await mkdir(root, { recursive: true });
		await Promise.all(
			Array.from({ length: 26 }, (_, i) =>
				writeFile(path.join(root, `${i}.onnx`), Buffer.from([i]))
			)
		);
	}
	it("picks up an offline installation without restarting and separates the two histories", async () => {
		const resolve = createVideoSkeletonResolver({ environment });
		const legacy = await resolve(input);
		expect(legacy.managedSkeleton).toBe(false);
		await install();
		const managed = await resolve(input);
		expect(managed.managedSkeleton).toBe(true);
		expect(managed.engineSha256).not.toEqual(legacy.engineSha256);
		expect(await resolve(input)).toEqual(managed);
		await rename(root, root + "-removed");
		expect(await resolve(input)).toEqual(legacy);
	});
	it("rejects a substituted graph of the same size and rechecks repairs", async () => {
		const resolve = createVideoSkeletonResolver({ environment });
		await install();
		const installed = await resolve(input);
		const file = path.join(root, "25.onnx");
		const replacement = path.join(cache, "bad.onnx");
		await writeFile(replacement, Buffer.from([0]));
		await rename(replacement, file);
		await expect(resolve(input)).rejects.toThrow(/damaged/);
		await writeFile(file, Buffer.from([25]));
		expect(await resolve(input)).toEqual(installed);
		await rm(file);
		await expect(resolve(input)).rejects.toThrow();
	});
	it("keeps explicit CPU choices independent of a broken installation", async () => {
		await mkdir(root, { recursive: true });
		const resolve = createVideoSkeletonResolver({ environment });
		environment.QCUT_BODY_SKELETON_BACKEND = "numpy";
		const legacy = await resolve(input);
		environment.QCUT_BODY_SKELETON_BACKEND = "onnx-exact";
		const dynamic = await resolve(input);
		expect(dynamic.managedSkeleton).toBe(false);
		expect(legacy.managedSkeleton).toBe(false);
		expect(dynamic.engineSha256).not.toEqual(legacy.engineSha256);
		environment.QCUT_BODY_SKELETON_BACKEND = "unknown";
		await expect(resolve(input)).rejects.toThrow(/backend/);
	});
	it("rejects linked pack directories", async () => {
		await install();
		await rename(root, root + "-original");
		await symlink(root + "-original", root, "junction");
		await expect(
			createVideoSkeletonResolver({ environment })(input)
		).rejects.toThrow(/directory/);
	});
});
