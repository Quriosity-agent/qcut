import type { ReleaseAsset } from "../../../model-manager/release.js";

/** Hard limits on what a release may ask this process to read. */
export const RELEASE_LIMITS = Object.freeze({
	indexBytes: 48 * 1024 * 1024,
	indexJsonBytes: 64 * 1024 * 1024,
	items: 10_000,
	packBytes: 64 * 1024 * 1024,
	packs: 256,
	runtimeResources: 100,
	thumbnailBytes: 24 * 1024,
	thumbnailPixels: 96,
});

/** The one index this build trusts. A new index needs a new size and digest. */
export const stickerReleaseIndex: ReleaseAsset = Object.freeze({
	tag: "internal-v1",
	name: "index-v1.json.gz",
	bytes: 7_359_985,
	sha256: "f8244a43ee2c6af348997a8fd02004efe2eb5988d0b21587a73e54d563abe3e8",
});

export function isIndexPinned({ index }: { index: ReleaseAsset }): boolean {
	return (
		Number.isSafeInteger(index.bytes) &&
		index.bytes > 0 &&
		index.bytes <= RELEASE_LIMITS.indexBytes &&
		/^[a-f0-9]{64}$/.test(index.sha256)
	);
}
