import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { Readable } from "node:stream";
import { promisify } from "node:util";

const repositories = {
	models: {
		name: "Quriosity-agent/qcut-models",
		id: 1506587152,
		label: "Model",
	},
	fonts: { name: "Quriosity-agent/qcut-fonts", id: 1515978208, label: "Font" },
	stickers: {
		name: "Quriosity-agent/qcut-stickers",
		id: 1517622628,
		label: "Sticker",
	},
} as const;

type ReleaseSource = keyof typeof repositories;

function accessMessage({ source }: { source: ReleaseSource }) {
	return `Private asset access unavailable. Check your connection and run gh auth login with an account that can read ${repositories[source].name}.`;
}
const runFile = promisify(execFile);

/** Why access failed. Always one of these words, never text from gh. */
export type AccessFailure =
	| "cli-missing"
	| "signed-out"
	| "denied"
	| "release-missing"
	| "offline"
	| "unknown";

export class ModelAccessError extends Error {
	readonly failure: AccessFailure;

	constructor(
		message: string,
		{ failure = "unknown" }: { failure?: AccessFailure } = {}
	) {
		super(message);
		this.failure = failure;
	}
}

export interface ReleaseAsset {
	name: string;
	tag: string;
	bytes: number;
	sha256: string;
}

export interface AssetRange {
	/** First byte, counted from zero. */
	start: number;
	bytes: number;
}

function githubCLI() {
	if (process.platform === "darwin") {
		for (const file of ["/opt/homebrew/bin/gh", "/usr/local/bin/gh"]) {
			if (existsSync(file)) return file;
		}
	}
	return "gh";
}

const options = () => ({
	windowsHide: true,
	env: {
		...process.env,
		GH_PROMPT_DISABLED: "1",
		GH_FORCE_TTY: "",
		GH_DEBUG: "",
	},
});

async function metadata({
	endpoint,
	signal,
	source,
}: {
	endpoint: string;
	source: ReleaseSource;
	signal?: AbortSignal;
}): Promise<unknown> {
	try {
		const { stdout } = await runFile(
			githubCLI(),
			["api", "--hostname", "github.com", endpoint],
			{ ...options(), signal, maxBuffer: 2 * 1024 * 1024, timeout: 30_000 }
		);
		return JSON.parse(stdout);
	} catch (error) {
		signal?.throwIfAborted();
		// gh error output can contain temporary asset URLs and authentication details.
		throw new ModelAccessError(accessMessage({ source }), {
			failure: accessFailure({ error }),
		});
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object";
}

/** Reduces a failed gh run to one fixed word, so its output goes no further. */
export function accessFailure({ error }: { error: unknown }): AccessFailure {
	if (!isRecord(error)) return "unknown";
	if (error.code === "ENOENT") return "cli-missing";
	// gh exits with 4 when no account is signed in.
	if (error.code === 4) return "signed-out";
	// Our own time limit stopped gh.
	if (error.killed === true) return "offline";
	const output = typeof error.stderr === "string" ? error.stderr : "";
	if (/rate limit/i.test(output)) return "unknown";
	if (/\bHTTP 401\b/.test(output)) return "signed-out";
	// GitHub answers 404, not 403, for a private repository you cannot read.
	if (/\bHTTP 40[34]\b/.test(output)) return "denied";
	return /error connecting to|dial tcp|no such host|timeout|network is unreachable|connection (?:refused|reset)/i.test(
		output
	)
		? "offline"
		: "unknown";
}

export async function authorizedAssetId({
	asset,
	source = "models",
	query,
	signal,
}: {
	asset: ReleaseAsset;
	source?: ReleaseSource;
	query?: (request: {
		endpoint: string;
		signal?: AbortSignal;
	}) => Promise<unknown>;
	signal?: AbortSignal;
}) {
	const { name, id, label } = repositories[source];
	const apiRoot = "repos/" + name;
	const lookup = query ?? ((request) => metadata({ ...request, source }));
	async function requireRepositoryAccess() {
		signal?.throwIfAborted();
		const repo = await lookup({ endpoint: apiRoot, signal });
		signal?.throwIfAborted();
		if (
			!isRecord(repo) ||
			repo.id !== id ||
			repo.full_name !== name ||
			repo.visibility !== "private" ||
			repo.private !== true ||
			repo.fork !== false ||
			!isRecord(repo.permissions) ||
			repo.permissions.pull !== true
		) {
			throw new ModelAccessError(
				`${label} repository identity, private visibility or read permission check failed.`,
				{ failure: "denied" }
			);
		}
	}

	await requireRepositoryAccess();
	let release: unknown;
	try {
		release = await lookup({
			signal,
			endpoint: apiRoot + "/releases/tags/" + encodeURIComponent(asset.tag),
		});
	} catch (error) {
		if (!(error instanceof ModelAccessError) || error.failure !== "denied")
			throw error;
		// Private releases can return 404 if access was revoked between requests.
		await requireRepositoryAccess();
		throw new ModelAccessError(accessMessage({ source }), {
			failure: "release-missing",
		});
	}
	signal?.throwIfAborted();
	if (
		!isRecord(release) ||
		release.draft !== false ||
		release.tag_name !== asset.tag ||
		!Array.isArray(release.assets)
	)
		throw new Error(`${label} release is unavailable.`);
	const matches: unknown[] = release.assets.filter(
		(row: unknown) => isRecord(row) && row.name === asset.name
	);
	const row = matches[0];
	if (
		matches.length !== 1 ||
		!isRecord(row) ||
		row.state !== "uploaded" ||
		typeof row.id !== "number" ||
		!Number.isSafeInteger(row.id) ||
		row.id < 1 ||
		row.size !== asset.bytes ||
		row.digest !== "sha256:" + asset.sha256
	) {
		throw new Error(`${label} release asset does not match the registry.`);
	}
	return row.id;
}

export function downloadArguments({
	asset,
	id,
	range,
	source,
}: {
	asset: ReleaseAsset;
	id: number;
	range?: AssetRange;
	source: ReleaseSource;
}): string[] {
	const headers = ["-H", "Accept: application/octet-stream"];
	if (range) {
		const { start, bytes } = range;
		if (
			!Number.isSafeInteger(start) ||
			!Number.isSafeInteger(bytes) ||
			start < 0 ||
			bytes < 1 ||
			start + bytes > asset.bytes
		)
			throw new Error("Invalid release asset range.");
		headers.push("-H", `Range: bytes=${start}-${start + bytes - 1}`);
	}
	return [
		"api",
		"--hostname",
		"github.com",
		...headers,
		`repos/${repositories[source].name}/releases/assets/${id}`,
	];
}

/**
 * Streams a pinned asset, or part of it. A server may ignore the range and send
 * everything, so callers must check the length and digest they receive.
 */
export async function downloadAsset({
	asset,
	range,
	signal,
	source = "models",
}: {
	asset: ReleaseAsset;
	range?: AssetRange;
	source?: ReleaseSource;
	signal?: AbortSignal;
}) {
	const id = await authorizedAssetId({ asset, signal, source });
	signal?.throwIfAborted();
	const child = spawn(
		githubCLI(),
		downloadArguments({ asset, id, range, source }),
		{
			...options(),
			signal,
			stdio: ["ignore", "pipe", "ignore"],
			timeout: 600_000,
		}
	);
	const completed = new Promise<boolean>((resolve) => {
		child.once("error", () => resolve(false));
		child.once("close", (code) => resolve(code === 0));
	});
	async function* bytes() {
		try {
			for await (const chunk of child.stdout) yield chunk;
			if (!(await completed))
				throw new ModelAccessError(accessMessage({ source }));
		} finally {
			if (child.exitCode === null && !child.killed) child.kill();
		}
	}
	return Readable.from(bytes(), { objectMode: false });
}
