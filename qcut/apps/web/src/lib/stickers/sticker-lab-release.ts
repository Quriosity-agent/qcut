import type { StickerRuntimeDescriptor } from "@qcut/editor-core/sticker-lab";
import {
	platform,
	PlatformCapability,
	type StickerLabReleaseAPI,
	type StickerLabReleaseErrorCode,
	type StickerLabReleaseSelection,
} from "@qcut/platform-core";
import {
	ownedFile,
	restrictedReferenceMetadata,
	type StickerReferenceUsageMetadata,
} from "./local-sticker-reference";
import {
	prepareStickerRuntimePackage,
	type PreparedStickerRuntimePackage,
} from "./sticker-runtime-package";

/** What the existing Sticker Lab upload needs to add one sticker. */
export interface StickerLabReleaseImport {
	file: File;
	metadata?: StickerReferenceUsageMetadata;
	runtimePackage?: PreparedStickerRuntimePackage;
}

/** Null on the web, and on desktop versions without the internal gallery. */
export function getStickerLabRelease(): StickerLabReleaseAPI | null {
	try {
		const currentPlatform = platform();
		if (
			!currentPlatform.hasCapability(
				PlatformCapability.StickerLabLocalReferences
			)
		) {
			return null;
		}
		return currentPlatform.stickerLab.release ?? null;
	} catch {
		return null;
	}
}

/**
 * Everything except a QCut original is treated as a restricted reference, and a
 * reference without its source batch is refused instead of losing its limits.
 */
export function buildStickerLabReleaseImport({
	selection,
}: {
	selection: StickerLabReleaseSelection;
}): StickerLabReleaseImport {
	const { batchId, id, origin, primary, runtimePackage } = selection;
	const file = ownedFile(primary);
	if (origin === "qcut") return { file };
	if (!batchId) {
		throw new Error("Internal reference sticker has no source batch");
	}
	const restricted: StickerLabReleaseImport = {
		file,
		metadata: restrictedReferenceMetadata({
			batchId,
			itemId: id,
			checksumSha256: primary.checksumSha256,
		}),
	};
	// GIFs have no package here either. The upload reads their timing itself.
	if (!runtimePackage) return restricted;
	return {
		...restricted,
		runtimePackage: prepareStickerRuntimePackage({
			// Validated by this call before anything reads it.
			descriptor: runtimePackage.descriptor as StickerRuntimeDescriptor,
			primary: { file, sourceUrl: primary.fileName },
			resources: runtimePackage.resources.map((resource) => ({
				checksumSha256: resource.checksumSha256,
				file: ownedFile(resource),
				sourceUrl: resource.resourceName,
			})),
		}),
	};
}

/** Tells internal references apart from originals wherever one is listed. */
export function stickerLabReleaseGroupLabel({
	restricted,
}: {
	restricted: boolean;
}): string {
	return restricted ? "内部参考" : "QCut 原创";
}

const RELEASE_ERROR_MESSAGES: Record<StickerLabReleaseErrorCode, string> = {
	"cli-missing": "需要先安装 GitHub CLI（gh）",
	"signed-out": "GitHub CLI 未登录，请先运行 gh auth login",
	denied: "当前 GitHub 账号没有访问权限",
	offline: "无法连接 GitHub，请检查网络",
	unavailable: "暂时无法访问内部贴纸库",
	"release-mismatch": "发布内容与当前 QCut 版本不一致",
	"invalid-index": "贴纸目录未通过校验",
	integrity: "文件校验未通过，没有保留",
	interrupted: "下载中断",
	storage: "无法读写本地缓存",
	locked: "需要重新确认访问权限",
	"not-found": "目录中找不到这个贴纸",
};

export function stickerLabReleaseMessage({
	code,
}: {
	code: StickerLabReleaseErrorCode;
}): string {
	return RELEASE_ERROR_MESSAGES[code];
}
