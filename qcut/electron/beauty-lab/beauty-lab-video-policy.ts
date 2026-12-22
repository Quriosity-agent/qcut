import { createHash } from "node:crypto";
import { lstat, readFile } from "node:fs/promises";
import path from "node:path";

/**
 * The engine's video face profile loads this runtime asset and pins its hash
 * (research/body_face_policy.py). Without it a clip's body edits render frame
 * by frame as photos; with it they follow the clip's history.
 */
export const INDEPENDENT_BODY_VIDEO_POLICY = {
	file: "research/body-face-video-policy-v1.json",
	bytes: 752,
	sha256: "b5b9905399fac944db0ac036260fe6916b84a314f6eb69eec5555c2358b0a91b",
};
export async function independentBodyVideoAvailable({
	runtimeRoot,
}: {
	runtimeRoot: string;
}) {
	try {
		const file = path.join(runtimeRoot, INDEPENDENT_BODY_VIDEO_POLICY.file);
		const info = await lstat(file);
		if (!info.isFile() || info.size !== INDEPENDENT_BODY_VIDEO_POLICY.bytes)
			return false;
		const bytes = await readFile(file);
		return (
			createHash("sha256").update(bytes).digest("hex") ===
			INDEPENDENT_BODY_VIDEO_POLICY.sha256
		);
	} catch {
		return false;
	}
}
