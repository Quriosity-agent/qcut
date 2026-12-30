import {
	ModelAccessError,
	type AccessFailure,
} from "../../../model-manager/release.js";
import type { StickerLabReleaseErrorCode } from "../../../preload-types/api-types/sticker-lab-api.js";

const accessCodes: Record<AccessFailure, StickerLabReleaseErrorCode> = {
	"cli-missing": "cli-missing",
	"signed-out": "signed-out",
	denied: "denied",
	"release-missing": "release-mismatch",
	offline: "offline",
	unknown: "unavailable",
};

/** Holds a fixed code and, at most, field positions. Safe to show or log. */
export class ReleaseGalleryError extends Error {
	readonly code: StickerLabReleaseErrorCode;
	readonly detail?: string;

	constructor({
		code,
		detail,
	}: {
		code: StickerLabReleaseErrorCode;
		detail?: string;
	}) {
		super(detail ? `${code}: ${detail}` : code);
		this.name = "ReleaseGalleryError";
		this.code = code;
		this.detail = detail;
	}
}

/**
 * Other errors can quote paths, so only their kind survives this step.
 * `fallback` names what the failing step was doing.
 */
export function toReleaseGalleryError({
	error,
	fallback,
}: {
	error: unknown;
	fallback: StickerLabReleaseErrorCode;
}): ReleaseGalleryError {
	if (error instanceof ReleaseGalleryError) return error;
	if (error instanceof ModelAccessError) {
		return new ReleaseGalleryError({ code: accessCodes[error.failure] });
	}
	// Only operating system errors name the call that failed.
	const isSystemError =
		error instanceof Error &&
		typeof (error as NodeJS.ErrnoException).syscall === "string";
	return new ReleaseGalleryError({
		code: isSystemError ? "storage" : fallback,
	});
}

export async function withErrorCode<TValue>({
	fallback,
	run,
}: {
	fallback: StickerLabReleaseErrorCode;
	run: () => Promise<TValue>;
}): Promise<TValue> {
	try {
		return await run();
	} catch (error) {
		throw toReleaseGalleryError({ error, fallback });
	}
}
