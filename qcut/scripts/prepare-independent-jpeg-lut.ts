import { execFile } from "node:child_process";
import {
	JPEG_ATLAS,
	readVerifiedAtlas,
} from "../electron/qcut-independent-filter/jpeg-atlas.js";
import { constants } from "node:fs";
import * as fs from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { parseArgs, promisify } from "node:util";

const execute = promisify(execFile);
const decoder = `#include <cstdio>
int main(int argc, char** argv) {
  int w = 0, h = 0, n = 0;
  if (argc != 3) return 1;
  auto pixels = stbi_load(argv[1], &w, &h, &n, 3);
  if (!pixels || w != 512 || h != 512 || n != 3) {
    std::fprintf(stderr, "Expected 512x512 RGB JPEG");
    stbi_image_free(pixels);
    return 2;
  }
  auto file = std::fopen(argv[2], "wb");
  if (!file) { stbi_image_free(pixels); return 3; }
  auto bytes = std::fwrite(pixels, 1, 512 * 512 * 3, file);
  stbi_image_free(pixels);
  return std::fclose(file) || bytes != 512 * 512 * 3 ? 4 : 0;
}`;

async function main() {
	const { values } = parseArgs({
		options: {
			source: { type: "string" },
			header: { type: "string" },
			"output-dir": { type: "string" },
		},
	});
	if (!values.source || !values.header || !values["output-dir"])
		throw new Error(
			"Supply --source <JPEG> --header <trusted local stb_image.h> --output-dir <dir>"
		);
	const source = resolve(values.source);
	const header = resolve(values.header);
	const out = resolve(values["output-dir"]);
	await readVerifiedAtlas({
		path: source,
		size: JPEG_ATLAS.sourceBytes,
		hash: JPEG_ATLAS.source,
	});
	if (basename(header) !== "stb_image.h" || !(await fs.stat(header)).isFile())
		throw new Error("Expected a trusted local stb_image.h file.");
	await fs.mkdir(out, { recursive: true });
	const work = await fs.mkdtemp(join(out, ".jpeg-lut-"));
	try {
		const options = {
			cwd: work,
			env: { ...process.env, TMPDIR: work, TEMP: work, TMP: work },
		};
		const cpp = join(work, "decode.cpp");
		const exe = join(
			work,
			process.platform === "win32" ? "decode.exe" : "decode"
		);
		const temp = join(work, "output.rgb");
		const dest = join(out, `${JPEG_ATLAS.source}.rgb`);
		await fs.writeFile(cpp, decoder);
		await execute(
			process.platform === "win32" ? "clang++" : "c++",
			[
				"-std=c++17",
				"-DSTBI_ONLY_JPEG",
				"-DSTB_IMAGE_IMPLEMENTATION",
				"-DSTBI_MAX_DIMENSIONS=512",
				"-include",
				header,
				cpp,
				"-o",
				exe,
			],
			{ ...options, timeout: 120000 }
		);
		await execute(exe, [source, temp], { ...options, timeout: 15000 });
		const expected = { size: JPEG_ATLAS.rgbBytes, hash: JPEG_ATLAS.pixels };
		await readVerifiedAtlas({ path: temp, ...expected });
		try {
			await fs.copyFile(temp, dest, constants.COPYFILE_EXCL);
		} catch (error) {
			if (
				!(error instanceof Error && "code" in error && error.code === "EEXIST")
			)
				throw error;
		}
		await readVerifiedAtlas({ path: dest, ...expected });
		console.log(
			JSON.stringify({
				output: dest,
				sha256: JPEG_ATLAS.pixels,
				bytes: expected.size,
			})
		);
	} finally {
		await fs.rm(work, { recursive: true, force: true });
	}
}
main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
