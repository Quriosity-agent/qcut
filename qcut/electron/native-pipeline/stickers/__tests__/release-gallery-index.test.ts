import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { ReleaseGalleryError } from "../release-gallery/errors";
import {
	isIndexPinned,
	RELEASE_LIMITS,
	stickerReleaseIndex,
} from "../release-gallery/pin";
import { itemFiles, parseReleaseIndex } from "../release-gallery/release-index";
import { isReleaseThumbnail } from "../release-gallery/thumbnail";
import {
	createRelease,
	packIndex,
	sha256,
	webpThumbnail,
} from "./fixtures/release-gallery";

type Release = ReturnType<typeof createRelease>["index"];

async function parseError({ index }: { index: unknown }) {
	const error = await parseReleaseIndex(packIndex({ index })).then(
		() => undefined,
		(reason: unknown) => reason
	);
	if (!(error instanceof ReleaseGalleryError))
		throw new Error("Expected the index to be refused");
	return error;
}

describe("Private sticker release index", () => {
	it("reads the pinned index and keeps names and resource order", async () => {
		const { index } = createRelease();
		const parsed = await parseReleaseIndex(packIndex({ index }));
		expect(parsed).toEqual(index as never);
		expect(parsed.items[1].fileName).toBe("示例 动图.gif");
		expect(
			itemFiles({ item: parsed.items[2] }).map(({ fileName }) => fileName)
		).toEqual(["sequence.gif", "2.png", "1.png"]);
	});

	it("refuses bytes that are not the pinned index", async () => {
		const { bytes, pin } = packIndex(createRelease());
		const damaged = Buffer.from(bytes);
		damaged[damaged.length - 1] ^= 1;
		for (const candidate of [
			damaged,
			bytes.subarray(1),
			Buffer.concat([bytes, Buffer.from([0])]),
		]) {
			await expect(
				parseReleaseIndex({ bytes: candidate, pin })
			).rejects.toMatchObject({ code: "integrity" });
		}
	});

	it.each<[string, (index: Release) => void]>([
		[
			"packs.1.name",
			({ packs }) => {
				packs[1].name = "pack-0002.bin";
			},
		],
		[
			"packs.0.name",
			({ packs }) => {
				packs[0].name = "../pack-0000.bin";
			},
		],
		[
			"items.0.id",
			({ items }) => {
				items[0].id = "1234";
			},
		],
		[
			"items.0.id",
			({ items }) => {
				items[0].id = "Sample_Star";
			},
		],
		[
			"items.1.id",
			({ items }) => {
				items[1].id = "sample-gif";
			},
		],
		[
			"items.2.id",
			({ items }) => {
				items[2].id = items[1].id;
			},
		],
		[
			"items.1.batchId",
			({ items }) => {
				Object.assign(items[1], { batchId: undefined });
			},
		],
		[
			"items.0.batchId",
			({ items }) => {
				Object.assign(items[0], { batchId: "jianying-2026-01-02" });
			},
		],
		[
			"items.1.batchId (",
			({ items }) => {
				Object.assign(items[1], { batchId: "unknown" });
			},
		],
		[
			"items.1.categoryId",
			({ items }) => {
				items[1].categoryId = items[0].categoryId;
				items[1].categoryLabel = items[0].categoryLabel;
			},
		],
		[
			"items.2.categoryLabel",
			({ items }) => {
				items[2].categoryLabel = "另一个名称";
			},
		],
		[
			"items.0.playback",
			({ items }) => {
				items[0].playback = items[1].playback;
			},
		],
		[
			"items.1.playback",
			({ items }) => {
				Object.assign(items[1], { playback: items[0].playback });
			},
		],
		[
			"items.1.mimeType",
			({ items }) => {
				items[1].mimeType = "image/png";
			},
		],
		[
			"items.0.thumbnail",
			({ items }) => {
				items[0].thumbnail = webpThumbnail({ width: 97 });
			},
		],
		[
			"items.1.asset",
			({ items, packs }) => {
				items[1].asset.offset = packs[0].bytes;
			},
		],
		[
			"items.1.asset",
			({ items, packs }) => {
				items[1].asset.pack = packs.length;
			},
		],
		[
			"items.3.asset",
			({ items, packs }) => {
				for (const { asset } of items[3].runtimePackage?.resources ?? [])
					asset.pack = packs.length;
			},
		],
		[
			"items.1.asset.bytes (",
			({ items }) => {
				items[1].asset.bytes = 25 * 1024 * 1024 + 1;
			},
		],
		[
			"items.1.asset.offset (",
			({ items }) => {
				items[1].asset.offset = -1;
			},
		],
		[
			"items.0.fileName (",
			({ items }) => {
				items[0].fileName = "../star.png";
			},
		],
		[
			"items.2.runtimePackage.",
			({ items }) => {
				items[2].runtimePackage?.resources.pop();
			},
		],
		[
			"items.2.runtimePackage.",
			({ items }) => {
				items[2].sourceKind = "alpha-video";
			},
		],
		[
			"items.0 (",
			({ items }) => {
				Object.assign(items[0], { url: "secret" });
			},
		],
		[
			"version (",
			(index) => {
				index.version = 2;
			},
		],
	])("refuses the whole index at %s", async (position, change) => {
		const { index } = createRelease();
		change(index);
		const error = await parseError({ index });
		expect(error.code).toBe("invalid-index");
		expect(error.detail?.startsWith(position)).toBe(true);
	});

	it("never repeats catalog content in an error", async () => {
		const { index } = createRelease();
		Object.assign(index.items[1], {
			displayName: "x".repeat(121),
			"secret-key": "secret-value",
			batchId: "secret-batch",
		});
		const [resource] = index.items[2].runtimePackage?.resources ?? [];
		resource.resourceName = "secret.png";
		const error = await parseError({ index });
		expect(`${error.message} ${error.detail} ${error.cause}`).not.toMatch(
			/secret|xxx|示例/
		);
	});

	it("refuses an original that carries a runtime package", async () => {
		const { index } = createRelease();
		const [original, , sequence] = index.items;
		Object.assign(original, {
			sourceKind: sequence.sourceKind,
			mimeType: sequence.mimeType,
			runtimePackage: sequence.runtimePackage,
		});
		expect(await parseError({ index })).toMatchObject({
			detail: "items.0.runtimePackage",
		});
	});

	it.each([
		["not compressed", Buffer.from("{}")],
		["not JSON", gzipSync(Buffer.from("not json"))],
		["not UTF-8", gzipSync(Buffer.from([0x22, 0xff, 0xfe, 0x22]))],
		[
			// Valid in every other way, so only the size can be the reason.
			"larger than the limit once unpacked",
			gzipSync(
				Buffer.concat([
					Buffer.from(JSON.stringify(createRelease().index)),
					Buffer.alloc(RELEASE_LIMITS.indexJsonBytes, " "),
				])
			),
		],
	])("refuses an index that is %s", async (_label, bytes) => {
		const pin = {
			tag: "test-v1",
			name: "index-test.json.gz",
			bytes: bytes.length,
			sha256: sha256({ bytes }),
		};
		await expect(parseReleaseIndex({ bytes, pin })).rejects.toMatchObject({
			code: "invalid-index",
		});
	});

	it("ships with a usable pin and refuses an unset one", () => {
		expect(isIndexPinned({ index: stickerReleaseIndex })).toBe(true);
		expect(isIndexPinned({ index: { ...stickerReleaseIndex, bytes: 0 } })).toBe(
			false
		);
		expect(
			isIndexPinned({ index: { ...stickerReleaseIndex, sha256: "" } })
		).toBe(false);
	});
});

describe("Private sticker thumbnails", () => {
	it.each(["VP8 ", "VP8L", "VP8X"] as const)("measures %s files", (format) => {
		expect(isReleaseThumbnail({ value: webpThumbnail({ format }) })).toBe(true);
		expect(
			isReleaseThumbnail({ value: webpThumbnail({ format, height: 97 }) })
		).toBe(false);
		expect(
			isReleaseThumbnail({ value: webpThumbnail({ format, width: 4096 }) })
		).toBe(false);
	});

	it.each([
		["a remote address", "https://example.invalid/thumbnail.webp"],
		["another image type", webpThumbnail().replace("webp", "png")],
		["broken base64", `${webpThumbnail()}*`],
		[
			"another format inside",
			"data:image/webp;base64,iVBORw0KGgoAAAANSUhEUg==",
		],
		["an empty picture", "data:image/webp;base64,"],
		["too many bytes", webpThumbnail({ padding: 24 * 1024 })],
	])("refuses %s", (_label, value) => {
		expect(isReleaseThumbnail({ value })).toBe(false);
	});
});
