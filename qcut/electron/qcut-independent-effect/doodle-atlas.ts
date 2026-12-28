import { createCanvas, loadImage } from "@napi-rs/canvas";
import { DRAWINGS } from "./doodle-drawings.js";
import { SEQUENCES } from "./doodle-sequences.js";
import { DOODLE } from "./portrait-doodle-preset.js";
import { textureBytes } from "./sequence-material.js";
import { readEffectAsset } from "./texture-asset.js";
import { doodleVisible, type DoodleTime } from "./doodle-clock.js";
import type { DoodleShapes } from "./doodle-stream.js";

export const doodleSheet = { width: 2048, height: 1536, stream: true };
type ImageRow = readonly [string, number, string];

async function readTile({
	row,
	signal,
}: {
	row: ImageRow;
	signal: AbortSignal;
}) {
	const [file, size, sha256] = row;
	const png = await readEffectAsset({
		...DOODLE,
		size,
		sha256,
		segments: ["AmazingFeature", ...file.split("/")],
		signal,
	});
	if (!png) throw new Error("Missing or invalid doodle drawing.");
	const image = await loadImage(textureBytes({ png }));
	signal.throwIfAborted();
	const { width, height } = image;
	const canvas = createCanvas(width, height);
	canvas.getContext("2d").drawImage(image, 0, 0);
	return {
		width,
		height,
		pixels: Buffer.from(
			canvas.getContext("2d").getImageData(0, 0, width, height).data.buffer
		),
	};
}

export function doodleAtlas({ signal }: { signal: AbortSignal }) {
	const { width, height } = doodleSheet;
	const data = Buffer.alloc(width * height * 4);
	const rects = new Map<string, number[]>();
	const slots = new Float32Array(32 * 12);
	let last: string | undefined;
	return {
		slots,
		async prepare({
			stamp,
			items,
		}: {
			stamp: DoodleTime;
			items: DoodleShapes["items"];
		}) {
			const active = items.flatMap(({ id, corners }, slot) => {
				if (
					stamp.phase < 0.5 ||
					!doodleVisible({ slot, count: items.length, density: stamp.density })
				)
					return [];
				const row =
					id < 20 ? SEQUENCES[id * 4 + stamp.frame] : DRAWINGS[id - 20];
				return [{ slot, corners, row }];
			});
			const unique = Array.from(new Set(active.map(({ row }) => row)));
			const key = unique.map((row) => row[2]).join(",");
			// Hidden stickers have zero-area geometry and can reuse the previous texture.
			const changed = last === undefined || (key.length > 0 && last !== key);
			if (changed) {
				const tiles = await Promise.all(
					unique.map(async (row) => ({
						...(await readTile({ row, signal })),
						hash: row[2],
					}))
				);
				let x = 0,
					y = 0,
					line = 0;
				rects.clear();
				for (const tile of tiles.sort((a, b) => b.height - a.height)) {
					if (x + tile.width > width) {
						x = 0;
						y += line;
						line = 0;
					}
					if (y + tile.height > height)
						throw new Error("Doodle texture sheet overflow.");
					for (let row = 0; row < tile.height; row++) {
						const offset = row * tile.width * 4;
						tile.pixels.copy(
							data,
							((y + row) * width + x) * 4,
							offset,
							offset + 4 * tile.width
						);
					}
					rects.set(tile.hash, [x, y, tile.width, tile.height]);
					x += tile.width;
					line = Math.max(line, tile.height);
				}
				last = key;
			}
			slots.fill(0);
			for (const { slot, corners, row } of active) {
				const rect = rects.get(row[2]);
				if (!rect) throw new Error("Invalid doodle atlas slot.");
				slots.set(corners, slot * 12);
				slots.set(rect, slot * 12 + 8);
			}
			return changed ? [Buffer.of(1), data] : [Buffer.of(0)];
		},
	};
}
