import { vi } from "vitest";
import type { CLIRunOptions } from "../native-pipeline/cli/cli-runner/types.js";
import type { EditorApiClient } from "../native-pipeline/editor/editor-api-client.js";

export function makeOptions({
	command,
	values = {},
}: {
	command: string;
	values?: Partial<CLIRunOptions>;
}): CLIRunOptions {
	return {
		command,
		outputDir: "./output",
		json: true,
		verbose: false,
		quiet: false,
		saveIntermediates: false,
		...values,
	};
}

export function createClient() {
	const post = vi.fn(async () => ({ ok: true }));
	const requireCapability = vi.fn(async () => undefined);
	return {
		client: { post, requireCapability } as unknown as EditorApiClient,
		post,
		requireCapability,
	};
}
