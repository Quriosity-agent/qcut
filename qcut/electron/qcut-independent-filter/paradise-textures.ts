import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { getFFmpegPath } from "../ffmpeg/paths.js";
import { PARADISE_IMAGES } from "./graph-assets.js";

const decode = promisify(execFile);

export async function loadParadiseTextures({ root }: { root: string }) {
	return Promise.all(
		PARADISE_IMAGES.map(async ({ path, side }) => {
			const file = join(root, path);
			const header = await readFile(file);
			if (
				header.length < 24 ||
				header.toString("ascii", 12, 16) !== "IHDR" ||
				header.readUInt32BE(16) !== side ||
				header.readUInt32BE(20) !== side
			)
				throw new Error("Invalid paradise film texture dimensions.");
			// Canvas applies the embedded display profile and rounds premultiplication.
			// These textures require raw PNG samples and truncation before bilinear sampling.
			const bytes = side * side * 4;
			const { stdout } = await decode(
				getFFmpegPath(),
				[
					"-v",
					"error",
					"-nostdin",
					"-f",
					"png_pipe",
					"-i",
					file,
					"-frames:v",
					"1",
					"-pix_fmt",
					"rgba",
					"-f",
					"rawvideo",
					"pipe:1",
				],
				{ encoding: "buffer", maxBuffer: bytes, timeout: 15000 }
			);
			if (stdout.byteLength !== bytes)
				throw new Error("Incomplete paradise film texture.");
			for (let i = 0; i < bytes; i += 4) {
				const alpha = stdout[i + 3];
				if (alpha === 255) continue;
				for (let c = 0; c < 3; c++)
					stdout[i + c] = Math.floor((stdout[i + c] * alpha) / 255);
			}
			return stdout;
		})
	);
}
