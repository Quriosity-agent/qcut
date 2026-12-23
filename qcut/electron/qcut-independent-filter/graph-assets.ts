import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { mapWithConcurrency } from "../lib/map-with-concurrency.js";
import type {
	DualLutProfile,
	IndependentGraphProfile,
} from "./graph-profiles.js";
import { STEAM_PATHS } from "./steam-sequence.js";

export function usesCornerOverlay({ stages }: { stages?: number }) {
	return stages === 9 || stages === 11 || stages === 15 || stages === 27;
}

export function graphTiledLutPath({
	kind,
}: Pick<IndependentGraphProfile, "kind">) {
	if (kind === "steam-sequence") return "resource/images/filter.png";
	if (kind === "edge-soft-light") return "filter/filter.png";
	if (kind === "vignette" || kind === "soften") return "image/lut0.png";
	return "image/filter.png";
}

export const SOFT_ATLAS = "image/lut_soft.png";
export const SECONDARY_ATLAS = "oilPaintingTexture/image/filter.png";
export const PAPER_OVERLAY = "image/paper.png";

export const POLARIZER_LUTS = [
	"image/hightLight.png",
	"image/skinFilter.png",
] as const;
export const PARADISE_IMAGES = [
	{ path: "AmazingFeature/image/a2.png", side: 360 },
	{ path: "amazing/prefabs/BAS_AmazingFeature/image/noise.png", side: 300 },
	{
		path: "amazing/prefabs/filter_and_ui_AmazingFeature_filter_and_ui/image/filter.png",
		side: 512,
	},
] as const;

type GraphAssetProfile = Pick<
	IndependentGraphProfile,
	"kind" | "alphaWeighted" | "featureDirectory" | "maskInvariant" | "dualLut"
>;

const portraitPair: DualLutProfile = {
	format: "tiled",
	backgroundPath: "image/bgFilter.png",
	skinPath: "image/mattingFilter.png",
	backgroundStrength: 1,
	skinStrength: 1,
	clampAlpha: false,
};

// The compositor is shared. Only skin profiles use the skin segmentation worker.
export function graphLutPair({ profile }: { profile: GraphAssetProfile }) {
	return profile.kind === "portrait-dual-lut" ? portraitPair : profile.dualLut;
}

function graphAssetPaths({ profile }: { profile: GraphAssetProfile }) {
	if (profile.kind === "polarizer")
		return [graphTiledLutPath(profile), ...POLARIZER_LUTS];
	if (profile.kind === "paradise-film")
		return [
			"AmazingFeature/image/filter.png",
			...PARADISE_IMAGES.map(({ path }) => path),
		];
	if (profile.kind === "steam-sequence")
		return [
			graphTiledLutPath(profile),
			"effects/LumiLvFilter/image/filter.png",
			...STEAM_PATHS,
		];
	if (profile.kind === "film-soft-light") {
		// Omitting the two neutral passes requires an exact match for both overlays.
		return [
			"AmazingFeature/image/filter.png",
			SECONDARY_ATLAS,
			"oilPaintingTexture/image/clipname1_000.png",
			"AmazingFeature_light/image/sticker_009.png",
		];
	}
	const dual = graphLutPair({ profile });
	if (dual) {
		const { backgroundPath, skinPath, cornerStages } = dual;
		const paths = [backgroundPath, skinPath];
		if (dual.emptySaliency) paths.push("image/mattingFilter.png");
		if (usesCornerOverlay({ stages: cornerStages }))
			paths.push("image/src1.png");
		return paths;
	}
	if (profile.maskInvariant) {
		const paths = invariantAssetPaths({
			format: profile.maskInvariant,
			kind: profile.kind,
		});
		if (profile.kind === "atmospheric-blur") paths.push(SOFT_ATLAS);
		if (profile.kind === "paper-soft-light") paths.push(PAPER_OVERLAY);
		return paths;
	}
	if (profile.kind === "direct")
		return [
			profile.alphaWeighted ? "texture/filter1.3dl" : "texture/filter.3dl",
		];
	const paths = [graphTiledLutPath(profile)];
	if (profile.kind === "vignette") paths.push("image/src1.png");
	return paths;
}

export async function readGraphAssets({
	root,
	profile,
}: {
	root: string;
	profile: GraphAssetProfile;
}) {
	const paths = graphAssetPaths({ profile });
	const chunks = await mapWithConcurrency({
		items: paths,
		limit: 6,
		async task({ item: path }) {
			const file =
				profile.kind === "film-soft-light" || profile.kind === "paradise-film"
					? join(root, path)
					: join(root, profile.featureDirectory ?? "AmazingFeature", path);
			const limit = path.startsWith("seq/") ? 256 * 1024 : 16 * 1024 * 1024;
			if ((await stat(file)).size > limit)
				throw new Error("Graph asset exceeds size limit.");
			return { path, bytes: await readFile(file) };
		},
	});
	const hash = createHash("sha256");
	for (const { path, bytes } of chunks)
		hash.update(path).update("\0").update(bytes).update("\0");
	const sequence =
		profile.kind === "steam-sequence"
			? chunks.flatMap(({ path, bytes }) =>
					path.startsWith("seq/") ? [bytes] : []
				)
			: undefined;
	return { digest: hash.digest("hex"), sequence };
}

export async function hashIndependentGraphAssets({
	root,
	profile,
}: {
	root: string;
	profile: GraphAssetProfile;
}) {
	return (await readGraphAssets({ root, profile })).digest;
}

export function invariantAssetPaths({
	format,
	kind,
}: {
	format: NonNullable<IndependentGraphProfile["maskInvariant"]>;
	kind: IndependentGraphProfile["kind"];
}) {
	if (kind === "atmospheric-blur")
		return ["image/lut_bg.png", "image/lut_skin.png"];
	return format !== "tiled"
		? ["texture/filter_bg.3dl.vf", "texture/filter_skin.3dl.vf"]
		: ["image/filter_bg.png", "image/filter_skin.png"];
}
