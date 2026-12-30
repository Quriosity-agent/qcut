import {
	mkdir,
	mkdtemp,
	readFile,
	readdir,
	rm,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { app } from "electron";
import { expect, it, onTestFinished, vi } from "vitest";
import { getJianyingTransitionPreview } from "../jianying-transition/preview-cache";
import { runPreviewProcess } from "../jianying-transition/preview-cache-shared";
import { renderDesktopTransition } from "../jianying-transition/render";

vi.mock("electron", () => ({
	app: { getAppPath: vi.fn(), getPath: vi.fn() },
}));
vi.mock("../ffmpeg/paths", () => ({ getFFmpegPath: () => "ffmpeg" }));
vi.mock("../jianying-transition/render", () => ({
	renderDesktopTransition: vi.fn(
		({ request }: { request: { outputPath: string } }) =>
			writeFile(request.outputPath, Buffer.alloc(2048))
	),
}));
vi.mock("../jianying-transition/preview-cache-shared", async (original) => ({
	...(await original<
		typeof import("../jianying-transition/preview-cache-shared")
	>()),
	runPreviewProcess: vi.fn(),
}));

it("stages archive images outside app.asar and cleans both failed and completed source jobs", async () => {
	const root = await mkdtemp(path.join(tmpdir(), "qcut-archive-"));
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	const archive = path.join(root, "app.asar");
	const cache = path.join(root, "Cache/jianying-transition-previews/v1");
	const images = path.join(archive, "apps/web/dist/images/filter-previews");
	vi.mocked(app.getAppPath).mockReturnValue(archive);
	vi.mocked(app.getPath).mockReturnValue(root);
	await mkdir(images, { recursive: true });
	const names = ["neon-city.webp", "cozy-cafe.webp"];
	await Promise.all(
		names.map((name) => writeFile(path.join(images, name), name))
	);
	const staged = new Set<string>();
	let failFirst = true;
	vi.mocked(runPreviewProcess).mockImplementation(async ({ args }) => {
		const source = args[args.indexOf("-i") + 1];
		const dest = args.at(-1);
		if (!dest) throw new Error("Missing output");
		expect(path.dirname(path.dirname(source))).toBe(cache);
		expect(path.dirname(dest)).toBe(path.dirname(source));
		const name = await readFile(source, "utf8");
		staged.add(name);
		await writeFile(dest, Buffer.alloc(2048));
		if (name === names[0] && failFirst) throw new Error("Encoder failed");
	});
	const render = () =>
		getJianyingTransitionPreview({
			request: { presetId: "jianying-local-6747979085894390279" },
		});
	await expect(render()).rejects.toThrow("Encoder failed");
	await expect
		.poll(() => readdir(cache))
		.toEqual([expect.stringMatching(/^source-v\d+-2\.mp4$/)]);
	expect(renderDesktopTransition).not.toHaveBeenCalled();
	failFirst = false;
	const first = await render();
	const cached = await render();
	expect(first.cached).toBe(false);
	expect(cached).toMatchObject({ cached: true, previewUrl: first.previewUrl });
	expect(staged).toEqual(new Set(names));
	expect(runPreviewProcess).toHaveBeenCalledTimes(3);
	expect(renderDesktopTransition).toHaveBeenCalledTimes(1);
	expect(
		(await readdir(cache)).filter((name) => !name.endsWith(".mp4"))
	).toEqual([]);
});
