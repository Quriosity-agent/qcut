import { execFile } from "node:child_process";
import { promisify } from "node:util";

const MAX_VERSION_OUTPUT_BYTES = 64 * 1024;
const VERSION_TIMEOUT_MILLISECONDS = 15_000;
const execFileAsync = promisify(execFile);

export interface CapCut81FfprobeVersion {
	banner: string;
	major: 8 | 9;
	version: string;
}

function getErrorMessage({ value }: { value: unknown }): string {
	return value instanceof Error ? value.message : String(value);
}

export async function requireCapCut81Ffprobe({
	ffprobePath,
}: {
	ffprobePath: string;
}): Promise<CapCut81FfprobeVersion> {
	if (ffprobePath.trim().length === 0) {
		throw new Error("CapCut 8.1 migration requires a trusted FFprobe path.");
	}
	let stdout: string;
	try {
		const result = await execFileAsync(ffprobePath, ["-version"], {
			encoding: "utf8",
			maxBuffer: MAX_VERSION_OUTPUT_BYTES,
			timeout: VERSION_TIMEOUT_MILLISECONDS,
		});
		stdout = String(result.stdout);
	} catch (error) {
		throw new Error(
			`Unable to verify FFprobe for CapCut migration: ${getErrorMessage({
				value: error,
			})}`
		);
	}
	const banner = stdout.split(/\r?\n/, 1)[0]?.trim() ?? "";
	return parseCapCut81FfprobeBanner({ banner });
}

export function parseCapCut81FfprobeBanner({
	banner,
}: {
	banner: string;
}): CapCut81FfprobeVersion {
	const match =
		/^ffprobe version\s+n?((8|9)(?:\.\d+)*(?:[-+][^\s]+)?)(?:\s|$)/i.exec(
			banner
		);
	if (!match) {
		throw new Error(
			`CapCut 8.1 migration requires FFprobe major 8 or 9. Received ${banner || "an unrecognized version banner"}`
		);
	}
	return {
		banner,
		major: match[2] === "8" ? 8 : 9,
		version: match[1],
	};
}
