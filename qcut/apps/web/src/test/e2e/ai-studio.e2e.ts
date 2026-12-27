import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect } from "@playwright/test";
import { isolatedElectronTest as test } from "./helpers/isolated-electron-fixture";

function studioCli({
	apiPort,
	stateHome,
}: {
	apiPort: number;
	stateHome: string;
}) {
	return async (...args: string[]) => {
		const { stdout } = await promisify(execFile)(
			process.execPath,
			[
				"dist/electron/native-pipeline/cli/cli.js",
				"studio",
				...args,
				"--port",
				String(apiPort),
				"--json",
				"--flat",
			],
			{ env: { ...process.env, XDG_STATE_HOME: stateHome } }
		);
		return JSON.parse(stdout);
	};
}

test("a slow canvas stops before the bridge timeout and can be retried", async ({
	electronApp,
	apiPort,
	stateHome,
}) => {
	test.setTimeout(45_000);
	const cloudProjectId = "eb16ca08-6f4d-4249-bba7-703f52b1c12f";
	const studio = studioCli({ apiPort, stateHome });
	const page = await electronApp.firstWindow();
	await page.getByTestId("ai-studio-link").waitFor();
	await electronApp.evaluate(({ session }) => {
		let slow = true;
		session
			.fromPartition("persist:qcut-ai-studio")
			.protocol.handle("https", async (request) => {
				const path = new URL(request.url).pathname;
				if (slow && path.endsWith("/canvas")) {
					slow = false;
					// Commit the target URL but stall its bootstrap script.
					return new Response('<script src="/slow.js"></script>', {
						headers: { "Content-Type": "text/html" },
					});
				}
				if (path === "/slow.js") {
					await new Promise((resolve) => setTimeout(resolve, 28_000));
					return new Response("", {
						headers: { "Content-Type": "text/javascript" },
					});
				}
				return new Response("fixture");
			});
	});
	const open = () => studio("open", "--cloud-project-id", cloudProjectId);
	const failure = await open().then(
		() => "",
		(error) => `${error.stdout} ${error.stderr}`
	);
	expect(failure).toContain("AI Studio canvas load timed out");
	await expect
		.poll(() => studio("current"))
		.toMatchObject({ cloudProjectId: null, status: "failed" });
	await open();
	await expect
		.poll(() => studio("current"))
		.toMatchObject({ cloudProjectId, status: "ready" });
});

test("the built CLI opens a cloud project and stops targeting it on exit", async ({
	electronApp,
	apiPort,
	stateHome,
}) => {
	const cloudProjectId = "603df4c4-e13c-44f7-996a-26aa9d3f9c76";
	const page = await electronApp.firstWindow();
	await page.getByTestId("ai-studio-link").waitFor();
	await electronApp.evaluate(({ session }) => {
		session
			.fromPartition("persist:qcut-ai-studio")
			.protocol.handle("https", () => new Response("fixture"));
	});
	const studio = studioCli({ apiPort, stateHome });
	expect(await studio("current")).toMatchObject({
		visible: false,
		cloudProjectId: null,
	});
	await studio("open", "--cloud-project-id", cloudProjectId);
	await expect
		.poll(() => studio("current"))
		.toMatchObject({ visible: true, page: "canvas", cloudProjectId });
	const blocked = await electronApp.evaluate(async ({ webContents }, id) => {
		const guest = webContents
			.getAllWebContents()
			.find((item) => item.getURL().endsWith(`/projects/${id}/canvas`));
		if (!guest) throw new Error("Missing Studio canvas");
		const canceled = new Promise<boolean>((resolve) => {
			guest.once("will-navigate", (event) => resolve(event.defaultPrevented));
		});
		await guest.executeJavaScript('location.assign("https://example.org/")');
		return canceled;
	}, cloudProjectId);
	expect(blocked).toBe(true);
	await expect
		.poll(() => studio("current"))
		.toMatchObject({ status: "ready", page: "canvas", cloudProjectId });
	await page.getByTestId("ai-studio-projects").click();
	await expect
		.poll(() => studio("current"))
		.toMatchObject({ visible: false, cloudProjectId: null });
});

test("AI Studio isolates the guest, preserves work and downloads a result", async ({
	electronApp,
	page,
	stateHome,
}) => {
	const output = join(stateHome, "studio.txt");
	// Use an isolated HTTPS fixture, never a real account or generation request.
	await electronApp.evaluate(({ session }, path) => {
		const studio = session.fromPartition("persist:qcut-ai-studio");
		studio.protocol.handle(
			"https",
			() =>
				new Response(
					'<input id="draft"><a download="studio.txt" href="data:text/plain,local-result">Save</a>',
					{ headers: { "content-type": "text/html" } }
				)
		);
		studio.once("will-download", (_event, item) => item.setSavePath(path));
	}, output);

	const link = page.getByTestId("ai-studio-link");
	await link.click();
	const runInStudio = (code: string) =>
		electronApp.evaluate(({ webContents, session }, script) => {
			const studio = session.fromPartition("persist:qcut-ai-studio");
			const guest = webContents
				.getAllWebContents()
				.find(
					(item) =>
						item.session === studio && item.getURL().startsWith("https:")
				);
			// Chromium skips history entries created without user activation.
			return guest?.executeJavaScript(script, true);
		}, code);

	await expect
		.poll(() => runInStudio('!!document.querySelector("input")'))
		.toBe(true);
	expect(
		await runInStudio("[typeof window.electronAPI, typeof require]")
	).toEqual(["undefined", "undefined"]);
	expect(
		await runInStudio('window.open("https://example.org/") === null')
	).toBe(true);
	await electronApp.evaluate(({ BrowserWindow }) => {
		BrowserWindow.getAllWindows()[0].setContentSize(1000, 680);
	});
	const toolbar = await page.getByRole("navigation").boundingBox();
	await expect
		.poll(() => runInStudio("[window.innerWidth, window.innerHeight]"))
		.toEqual([1000, 680 - (toolbar?.height ?? 0)]);
	await runInStudio(`
		document.querySelector("input").value = "draft";
		history.pushState({}, "", "/projects/test/canvas");
		document.querySelector("a").click();
	`);
	await expect
		.poll(() => readFile(output, "utf8").catch(() => null))
		.toBe("local-result");
	await page.getByTestId("ai-studio-projects").click();
	await expect(link).toBeVisible();
	await link.click();
	await page.getByTestId("ai-studio-projects").waitFor();
	expect(await runInStudio('document.querySelector("input").value')).toBe(
		"draft"
	);
	await page.getByRole("button", { name: /^(Back|后退)$/ }).click();
	await expect.poll(() => runInStudio("location.pathname")).toBe("/home");
	await page.getByRole("button", { name: /^(Forward|前进)$/ }).click();
	await expect
		.poll(() => runInStudio("location.pathname"))
		.toBe("/projects/test/canvas");
});

test("AI Studio can recover from a failed load without restarting QCut", async ({
	electronApp,
	page,
}) => {
	await electronApp.evaluate(({ session }) => {
		let offline = true;
		session
			.fromPartition("persist:qcut-ai-studio")
			.protocol.handle("https", () => {
				if (!offline) return new Response("ready");
				offline = false;
				return Response.error();
			});
	});
	await page.getByTestId("ai-studio-link").click();
	await expect(page.getByRole("alert")).toBeVisible();
	await page.getByRole("button", { name: /^(Try again|重试)$/ }).click();
	await expect(page.getByRole("alert")).toBeHidden();
	await expect
		.poll(() =>
			electronApp.evaluate(({ webContents }) => {
				const studio = webContents
					.getAllWebContents()
					.find((item) =>
						item.getURL().startsWith("https://wzrdagentstudio-qcut.vercel.app/")
					);
				return studio?.executeJavaScript("document.body?.innerText");
			})
		)
		.toBe("ready");
});
