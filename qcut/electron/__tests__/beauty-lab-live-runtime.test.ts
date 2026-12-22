import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { BEAUTY_LAB_INDEPENDENT_PROVIDER } from "../beauty-lab/beauty-lab-independent-contract";
import { createLiveBeautyProvider } from "../beauty-lab/beauty-lab-live-runtime";
import {
	beautyExecutionPaths,
	beautyRuntimeParent,
} from "../model-manager/beauty-runtime-paths";

type Provider = ReturnType<typeof createLiveBeautyProvider>;
const renderRequest = { request: { requestId: "frame-1" } };
const frame = {
	provider: BEAUTY_LAB_INDEPENDENT_PROVIDER,
	requestId: "frame-1",
	sourceKey: "clip",
	width: 1,
	height: 1,
	rgba: new Uint8Array([12, 34, 56, 255]),
	png: new Uint8Array(),
	inputSha256: "",
	outputSha256: "",
	report: {},
} as const;

function worker({ name }: { name: string }) {
	const status = {
		provider: BEAUTY_LAB_INDEPENDENT_PROVIDER,
		available: true,
		message: name,
		controls: [],
		makeupCards: [],
		manualBodyTools: [],
		bodyVideo: true,
	};
	return {
		inspect: vi.fn<Provider["inspect"]>().mockResolvedValue(status),
		inspectProfile: vi.fn<Provider["inspectProfile"]>().mockResolvedValue({
			available: false,
			message: name,
		}),
		render: vi.fn<Provider["render"]>().mockResolvedValue(frame),
		cancel: vi.fn<Provider["cancel"]>().mockReturnValue({ cancelled: false }),
		dispose: vi.fn<Provider["dispose"]>().mockResolvedValue(undefined),
	};
}

function gate() {
	let release = () => {};
	const done = new Promise<void>((resolve) => {
		release = resolve;
	});
	return { done, release };
}

function setup() {
	const paths = { runtimeRoot: "old", python: "python" };
	const old = worker({ name: "old" });
	const next = worker({ name: "new" });
	const create = vi.fn().mockReturnValueOnce(old).mockReturnValueOnce(next);
	const live = createLiveBeautyProvider({
		resolve: () => ({ ...paths }),
		create,
	});
	return { paths, old, next, create, live };
}

describe("live beauty runtime", () => {
	it("keeps the old worker until both its frame and inspection complete", async () => {
		const { paths, old, next, create, live } = setup();
		const rendering = gate();
		const checking = gate();
		old.render.mockImplementationOnce(async () => {
			await rendering.done;
			return frame;
		});
		old.inspectProfile.mockImplementationOnce(async () => {
			await checking.done;
			return { available: false, message: "before install" };
		});
		const pending = live.render(renderRequest);
		const inspection = live.inspectProfile();
		expect(create).toHaveBeenCalledOnce();
		paths.runtimeRoot = "new";
		const options = {
			includeProfiles: false,
			signal: new AbortController().signal,
		};
		await expect(live.inspect(options)).resolves.toMatchObject({
			message: "new",
		});
		expect(next.inspect).toHaveBeenCalledWith(options);
		expect(create).toHaveBeenCalledTimes(2);
		expect(old.dispose).not.toHaveBeenCalled();
		rendering.release();
		await expect(pending).resolves.toBe(frame);
		expect(old.dispose).not.toHaveBeenCalled();
		checking.release();
		await expect(inspection).resolves.toMatchObject({
			message: "before install",
		});
		expect(old.dispose).toHaveBeenCalledOnce();
		await live.render(renderRequest);
		expect(next.render).toHaveBeenCalledWith(renderRequest);
		expect(next.dispose).not.toHaveBeenCalled();
		await live.dispose();
		expect(old.dispose).toHaveBeenCalledOnce();
		expect(next.dispose).toHaveBeenCalledOnce();
	});

	it("routes cancellation across generations and releases failed renders", async () => {
		const { paths, old, next, live } = setup();
		const rendering = gate();
		old.render.mockImplementationOnce(async () => {
			await rendering.done;
			throw new Error("cancelled old frame");
		});
		const pending = live.render(renderRequest);
		paths.python = "replacement-python";
		await live.inspect();
		old.cancel.mockReturnValueOnce({ cancelled: true });
		expect(live.cancel(renderRequest)).toEqual({ cancelled: true });
		expect(old.cancel).toHaveBeenCalledWith(renderRequest);
		expect(next.cancel).not.toHaveBeenCalled();
		const current = { request: { requestId: "new-frame" } };
		next.cancel.mockReturnValueOnce({ cancelled: true });
		expect(live.cancel(current)).toEqual({ cancelled: true });
		expect(next.cancel).toHaveBeenCalledWith(current);
		rendering.release();
		await expect(pending).rejects.toThrow("cancelled old frame");
		expect(old.dispose).toHaveBeenCalledOnce();
		expect(live.cancel(renderRequest)).toEqual({ cancelled: false });
		expect(old.cancel).toHaveBeenCalledTimes(2);
		await live.dispose();
	});

	it("disposes all active generations once and refuses to reopen", async () => {
		const { paths, old, next, live, create } = setup();
		const checking = gate();
		old.inspect.mockImplementationOnce(async () => {
			await checking.done;
			throw new Error("interrupted inspection");
		});
		const pending = live.inspect();
		paths.runtimeRoot = "new";
		await live.inspectProfile();
		await live.dispose();
		checking.release();
		await expect(pending).rejects.toThrow("interrupted inspection");
		await live.dispose();
		expect(old.dispose).toHaveBeenCalledOnce();
		expect(next.dispose).toHaveBeenCalledOnce();
		await expect(live.inspect()).rejects.toThrow("disposed");
		await expect(live.inspectProfile()).rejects.toThrow("disposed");
		await expect(live.render(renderRequest)).rejects.toThrow("disposed");
		expect(live.cancel(renderRequest)).toEqual({ cancelled: false });
		expect(create).toHaveBeenCalledTimes(2);
	});
});

describe("beauty execution paths", () => {
	const defaults = { defaultRuntime: "legacy", defaultPython: "legacy-python" };
	it.each([
		{
			root: "external",
			python: "external-python",
			expectedRoot: "external",
			expectedPython: "external-python",
		},
		{
			root: "external",
			python: undefined,
			expectedRoot: "external",
			expectedPython: "legacy-python",
		},
		{
			root: undefined,
			python: "external-python",
			expectedRoot: "legacy",
			expectedPython: "external-python",
		},
	])("honors explicit runtime $root and Python $python before probing the cache", ({
		root,
		python,
		expectedRoot,
		expectedPython,
	}) => {
		expect(
			beautyExecutionPaths({
				...defaults,
				environment: {
					QCUT_MODEL_CACHE: "invalid-relative-cache",
					QCUT_INDEPENDENT_BEAUTY_RUNTIME: root,
					QCUT_INDEPENDENT_BEAUTY_PYTHON: python,
				},
			})
		).toEqual({ runtimeRoot: expectedRoot, python: expectedPython });
	});

	it("derives Python from an explicit runtime when no interpreter default is supplied", () => {
		expect(
			beautyExecutionPaths({
				defaultRuntime: "legacy",
				environment: {
					QCUT_INDEPENDENT_BEAUTY_RUNTIME: "external",
				},
			})
		).toEqual({
			runtimeRoot: "external",
			python: path.join("external", ".venv/bin/python"),
		});
	});

	it.skipIf(process.platform === "win32")(
		"switches from defaults to the published directory and rejects an escaping active link",
		() => {
			const cache = mkdtempSync(path.join(tmpdir(), "qcut-live-runtime-"));
			try {
				const environment = { QCUT_MODEL_CACHE: cache };
				const resolve = () =>
					beautyExecutionPaths({ ...defaults, environment });
				expect(resolve()).toEqual({
					runtimeRoot: "legacy",
					python: "legacy-python",
				});
				const parent = beautyRuntimeParent({ environment });
				const active = path.join(parent, "active");
				const name = "runtime-" + randomUUID();
				const root = path.join(parent, name);
				mkdirSync(root, { recursive: true });
				symlinkSync(name, active, "dir");
				expect(resolve()).toEqual({
					runtimeRoot: root,
					python: path.join(root, ".venv/bin/python"),
				});
				rmSync(active);
				symlinkSync("../" + name, active, "dir");
				expect(resolve).toThrow(/invalid active/i);
			} finally {
				rmSync(cache, { recursive: true, force: true });
			}
		}
	);
});
