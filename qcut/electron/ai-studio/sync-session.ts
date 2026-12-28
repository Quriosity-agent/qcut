import { randomUUID } from "node:crypto";
import {
	mkdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { runWzrdJson } from "../native-pipeline/editor/studio-wzrd.js";
import type {
	StudioCanvas,
	StudioSyncRequest,
	StudioSyncState,
} from "./contract.js";
import {
	isCloudProjectId,
	isLocalProjectId,
	parseSyncRequest,
} from "./control.js";
import {
	type Acknowledge,
	importMirror,
	prepareMirror,
} from "./sync-library.js";

interface SyncOptions {
	root: () => string;
	settings: string;
	acknowledge: Acknowledge;
	publish: (state: StudioSyncState) => void;
	run?: typeof runWzrdJson;
}

function errorCode(error: unknown): NonNullable<StudioSyncState["error"]> {
	switch ((error as { code?: unknown })?.code) {
		case "ENOENT":
		case 2:
			return "install";
		case 3:
			return "login";
		case 6:
			return "access";
		default:
			return "sync";
	}
}

export async function listCanvases(): Promise<StudioCanvas[]> {
	try {
		const rows = await runWzrdJson({
			args: ["project", "list", "--limit", "100"],
			signal: AbortSignal.timeout(20_000),
		});
		return rows.flatMap(({ id, title }) =>
			isCloudProjectId(id) && typeof title === "string" ? [{ id, title }] : []
		);
	} catch (error) {
		throw new Error(errorCode(error));
	}
}

function initial({ projectId }: { projectId: string }): StudioSyncState {
	return { projectId, autoSync: false, status: "unbound" };
}

// Preferences live outside shareable project folders. Opening someone else's
// project must not turn on a download with this machine's CLI credentials.
function persist({
	settings,
	state,
}: {
	settings: string;
	state: StudioSyncState;
}) {
	const { projectId, cloudProjectId, autoSync } = state;
	const file = join(settings, projectId + ".json");
	if (!cloudProjectId) {
		rmSync(file, { force: true });
		return;
	}
	mkdirSync(settings, { recursive: true, mode: 0o700 });
	const temp = file + "." + randomUUID();
	try {
		writeFileSync(
			temp,
			JSON.stringify({ projectId, cloudProjectId, autoSync }),
			{ flag: "wx", mode: 0o600 }
		);
		renameSync(temp, file);
	} finally {
		rmSync(temp, { force: true });
	}
}

export function createStudioSync({
	root,
	settings,
	acknowledge,
	publish,
	run = runWzrdJson,
}: SyncOptions) {
	let current: StudioSyncState | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let pending: { controller: AbortController; verify: boolean } | undefined;
	let tail = Promise.resolve();
	let cache = new Map<string, number>();

	function stop() {
		clearTimeout(timer);
		pending?.controller.abort();
		pending = undefined;
	}

	function update(next: StudioSyncState) {
		current = next;
		publish(next);
		return next;
	}

	function start({
		state,
		verify = false,
	}: {
		state: StudioSyncState;
		verify?: boolean;
	}) {
		if (pending && (!verify || pending.verify)) return state;
		const { projectId, cloudProjectId } = state;
		if (!cloudProjectId) throw new Error("Bind a cloud canvas first");
		clearTimeout(timer);
		// Queue one verification behind an active pull. Both must stop together
		// on project changes, but only the newest pass can publish results.
		const pass = {
			controller: pending?.controller ?? new AbortController(),
			verify,
		};
		const { signal } = pass.controller;
		pending = pass;
		const mirror = { root: root(), projectId, cloudProjectId };
		const active = update({
			...state,
			syncId: randomUUID(),
			status: "syncing",
			error: undefined,
		});
		// Wait for an interrupted import to settle before running another pass.
		tail = tail.then(async () => {
			if (signal.aborted || pending !== pass) return;
			let next: StudioSyncState;
			let local = true;
			try {
				const { directory } = await prepareMirror(mirror);
				if (signal.aborted || pending !== pass) return;
				local = false;
				const [result, extra] = await run({
					args: [
						"project",
						"sync",
						"--project",
						cloudProjectId,
						"--out",
						directory,
						...(verify ? ["--verify"] : []),
					],
					signal,
				});
				if (signal.aborted || pending !== pass) return;
				if (
					extra ||
					result?.event !== "sync" ||
					result.projectId !== cloudProjectId ||
					result.directory !== directory ||
					result.dryRun !== false ||
					typeof result.downloaded !== "number" ||
					typeof result.revision !== "number" ||
					!Array.isArray(result.issues)
				)
					throw new Error("Invalid sync response");
				local = true;
				const library = await importMirror({
					mirror,
					acknowledge,
					signal,
					cache,
				});
				const issues = result.issues.length + library.issues;
				next = {
					...active,
					...library,
					issues,
					revision: result.revision,
					downloaded: result.downloaded,
					lastSync: new Date().toISOString(),
					status: issues ? "partial" : active.autoSync ? "ready" : "paused",
				};
			} catch (error) {
				next = {
					...active,
					status: "error",
					error: local ? "storage" : errorCode(error),
				};
			}
			if (signal.aborted || pending !== pass) return;
			pending = undefined;
			update(next);
			if (next.autoSync) {
				timer = setTimeout(() => start({ state: next }), 60_000);
			}
		});
		return active;
	}

	function select(projectId: string | null) {
		if (projectId === current?.projectId) return;
		stop();
		cache = new Map();
		current = undefined;
		if (!isLocalProjectId(projectId)) return;
		const empty = initial({ projectId });
		try {
			const saved = JSON.parse(
				readFileSync(join(settings, projectId + ".json"), "utf8")
			);
			if (
				saved?.projectId !== projectId ||
				!isCloudProjectId(saved.cloudProjectId) ||
				typeof saved.autoSync !== "boolean"
			)
				throw new Error("Invalid binding");
			const state = {
				...empty,
				cloudProjectId: saved.cloudProjectId,
				autoSync: saved.autoSync,
			};
			if (state.autoSync) start({ state });
			else update({ ...state, status: "paused" });
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === "ENOENT") update(empty);
			else update({ ...empty, status: "error", error: "storage" });
		}
	}

	function sync(request: StudioSyncRequest) {
		const { projectId, cloudProjectId, action } = parseSyncRequest(request);
		if (!current || projectId !== current.projectId)
			throw new Error("Open the requested local QCut project first");
		if (
			cloudProjectId &&
			current.cloudProjectId &&
			current.cloudProjectId !== cloudProjectId
		)
			throw new Error("Canvas mismatch. Unbind before switching canvases.");
		if (action === "status") return current;
		if (action === "unbind") {
			const empty = initial({ projectId });
			persist({ settings, state: empty });
			stop();
			cache.clear();
			return update(empty);
		}
		if (!current.cloudProjectId && action !== "bind")
			throw new Error("Bind a cloud canvas first");
		if (action === "now") return start({ state: current, verify: true });
		const autoSync = action !== "pause";
		if (current.autoSync === autoSync && (autoSync || !pending)) return current;
		const state = {
			...current,
			cloudProjectId: current.cloudProjectId ?? cloudProjectId,
			autoSync,
		};
		persist({ settings, state });
		stop();
		return autoSync
			? start({ state })
			: update({
					...state,
					syncId: state.status === "ready" ? state.syncId : undefined,
					status: "paused",
					error: undefined,
				});
	}

	return { select, sync };
}
