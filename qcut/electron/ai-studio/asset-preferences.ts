import { randomUUID } from "node:crypto";
import {
	lstatSync,
	mkdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { AssetPreference } from "./asset-groups.js";
import { isNodeId } from "./asset-request.js";
import { isCloudProjectId, isLocalProjectId } from "./control.js";

interface PreferenceScope {
	settings: string;
	projectId: string;
	cloudProjectId: string;
}

// A full file of the longest possible node IDs stays below the size limit, so
// a write can never produce a file that the next read refuses.
const MAX_RECORDS = 2000;
const MAX_BYTES = 4 * 1024 * 1024;

function locate({ settings, projectId, cloudProjectId }: PreferenceScope) {
	if (!isLocalProjectId(projectId) || !isCloudProjectId(cloudProjectId))
		throw new Error("Invalid Studio binding");
	const cloudId = cloudProjectId.toLowerCase();
	const directory = join(settings, "selections");
	return {
		cloudId,
		directory,
		file: join(directory, `${projectId}.${cloudId}.json`),
	};
}

function requireDirectory({ directory }: { directory: string }) {
	if (!lstatSync(directory).isDirectory())
		throw new Error("Invalid Studio preferences folder");
}

function parsePreference(value: unknown): AssetPreference | null {
	const { assetId, sha256 } = (value ?? {}) as Partial<AssetPreference>;
	if (
		!isCloudProjectId(assetId) ||
		typeof sha256 !== "string" ||
		!/^[a-f\d]{64}$/.test(sha256)
	)
		return null;
	return { assetId: assetId.toLowerCase(), sha256 };
}

function readText({ directory, file }: { directory: string; file: string }) {
	try {
		requireDirectory({ directory });
		const stat = lstatSync(file);
		if (!stat.isFile() || stat.size > MAX_BYTES)
			throw new Error("Invalid Studio preferences file");
		return readFileSync(file, "utf8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
		throw error;
	}
}

function parseJson({ text }: { text: string }): unknown {
	try {
		return JSON.parse(text);
	} catch {
		// The parser's message quotes the file, so it must not travel further.
		return null;
	}
}

/** Saved choices by node ID, oldest first. */
export function readPreferences(
	scope: PreferenceScope
): Map<string, AssetPreference> {
	const { cloudId, directory, file } = locate(scope);
	const preferences = new Map<string, AssetPreference>();
	const text = readText({ directory, file });
	if (text === null) return preferences;
	const saved = parseJson({ text }) as {
		projectId?: unknown;
		cloudProjectId?: unknown;
		selections?: unknown;
	} | null;
	if (
		saved?.projectId !== scope.projectId ||
		saved.cloudProjectId !== cloudId ||
		!Array.isArray(saved.selections)
	)
		return preferences;
	for (const record of saved.selections as unknown[]) {
		const nodeId = (record as { nodeId?: unknown } | null)?.nodeId;
		const preference = parsePreference(record);
		if (isNodeId(nodeId) && preference) preferences.set(nodeId, preference);
	}
	return preferences;
}

/** Saves one choice. Past the record limit, the oldest choices are dropped. */
export function writePreference({
	nodeId,
	preference,
	...scope
}: PreferenceScope & { nodeId: string; preference: AssetPreference }): void {
	const { cloudId, directory, file } = locate(scope);
	const valid = parsePreference(preference);
	if (!isNodeId(nodeId) || !valid) throw new Error("Invalid Studio selection");
	const preferences = readPreferences(scope);
	// Reinsert so that the choice being written is always the newest.
	preferences.delete(nodeId);
	preferences.set(nodeId, valid);
	const selections = Array.from(preferences, ([id, { assetId, sha256 }]) => ({
		nodeId: id,
		assetId,
		sha256,
	})).slice(-MAX_RECORDS);
	mkdirSync(directory, { recursive: true, mode: 0o700 });
	requireDirectory({ directory });
	const temp = `${file}.${randomUUID()}`;
	try {
		writeFileSync(
			temp,
			JSON.stringify({
				projectId: scope.projectId,
				cloudProjectId: cloudId,
				selections,
			}),
			{ flag: "wx", mode: 0o600 }
		);
		renameSync(temp, file);
	} finally {
		rmSync(temp, { force: true });
	}
}
