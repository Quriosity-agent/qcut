import { createHash } from "node:crypto";
import { createJianyingFilterLocalRenderSession } from "../jianying-filter-local-runtime/render.js";
import { inspectJianyingFilterLocalRuntime } from "../jianying-filter-local-runtime/runtime-discovery.js";
import type { IndependentFilterRequest } from "./contract.js";
import { independentGraphPackageRoot } from "./graph-data.js";
import type { IndependentGraphProfile } from "./graph-profiles.js";

export interface SkinMaskFrame {
	width: number;
	height: number;
	bytes: Uint8Array;
	orientation: "bottom-left" | "top-left";
	// Half-open foreground edges before the coverage kernel. Null means no subject.
	subjectBounds?: {
		left: number;
		top: number;
		right: number;
		bottom: number;
	} | null;
}

export interface SkinMaskSource {
	readonly provider?: import("./skin-provider.js").FilterSkinProvider;
	render: (request: IndependentFilterRequest) => Promise<SkinMaskFrame>;
	dispose: () => Promise<void>;
}

export function encodeSkinMask({ mask }: { mask: SkinMaskFrame }) {
	if (
		!Number.isInteger(mask.width) ||
		!Number.isInteger(mask.height) ||
		mask.width < 1 ||
		mask.height < 1 ||
		mask.width > 2048 ||
		mask.height > 2048 ||
		!(mask.bytes instanceof Uint8Array) ||
		mask.bytes.length !== mask.width * mask.height ||
		!["bottom-left", "top-left"].includes(mask.orientation)
	)
		throw new Error(
			"Invalid local skin mask. Rendering cannot substitute a heuristic."
		);
	const header = Buffer.alloc(8);
	header.writeUInt32LE(mask.width, 0);
	header.writeUInt32LE(mask.height, 4);
	const pixels = Buffer.from(mask.bytes);
	if (mask.orientation === "top-left") {
		for (let y = 0; y < mask.height; y++)
			pixels.set(
				mask.bytes.subarray(y * mask.width, (y + 1) * mask.width),
				(mask.height - 1 - y) * mask.width
			);
	}
	return Buffer.concat([header, pixels]);
}

export function createLocalSkinMaskSource({
	profile,
	createSession = createJianyingFilterLocalRenderSession,
	inspectRuntime = inspectJianyingFilterLocalRuntime,
	resolvePackage = independentGraphPackageRoot,
}: {
	profile: IndependentGraphProfile;
	createSession?: typeof createJianyingFilterLocalRenderSession;
	inspectRuntime?: typeof inspectJianyingFilterLocalRuntime;
	resolvePackage?: typeof independentGraphPackageRoot;
}): SkinMaskSource {
	return createSequencedSkinMaskSource({
		async open({ width, height, rgba }) {
			const [runtime, packagePath] = await Promise.all([
				inspectRuntime(),
				resolvePackage({ profile }),
			]);
			const session = await createSession({
				resourceId: profile.resourceId,
				packagePath,
				width,
				height,
				bootstrapRgba: rgba,
				runtime,
				mode: "portrait",
			});
			return {
				async render({ rgba, timestampSeconds = 0 }) {
					const result = await session.render({ rgba, timestampSeconds });
					if (!result.mask)
						throw new Error("Local model returned no skin mask.");
					return result.mask;
				},
				dispose: () => session.dispose(),
			};
		},
	});
}

export function createSequencedSkinMaskSource({
	open,
	provider,
}: {
	open: (request: IndependentFilterRequest) => Promise<SkinMaskSource>;
	provider?: SkinMaskSource["provider"];
}): SkinMaskSource {
	let session: SkinMaskSource | undefined;
	let previous:
		| { key: string; time: number; hash: string; mask: SkinMaskFrame }
		| undefined;
	let disposed = false;
	const release = async () => {
		const old = session;
		session = undefined;
		previous = undefined;
		await old?.dispose();
	};
	let busy = false;
	async function renderOne(request: IndependentFilterRequest) {
		if (disposed) throw new Error("Skin mask source is disposed.");
		const {
			width,
			height,
			rgba,
			sourceKey = "",
			timestampSeconds = 0,
		} = request;
		const key = `${width}x${height}\0${sourceKey}`;
		const hash = createHash("sha256").update(rgba).digest("hex");
		if (
			previous &&
			previous.key === key &&
			previous.time === timestampSeconds &&
			previous.hash === hash
		)
			return { ...previous.mask, bytes: new Uint8Array(previous.mask.bytes) };
		const discontinuity =
			previous &&
			(previous.key !== key ||
				timestampSeconds < previous.time ||
				(timestampSeconds === previous.time && hash !== previous.hash));
		if (discontinuity) await release();
		if (disposed) throw new Error("Skin mask source is disposed.");
		try {
			if (!session) {
				const created = await open(request);
				if (disposed) {
					await created.dispose();
					throw new Error("Skin mask source is disposed.");
				}
				session = created;
			}
			const result = await session.render(request);
			if (disposed) throw new Error("Skin mask source is disposed.");
			encodeSkinMask({ mask: result });
			const mask = { ...result, bytes: result.bytes.slice() };
			previous = { key, time: timestampSeconds, hash, mask };
			return { ...mask, bytes: new Uint8Array(mask.bytes) };
		} catch (error) {
			await release().catch(() => {});
			throw error;
		}
	}
	return {
		provider,
		async render(request) {
			if (busy) throw new Error("Skin mask source is busy.");
			busy = true;
			try {
				return await renderOne(request);
			} finally {
				busy = false;
			}
		},
		async dispose() {
			disposed = true;
			await release();
		},
	};
}
