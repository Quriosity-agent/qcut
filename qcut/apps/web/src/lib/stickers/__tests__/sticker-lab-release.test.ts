import {
	PlatformCapability,
	type StickerLabReleaseErrorCode,
} from "@qcut/platform-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalBridgeStickerReference } from "./fixtures/local-sticker-catalog";
import {
	createReleaseBridge,
	createReleaseFile,
	createReleaseSelection,
} from "./fixtures/sticker-lab-release";
import { buildStickerReferenceUsageMetadata } from "../local-sticker-reference";
import {
	buildStickerLabReleaseImport,
	getStickerLabRelease,
	stickerLabReleaseMessage,
} from "../sticker-lab-release";

const platformMocks = vi.hoisted(() => ({ platform: vi.fn() }));

vi.mock("@qcut/platform-core", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@qcut/platform-core")>();
	return { ...actual, platform: platformMocks.platform };
});

/** Listed as a record, so a new code without a message fails type checking. */
const ERROR_CODES: Record<StickerLabReleaseErrorCode, true> = {
	"cli-missing": true,
	"signed-out": true,
	denied: true,
	offline: true,
	unavailable: true,
	"release-mismatch": true,
	"invalid-index": true,
	integrity: true,
	interrupted: true,
	storage: true,
	locked: true,
	"not-found": true,
};

describe("internal gallery bridge", () => {
	const { release } = createReleaseBridge();
	const hasCapability = (capability: unknown) =>
		capability === PlatformCapability.StickerLabLocalReferences;

	beforeEach(() => {
		platformMocks.platform.mockReset();
	});

	it("returns the gallery of a desktop version that has one", () => {
		platformMocks.platform.mockReturnValue({
			hasCapability,
			stickerLab: { release },
		});

		expect(getStickerLabRelease()).toBe(release);
	});

	it("returns nothing without the capability or the gallery", () => {
		platformMocks.platform.mockReturnValue({
			hasCapability: () => false,
			stickerLab: { release },
		});
		expect(getStickerLabRelease()).toBeNull();

		platformMocks.platform.mockReturnValue({ hasCapability, stickerLab: {} });
		expect(getStickerLabRelease()).toBeNull();
	});

	it("returns nothing before the platform is ready", () => {
		platformMocks.platform.mockImplementation(() => {
			throw new Error("Platform has not been initialized");
		});

		expect(getStickerLabRelease()).toBeNull();
	});
});

describe("internal gallery imports", () => {
	it("restricts a reference exactly like the same local reference", async () => {
		const identity = {
			batchId: "test-batch-7",
			checksumSha256: "c".repeat(64),
			id: "700123",
		};
		const bytes = new Uint8Array([1, 2, 3, 4]);

		const result = buildStickerLabReleaseImport({
			selection: createReleaseSelection({
				batchId: identity.batchId,
				id: identity.id,
				primary: createReleaseFile({
					bytes,
					checksumSha256: identity.checksumSha256,
				}),
			}),
		});
		bytes.fill(0);

		expect(result.metadata).toEqual(
			buildStickerReferenceUsageMetadata({
				reference: createLocalBridgeStickerReference(identity),
			})
		);
		expect(result.metadata).toEqual({
			referenceOnly: true,
			usage: "internal-reference-only",
			redistribution: "prohibited",
			batchId: "test-batch-7",
			itemId: "700123",
			checksumSha256: "c".repeat(64),
		});
		expect(result.file.name).toBe("测试贴纸.png");
		expect(result.file.type).toBe("image/png");
		expect([...new Uint8Array(await result.file.arrayBuffer())]).toEqual([
			1, 2, 3, 4,
		]);
	});

	it("leaves GIF timing to the upload, like local references", () => {
		const result = buildStickerLabReleaseImport({
			selection: createReleaseSelection({
				id: "101",
				primary: createReleaseFile({
					fileName: "测试动画.gif",
					mimeType: "image/gif",
				}),
			}),
		});

		expect(result.file.type).toBe("image/gif");
		expect(result).not.toHaveProperty("runtimePackage");
	});

	it.each([
		undefined,
		"",
	])("refuses a reference with the source batch %j", (batchId) => {
		const selection = createReleaseSelection({ batchId, id: "101" });

		expect(() => buildStickerLabReleaseImport({ selection })).toThrow(
			"no source batch"
		);
	});

	it("adds a QCut original without reference limits", () => {
		const result = buildStickerLabReleaseImport({
			selection: createReleaseSelection({
				batchId: undefined,
				id: "shape-one",
				origin: "qcut",
			}),
		});

		expect(Object.keys(result)).toEqual(["file"]);
	});

	it("keeps the order and digest of every runtime resource", () => {
		const { runtimePackage } = buildStickerLabReleaseImport({
			selection: createReleaseSelection({
				id: "101",
				runtimePackage: {
					descriptor: {
						kind: "png-sequence",
						cycleDurationSeconds: 1,
						frames: [
							{ source: "$primary", startSeconds: 0, durationSeconds: 0.25 },
							{ source: "z.png", startSeconds: 0.25, durationSeconds: 0.25 },
							{ source: "a.png", startSeconds: 0.5, durationSeconds: 0.5 },
						],
						repeat: { kind: "infinite" },
						completion: "freeze-last",
					},
					resources: ["z", "a"].map((name, index) => ({
						...createReleaseFile({
							checksumSha256: String(index + 1).repeat(64),
							fileName: `${name}.png`,
						}),
						resourceName: `${name}.png`,
					})),
				},
			}),
		});

		expect(runtimePackage?.resources).toMatchObject([
			{ checksumSha256: "1".repeat(64), sourceUrl: "z.png" },
			{ checksumSha256: "2".repeat(64), sourceUrl: "a.png" },
		]);
	});

	it("refuses a runtime package it cannot validate", () => {
		const selection = createReleaseSelection({
			id: "101",
			runtimePackage: { descriptor: { kind: "unknown" }, resources: [] },
		});

		expect(() => buildStickerLabReleaseImport({ selection })).toThrow();
	});
});

describe("internal gallery messages", () => {
	it("explains every error code differently", () => {
		const messages = Object.keys(ERROR_CODES).map((code) =>
			stickerLabReleaseMessage({ code: code as StickerLabReleaseErrorCode })
		);

		expect(new Set(messages).size).toBe(messages.length);
		for (const message of messages) expect(message).toMatch(/\p{Script=Han}/u);
	});
});
