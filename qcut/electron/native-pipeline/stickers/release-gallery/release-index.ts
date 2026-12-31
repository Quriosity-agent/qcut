import { createHash } from "node:crypto";
import { promisify, TextDecoder } from "node:util";
import { gunzip } from "node:zlib";
import { z } from "zod";
import type { ReleaseAsset } from "../../../model-manager/release.js";
import { BATCH_DIRECTORY_PATTERN } from "../local-reference-catalog/index.js";
import { MAX_LOCAL_REFERENCE_ASSET_BYTES } from "../local-reference-catalog/limits.js";
import {
	fileNameSchema,
	localRuntimeDescriptorSchema,
	playbackSchema,
	runtimeResourceMimeTypeSchema,
	runtimeResourceNameSchema,
	SHA256_PATTERN,
	sourceKindSchema,
	validateRuntimePackage,
} from "../local-reference-catalog/schemas.js";
import { ReleaseGalleryError } from "./errors.js";
import { RELEASE_LIMITS } from "./pin.js";
import { isReleaseThumbnail } from "./thumbnail.js";

const REFERENCE_ID_PATTERN = /^\d+$/;
/** Needs a letter, so an original can never share an ID with a reference. */
const ORIGINAL_ID_PATTERN = /^(?=.*[a-z])[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ANIMATED_SOURCE_KINDS: readonly string[] = [
	"atlas-animation",
	"png-sequence",
	"direct-gif",
	"preview-gif",
	"alpha-video",
];
const GIF_SOURCE_KINDS: readonly string[] = ["direct-gif", "preview-gif"];

const unzip = promisify(gunzip);

const packSchema = z
	.object({
		name: z.string(),
		bytes: z.number().int().positive().max(RELEASE_LIMITS.packBytes),
		sha256: z.string().regex(SHA256_PATTERN),
	})
	.strict();

const sliceSchema = z
	.object({
		pack: z.number().int().nonnegative(),
		offset: z.number().int().safe().nonnegative(),
		bytes: z.number().int().positive().max(MAX_LOCAL_REFERENCE_ASSET_BYTES),
		sha256: z.string().regex(SHA256_PATTERN),
	})
	.strict();

const runtimePackageSchema = z
	.object({
		descriptor: localRuntimeDescriptorSchema,
		resources: z
			.array(
				z
					.object({
						resourceName: runtimeResourceNameSchema,
						fileName: fileNameSchema,
						mimeType: runtimeResourceMimeTypeSchema,
						asset: sliceSchema,
					})
					.strict()
			)
			.max(RELEASE_LIMITS.runtimeResources),
	})
	.strict();

const itemSchema = z
	.object({
		id: z.string().min(1).max(180),
		batchId: z.string().regex(BATCH_DIRECTORY_PATTERN).optional(),
		categoryId: z.string().min(1).max(180),
		categoryLabel: z.string().trim().min(1).max(80),
		displayName: z.string().trim().min(1).max(120),
		fileName: fileNameSchema,
		mimeType: z.enum(["image/gif", "image/png"]),
		sourceKind: sourceKindSchema,
		playback: playbackSchema,
		thumbnail: z.string(),
		origin: z.enum(["qcut", "reference"]),
		asset: sliceSchema,
		runtimePackage: runtimePackageSchema.optional(),
	})
	.strict()
	.superRefine((item, context) => {
		if (!item.runtimePackage) return;
		validateRuntimePackage({
			context,
			fileName: item.fileName,
			mimeType: item.mimeType,
			runtimePackage: item.runtimePackage,
			sourceKind: item.sourceKind,
		});
	});

const indexSchema = z
	.object({
		version: z.literal(1),
		packs: z.array(packSchema).min(1).max(RELEASE_LIMITS.packs),
		items: z.array(itemSchema).min(1).max(RELEASE_LIMITS.items),
	})
	.strict();

export type ReleaseIndex = z.infer<typeof indexSchema>;
export type ReleaseItem = ReleaseIndex["items"][number];
export type ReleaseSlice = ReleaseItem["asset"];

export interface ReleaseFile {
	asset: ReleaseSlice;
	fileName: string;
	mimeType: "image/gif" | "image/png" | "video/webm";
}

/** Everything one click has to fetch. The sticker's own file comes first. */
export function itemFiles({ item }: { item: ReleaseItem }): ReleaseFile[] {
	return [item, ...(item.runtimePackage?.resources ?? [])];
}

function invalidItemField({
	item,
	packs,
}: {
	item: ReleaseItem;
	packs: ReleaseIndex["packs"];
}): string | undefined {
	const { batchId, mimeType, origin, playback, sourceKind, thumbnail } = item;
	const isReference = origin === "reference";
	const idPattern = isReference ? REFERENCE_ID_PATTERN : ORIGINAL_ID_PATTERN;
	if (!idPattern.test(item.id)) return "id";
	if ((batchId !== undefined) !== isReference) return "batchId";
	if (!isReference && item.runtimePackage) return "runtimePackage";

	const isStatic = playback.kind === "static";
	const mustBeStatic = !isReference || sourceKind === "static-image";
	if (mustBeStatic && !isStatic) return "playback";
	if (ANIMATED_SOURCE_KINDS.includes(sourceKind) && isStatic) return "playback";
	if (GIF_SOURCE_KINDS.includes(sourceKind) && mimeType !== "image/gif")
		return "mimeType";

	if (!isReleaseThumbnail({ value: thumbnail })) return "thumbnail";
	const isOutside = itemFiles({ item }).some(({ asset }) => {
		const pack = packs[asset.pack];
		return !pack || asset.offset + asset.bytes > pack.bytes;
	});
	return isOutside ? "asset" : undefined;
}

/** Finds the first position that breaks a rule spanning several fields. */
function invalidField({ index }: { index: ReleaseIndex }): string | undefined {
	const { items, packs } = index;
	for (const [position, { name }] of packs.entries()) {
		if (name !== `pack-${String(position).padStart(4, "0")}.bin`)
			return `packs.${position}.name`;
	}
	const ids = new Set<string>();
	const categories = new Map<string, ReleaseItem>();
	for (const [position, item] of items.entries()) {
		const { categoryId, categoryLabel, id } = item;
		if (ids.has(id)) return `items.${position}.id`;
		ids.add(id);
		const category = categories.get(categoryId);
		if (category && category.origin !== item.origin)
			return `items.${position}.categoryId`;
		if (category && category.categoryLabel !== categoryLabel)
			return `items.${position}.categoryLabel`;
		categories.set(categoryId, item);
		const field = invalidItemField({ item, packs });
		if (field) return `items.${position}.${field}`;
	}
	return undefined;
}

function invalidIndex({ detail }: { detail: string }): ReleaseGalleryError {
	return new ReleaseGalleryError({ code: "invalid-index", detail });
}

async function readIndexJson({
	bytes,
}: {
	bytes: Uint8Array;
}): Promise<unknown> {
	try {
		const json = await unzip(bytes, {
			maxOutputLength: RELEASE_LIMITS.indexJsonBytes,
		});
		return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(json));
	} catch {
		throw invalidIndex({ detail: "gzip or JSON" });
	}
}

/** Refuses anything but the pinned index, then checks every entry in it. */
export async function parseReleaseIndex({
	bytes,
	pin,
}: {
	bytes: Uint8Array;
	pin: ReleaseAsset;
}): Promise<ReleaseIndex> {
	if (
		bytes.length !== pin.bytes ||
		createHash("sha256").update(bytes).digest("hex") !== pin.sha256
	) {
		throw new ReleaseGalleryError({ code: "integrity" });
	}
	const result = indexSchema.safeParse(await readIndexJson({ bytes }));
	if (!result.success) {
		// Issue messages can quote the catalog. Positions and codes cannot.
		const detail = result.error.issues
			.slice(0, 3)
			.map(({ code, path }) => `${path.join(".") || "root"} (${code})`)
			.join(", ");
		throw invalidIndex({ detail });
	}
	const field = invalidField({ index: result.data });
	if (field) throw invalidIndex({ detail: field });
	return result.data;
}
