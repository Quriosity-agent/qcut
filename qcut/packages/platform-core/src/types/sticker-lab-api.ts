/**
 * Platform contract for private, local-only Sticker Lab references.
 *
 * The contract intentionally exposes verified identities and bytes, never the
 * source file path. Local Jianying artwork remains outside the repository and
 * is marked reference-only throughout the UI/CLI data flow.
 *
 * @module @qcut/platform-core/types/sticker-lab-api
 */

export type LocalStickerLabMimeType = "image/gif" | "image/png";
export type LocalStickerLabRuntimeResourceMimeType = "image/png" | "video/webm";
export type LocalStickerLabReadableMimeType =
	| LocalStickerLabMimeType
	| LocalStickerLabRuntimeResourceMimeType;

export type LocalStickerLabSourceKind =
	| "static-image"
	| "atlas-animation"
	| "png-sequence"
	| "direct-gif"
	| "preview-gif"
	| "alpha-video"
	| "composite"
	| "engine-effect";

export type LocalStickerLabPlayback =
	| { kind: "static" }
	| {
			kind: "animated";
			frameCount: number;
			frameRate?: number;
			cycleDuration: number;
			loop: boolean;
	  };

export interface LocalStickerLabAsset {
	kind: "local-reference";
	rootPath: string;
	batchId: string;
	stickerId: string;
	byteSize: number;
	checksumSha256: string;
}

export interface LocalStickerLabRuntimeResourceAsset {
	kind: "local-reference-runtime-resource";
	rootPath: string;
	batchId: string;
	stickerId: string;
	resourceName: string;
	byteSize: number;
	checksumSha256: string;
}

export interface LocalStickerLabRuntimeResource {
	resourceName: string;
	fileName: string;
	mimeType: LocalStickerLabRuntimeResourceMimeType;
	asset: LocalStickerLabRuntimeResourceAsset;
}

export interface LocalStickerLabRuntimePackage {
	/** The renderer validates this untrusted IPC value before using it. */
	descriptor: unknown;
	resources: LocalStickerLabRuntimeResource[];
}

export interface LocalStickerLabReference {
	id: string;
	displayName: string;
	fileName: string;
	mimeType: LocalStickerLabMimeType;
	sourceKind: LocalStickerLabSourceKind;
	playback: LocalStickerLabPlayback;
	asset: LocalStickerLabAsset;
	runtimePackage?: LocalStickerLabRuntimePackage;
}

export interface LocalStickerLabCategory {
	id: string;
	label: string;
	sourcePanel: string;
	items: LocalStickerLabReference[];
}

export interface LocalStickerLabCatalog {
	version: 1;
	batchId: string;
	referenceOnly: true;
	generatedAt?: string;
	categories: LocalStickerLabCategory[];
	itemCount: number;
	totalBytes: number;
}

export interface LocalStickerLabWarning {
	batchId?: string;
	message: string;
}

export interface LocalStickerLabDiscovery {
	rootPath: string;
	catalogs: LocalStickerLabCatalog[];
	warnings: LocalStickerLabWarning[];
	summary: {
		batchCount: number;
		categoryCount: number;
		itemCount: number;
		totalBytes: number;
	};
}

export interface LocalStickerLabReadResult {
	bytes: Uint8Array;
	fileName: string;
	mimeType: LocalStickerLabReadableMimeType;
	batchId: string;
	stickerId: string;
	checksumSha256: string;
	resourceName?: string;
}

export type StickerLabReleaseErrorCode =
	/** GitHub CLI is not installed. */
	| "cli-missing"
	/** No GitHub account is signed in. */
	| "signed-out"
	/** The account cannot read the private repository. */
	| "denied"
	| "offline"
	/** Access could not be checked for another reason. */
	| "unavailable"
	/** The published files are not the ones this version of QCut expects. */
	| "release-mismatch"
	| "invalid-index"
	/** Downloaded bytes failed their size, digest or file type check. */
	| "integrity"
	| "interrupted"
	/** The local cache cannot be read or written. */
	| "storage"
	/** Access has not been confirmed since the gallery was last opened. */
	| "locked"
	| "not-found";

export type StickerLabReleaseResult<TValue> =
	| { ok: true; value: TValue }
	| {
			ok: false;
			code: StickerLabReleaseErrorCode;
			/** Field positions only, never catalog content. */
			detail?: string;
	  };

export interface StickerLabReleaseCategory {
	id: string;
	label: string;
	itemCount: number;
	/** True when the category holds internal-only reference stickers. */
	restricted: boolean;
}

export interface StickerLabReleaseGallery {
	categories: StickerLabReleaseCategory[];
	itemCount: number;
}

export interface StickerLabReleaseItem {
	id: string;
	displayName: string;
	origin: "qcut" | "reference";
	playback: LocalStickerLabPlayback;
	/** WebP data URL, at most 96 by 96 pixels. */
	thumbnail: string;
	/** Everything one click has to fetch. */
	byteSize: number;
	cached: boolean;
}

export interface StickerLabReleaseFile {
	bytes: Uint8Array;
	checksumSha256: string;
	fileName: string;
	mimeType: LocalStickerLabReadableMimeType;
}

export interface StickerLabReleaseSelection {
	id: string;
	origin: "qcut" | "reference";
	/** Original local batch. Present on every reference, never on originals. */
	batchId?: string;
	primary: StickerLabReleaseFile;
	runtimePackage?: {
		/** The renderer validates this untrusted IPC value before using it. */
		descriptor: unknown;
		resources: Array<StickerLabReleaseFile & { resourceName: string }>;
	};
}

export interface StickerLabReleaseProgress {
	/** Absent while the gallery itself is opening. */
	itemId?: string;
	percent: number;
}

/**
 * Internal gallery backed by a private release. The main process owns access,
 * verification and storage; callers can only name a category or a sticker.
 */
export interface StickerLabReleaseAPI {
	isConfigured(): Promise<boolean>;
	/** Confirms access every time it is called, and locks the gallery if it cannot. */
	open(): Promise<StickerLabReleaseResult<StickerLabReleaseGallery>>;
	listItems(options: {
		categoryId: string;
	}): Promise<StickerLabReleaseResult<StickerLabReleaseItem[]>>;
	download(options: {
		itemId: string;
	}): Promise<StickerLabReleaseResult<StickerLabReleaseSelection>>;
	/** Returns a function that stops the updates. */
	onProgress(
		callback: (progress: StickerLabReleaseProgress) => void
	): () => void;
}

export interface PlatformStickerLabAPI {
	discoverLocalReferences(options: {
		rootPath?: string;
	}): Promise<LocalStickerLabDiscovery>;
	readLocalReference(options: {
		rootPath: string;
		batchId: string;
		stickerId: string;
		resourceName?: string;
	}): Promise<LocalStickerLabReadResult>;
	/** Absent when the running QCut has no internal gallery support. */
	release?: StickerLabReleaseAPI;
}
