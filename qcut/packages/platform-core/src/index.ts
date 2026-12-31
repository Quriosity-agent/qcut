/**
 * @qcut/platform-core — Platform-agnostic API contract for QCut.
 *
 * @module @qcut/platform-core
 */

// Base types and capability enum
export {
	PlatformCapability,
	type ThemeSource,
	type FileDialogFilter,
	type FileInfo,
	type SaveBlobResult,
} from "./types/base.js";

// Core API namespaces
export { KEY_SOURCE_PRECEDENCE } from "./types/core-api.js";

export type {
	PlatformFilesAPI,
	PlatformStorageAPI,
	PlatformThemeAPI,
	PlatformShellAPI,
	PlatformApiKeysAPI,
	KeySource,
	ApiKeyStatusSource,
	PlatformApiKeyStatus,
	PlatformApiKeysStatus,
	PlatformLicenseAPI,
	LicenseInfo,
	LicenseCreditBalance,
	LicenseUserProfile,
} from "./types/core-api.js";

// Media API namespaces
export type {
	PlatformSoundsAPI,
	PlatformAudioAPI,
	PlatformVideoAPI,
	PlatformScreenshotAPI,
	PlatformScreenRecordingAPI,
	PlatformFFmpegAPI,
	PlatformVideoEnhancements,
	PlatformVideoFramePreviewOptions,
	PlatformVideoFramePreviewResult,
	PlatformVideoCompositionFramePreviewOptions,
	PlatformVideoCompositionFramePreviewResult,
	PlatformVideoPreviewProxyOptions,
	PlatformVideoPreviewProxyResult,
	PlatformVideoPreviewProxyProgress,
	PlatformAlphaPlaybackProxyResult,
	PlatformAudioWaveformOptions,
	PlatformAudioWaveformResult,
	PlatformTranscriptionAPI,
} from "./types/media-api.js";

// Integration API namespaces
export type {
	PlatformFalAPI,
	PlatformGeminiChatAPI,
	PlatformGitHubAPI,
	PlatformYouTubeAPI,
	PlatformPtyAPI,
	PlatformMcpAPI,
	PlatformSkillsAPI,
	PlatformAIPipelineAPI,
	PlatformMediaImportAPI,
	PlatformProjectFolderAPI,
	PlatformProjectJsonAPI,
	PlatformRemotionFolderAPI,
	PlatformHyperframesAPI,
	PlatformHyperframesRenderProgress,
	PlatformHyperframesVariableValue,
	PlatformMoyinAPI,
	PlatformUpdatesAPI,
	PlatformUpdatePhase,
	PlatformAutomaticUpdateDecision,
	PlatformStagedUpdateInfo,
	PlatformUpdatePreferences,
	PlatformUpdateState,
	PlatformCodexPluginUpdatePhase,
	PlatformCodexPluginUpdateState,
	PlatformCodexPluginUpdatesAPI,
	PlatformCliLauncherAPI,
	PlatformCliLauncherInstallOutcome,
	PlatformCliLauncherState,
	PlatformCliLauncherTarget,
	PlatformFillerAnalysisAPI,
	PlatformPiAgentAPI,
} from "./types/integration-api.js";

export type {
	LocalStickerLabMimeType,
	LocalStickerLabSourceKind,
	LocalStickerLabPlayback,
	LocalStickerLabAsset,
	LocalStickerLabReference,
	LocalStickerLabCategory,
	LocalStickerLabCatalog,
	LocalStickerLabWarning,
	LocalStickerLabDiscovery,
	LocalStickerLabReadResult,
	StickerLabReleaseErrorCode,
	StickerLabReleaseResult,
	StickerLabReleaseCategory,
	StickerLabReleaseGallery,
	StickerLabReleaseItem,
	StickerLabReleaseFile,
	StickerLabReleaseSelection,
	StickerLabReleaseProgress,
	StickerLabReleaseAPI,
	PlatformStickerLabAPI,
} from "./types/sticker-lab-api.js";

// Claude API namespaces
export type {
	PlatformClaudeAPI,
	PlatformClaudeMediaAPI,
	PlatformClaudeTimelineAPI,
	PlatformClaudeTransactionAPI,
	PlatformClaudeProjectAPI,
	PlatformClaudeExportAPI,
	PlatformClaudeDiagnosticsAPI,
	PlatformClaudeAnalyzeAPI,
	PlatformSceneEngine,
	PlatformSceneEngineChoice,
	PlatformSceneEngineAvailability,
	PlatformSceneEnginesStatus,
	PlatformClaudeEventsAPI,
	PlatformClaudeNotificationsAPI,
	PlatformClaudeNavigatorAPI,
	PlatformClaudeScreenRecordingBridgeAPI,
	PlatformClaudeUiAPI,
	PlatformAgentPointerAction,
	PlatformAgentPointerVisualState,
	PlatformClaudePointerAPI,
	PlatformClaudeStateAPI,
	PlatformClaudeProjectCrudAPI,
} from "./types/claude-api.js";

// Root PlatformAPI
export type { PlatformAPI } from "./types/platform.js";

// Capabilities
export {
	PlatformUnsupportedError,
	PLATFORM_CAPABILITIES,
	isPlatformCapable,
	getMissingCapabilities,
} from "./capabilities.js";

// Provider
export { initPlatform, platform } from "./provider.js";
