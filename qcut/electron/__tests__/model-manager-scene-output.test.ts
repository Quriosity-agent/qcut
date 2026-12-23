// @vitest-environment node
import {
	link,
	mkdtemp,
	readFile,
	readdir,
	rm,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { publishSceneMask } from "../../scripts/model-manager/scene-mask-output";

vi.mock("node:fs/promises", async (importOriginal) => {
	const fs = await importOriginal<typeof import("node:fs/promises")>();
	return { ...fs, link: vi.fn(fs.link) };
});

let folder: string;
let output: string;
beforeEach(async () => {
	folder = await mkdtemp(path.join(tmpdir(), "scene-output-"));
	output = path.join(folder, "output.mkv");
});
afterEach(async () => {
	vi.clearAllMocks();
	await rm(folder, { force: true, recursive: true });
});

it.each([
	"ENOTSUP",
	"EPERM",
	"EOPNOTSUPP",
])("rejects unsupported links before setup and rendering (%s)", async (code) => {
	const produce = vi.fn();
	vi.mocked(link).mockRejectedValueOnce(
		Object.assign(new Error(code), { code })
	);
	await expect(
		publishSceneMask({
			output,
			replace: false,
			signal: new AbortController().signal,
			produce,
		})
	).rejects.toThrow("hard links");
	expect(produce).not.toHaveBeenCalled();
	const [source, destination] = vi.mocked(link).mock.calls[0];
	expect(path.dirname(String(source))).toBe(path.dirname(String(destination)));
	expect(path.dirname(path.dirname(String(source)))).toBe(folder);
	expect(await readdir(folder)).toEqual([]);
});

it("never replaces a competing output created during rendering", async () => {
	await expect(
		publishSceneMask({
			output,
			replace: false,
			signal: new AbortController().signal,
			async produce({ file }) {
				await writeFile(file, "render");
				await writeFile(output, "other");
			},
		})
	).rejects.toMatchObject({ code: "EEXIST" });
	expect(await readFile(output, "utf8")).toBe("other");
	expect(await readdir(folder)).toEqual(["output.mkv"]);
});

it.each([
	true,
	false,
])("publishes a verified render with replace=%s", async (replace) => {
	if (replace) await writeFile(output, "old");
	const count = await publishSceneMask({
		output,
		replace,
		signal: new AbortController().signal,
		async produce({ file }) {
			await writeFile(file, "render");
			return 3;
		},
	});
	expect(count).toBe(3);
	if (replace) expect(link).not.toHaveBeenCalled();
	expect(await readFile(output, "utf8")).toBe("render");
	expect(await readdir(folder)).toEqual(["output.mkv"]);
});

it("removes partials on cancellation without touching the destination", async () => {
	const controller = new AbortController();
	await expect(
		publishSceneMask({
			output,
			replace: false,
			signal: controller.signal,
			async produce({ file }) {
				await writeFile(file, "incomplete");
				controller.abort();
			},
		})
	).rejects.toMatchObject({ name: "AbortError" });
	expect(await readdir(folder)).toEqual([]);
});

it("preserves storage errors during preflight", async () => {
	const issue = Object.assign(new Error("no space"), { code: "ENOSPC" });
	vi.mocked(link).mockRejectedValueOnce(issue);
	const produce = vi.fn();
	await expect(
		publishSceneMask({
			output,
			replace: false,
			signal: new AbortController().signal,
			produce,
		})
	).rejects.toBe(issue);
	expect(produce).not.toHaveBeenCalled();
	expect(await readdir(folder)).toEqual([]);
});
