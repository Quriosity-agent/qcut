/**
 * `POST /api/claude/export/:projectId/start` and what a clip shows that the
 * native export has no way to draw: the export goes to the renderer, and the
 * reason names what the native file would have been missing.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { tmpdir } from "node:os";

vi.mock("electron", () => ({
	app: {
		getPath: vi.fn(() => tmpdir()),
		getVersion: vi.fn(() => "0.0.1-test"),
		isPackaged: false,
	},
	ipcMain: {
		handle: vi.fn(),
		on: vi.fn(),
		once: vi.fn(),
		removeListener: vi.fn(),
	},
	BrowserWindow: {
		getAllWindows: vi.fn(() => []),
	},
}));

vi.mock("../claude/handlers/claude-export-handler.js", async (original) => ({
	...(await original<Record<string, unknown>>()),
	startExportJob: vi.fn(async () => ({
		jobId: "native-job",
		status: "queued",
	})),
	startRendererExportJob: vi.fn(async () => ({
		jobId: "renderer-job",
		status: "queued",
	})),
}));

vi.mock("../claude/handlers/claude-media-handler.js", async (original) => ({
	...(await original<Record<string, unknown>>()),
	listMediaFiles: vi.fn(async () => []),
}));

import {
	startExportJob,
	startRendererExportJob,
} from "../claude/handlers/claude-export-handler.js";
import {
	registerSharedRoutes,
	type WindowAccessor,
} from "../claude/http/claude-http-shared-routes";
import type { Router } from "../claude/utils/http-router";
import type { ClaudeTimeline } from "../types/claude-api";

type RouteHandler = (req: {
	params: Record<string, string>;
	query: Record<string, string>;
	body?: unknown;
}) => Promise<unknown>;

const PROJECT = "project-a";

/** Starts an export of a timeline holding `tracks` and returns what the route answered. */
async function startExport(tracks: unknown[]): Promise<unknown> {
	const timeline = {
		name: "Clip settings",
		duration: 3,
		width: 1920,
		height: 1080,
		fps: 30,
		projectId: PROJECT,
		tracks,
	} as unknown as ClaudeTimeline;
	const accessor = new Proxy({} as WindowAccessor, {
		get(_target, property) {
			if (property === "requestTimeline") return async () => timeline;
			if (property === "requestStateSnapshot") {
				return async () => ({
					version: 1,
					timestamp: Date.now(),
					state: { media: { items: [] } },
				});
			}
			if (property === "getAppVersion") return () => "0.0.1-test";
			if (property === "getWindow") {
				return () => ({ webContents: { send: () => {} } });
			}
			return vi.fn(async () => ({}));
		},
	});
	let handler: RouteHandler | undefined;
	const record = (method: string) => (path: string, route: RouteHandler) => {
		if (method === "POST" && path === "/api/claude/export/:projectId/start") {
			handler = route;
		}
	};
	registerSharedRoutes(
		{
			get: record("GET"),
			post: record("POST"),
			patch: record("PATCH"),
			delete: record("DELETE"),
			handle: () => {},
		} as unknown as Router,
		accessor
	);
	if (!handler) throw new Error("The export start route was not registered");
	return handler({ params: { projectId: PROJECT }, query: {}, body: {} });
}

const clip = (settings: Record<string, unknown> = {}) => ({
	id: "clip-1",
	trackIndex: 0,
	type: "media",
	sourceId: "media-1",
	startTime: 0,
	endTime: 3,
	duration: 3,
	...settings,
});

const mainTrack = (element: Record<string, unknown>) => ({
	id: "main",
	index: 0,
	name: "Main",
	type: "media",
	elements: [element],
});

/** The reasons the renderer export was started with. */
function rendererReasons(): string[] {
	return vi.mocked(startRendererExportJob).mock.calls[0][0].reasons;
}

describe("export start and clip settings the native export does not draw", () => {
	beforeEach(() => {
		vi.mocked(startExportJob).mockClear();
		vi.mocked(startRendererExportJob).mockClear();
	});

	const fontAsset = {
		kind: "local-font",
		source: "jianying-cache",
		assetId: "sha256:" + "a".repeat(64),
		cssFamily: "QCutLocal_" + "a".repeat(20),
		familyName: "Test",
		fullName: "Test Regular",
		postscriptName: "Test-Regular",
	};
	const label = clip({ type: "text", content: "QCut", fontAsset });

	it.each([
		{ fontAsset },
		{ style: { fontAsset } },
	])("renders visible private text from either timeline representation", async (settings) => {
		const text = clip({ type: "text", content: "QCut", ...settings });
		await expect(
			startExport([{ ...mainTrack(text), type: "text" }])
		).resolves.toMatchObject({ jobId: "renderer-job" });
		expect(startExportJob).not.toHaveBeenCalled();
		expect(
			vi.mocked(startRendererExportJob).mock.calls[0][0].preferFontCanvas
		).toBe(true);
		expect(rendererReasons()).toEqual([
			"Font Lab text using private local fonts",
		]);
	});

	it("keeps renderer engine selection for a private title over a masked clip", async () => {
		await startExport([
			{ ...mainTrack(label), id: "title", type: "text" },
			mainTrack(clip({ rendererOnlyVisuals: ["mask"] })),
		]);
		expect(rendererReasons()).toContain(
			"Font Lab text using private local fonts"
		);
		expect(rendererReasons().some((reason) => reason.includes("mask"))).toBe(
			true
		);
		expect(
			vi.mocked(startRendererExportJob).mock.calls[0][0].preferFontCanvas
		).toBeFalsy();
	});

	it.each([
		{ ...mainTrack(label), hidden: true },
		mainTrack({ ...label, hidden: true }),
		mainTrack({ ...label, endTime: 0 }),
		mainTrack({ ...label, content: "  " }),
		mainTrack({ ...label, fontAsset: undefined }),
		mainTrack({ ...label, fontAsset: { kind: "system" } }),
		mainTrack({ ...label, jianyingTextStyle: { id: "native" } }),
		mainTrack({ ...label, type: "media" }),
	])("keeps native routing when no visible private font needs it", async (track) => {
		await expect(
			startExport([mainTrack(clip({})), track])
		).resolves.toMatchObject({ jobId: "native-job" });
		expect(startRendererExportJob).not.toHaveBeenCalled();
	});

	it("exports a clip it can draw in full natively", async () => {
		await expect(
			startExport([
				mainTrack(
					clip({
						x: 100,
						opacity: 0.5,
						flipHorizontal: true,
						crop: { top: 0.2, right: 0, bottom: 0, left: 0 },
					})
				),
			])
		).resolves.toMatchObject({ jobId: "native-job" });
		expect(startRendererExportJob).not.toHaveBeenCalled();
	});

	it("sends a clip with a setting the snapshot has no field for to the renderer, by name", async () => {
		await expect(
			startExport([
				mainTrack(clip({ rendererOnlyVisuals: ["mask", "chroma key"] })),
			])
		).resolves.toMatchObject({ jobId: "renderer-job" });
		expect(startExportJob).not.toHaveBeenCalled();
		expect(rendererReasons()).toEqual([
			"clip settings the native export does not draw (mask, chroma key)",
		]);
	});

	it("sends a reversed clip and one with keyframes the joined picture leaves still to the renderer", async () => {
		await startExport([
			mainTrack(
				clip({
					reverse: true,
					keyframes: {
						scaleX: [
							{ id: "a", frame: 0, value: 1, easing: "linear" },
							{ id: "b", frame: 60, value: 2, easing: "linear" },
						],
					},
				})
			),
		]);
		expect(rendererReasons()).toEqual([
			"clip settings the native export does not draw (reverse, scale keyframes)",
		]);
	});

	it("sends an effect layer to the renderer", async () => {
		await startExport([
			{
				id: "effects",
				index: 0,
				name: "Effects",
				type: "effect",
				elements: [
					{
						id: "fx",
						trackIndex: 0,
						type: "effect",
						startTime: 0,
						endTime: 3,
						duration: 3,
					},
				],
			},
			{ ...mainTrack(clip()), index: 1 },
		]);
		expect(rendererReasons()).toEqual(["effect layers"]);
	});

	it("exports natively when the clip is on a hidden track", async () => {
		await expect(
			startExport([
				{ ...mainTrack(clip({ rendererOnlyVisuals: ["mask"] })), hidden: true },
				{ ...mainTrack(clip({ id: "clip-2" })), id: "second", index: 1 },
			])
		).resolves.toMatchObject({ jobId: "native-job" });
	});
});
