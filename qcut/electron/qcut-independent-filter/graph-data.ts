import { createHash } from "node:crypto";
import { readFile, readdir, realpath, stat } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import {
	graphLutPair,
	graphTiledLutPath,
	invariantAssetPaths,
	PAPER_OVERLAY,
	PARADISE_IMAGES,
	POLARIZER_LUTS,
	readGraphAssets,
	SECONDARY_ATLAS,
	SOFT_ATLAS,
	usesCornerOverlay,
} from "./graph-assets.js";
export { hashIndependentGraphAssets } from "./graph-assets.js";
import type { JianyingFilterCatalogCard } from "../jianying-filter/jianying-filter-catalog-export.js";
import {
	decodeVfCube,
	jianyingFilterCacheRoots,
} from "../native-pipeline/filters/filter-lab-lut.js";
import { loadTiledLutCube } from "../native-pipeline/filters/filter-lab-tiled-lut.js";
import { parseAdobeThreeDl } from "./adobe-three-dl.js";
import { loadDualLutCube } from "./dual-lut-data.js";
import {
	findIndependentGraphProfile,
	type IndependentGraphProfile,
} from "./graph-profiles.js";
import { encodeIndependentCube, type IndependentCube } from "./lut-data.js";
import { loadParadiseTextures } from "./paradise-textures.js";
import { STEAM_PATHS } from "./steam-sequence.js";

export interface IndependentGraphData {
	profile: IndependentGraphProfile;
	cube: IndependentCube;
	skinCube?: IndependentCube;
	sequence?: readonly Buffer[];
	paradiseImages?: readonly Uint8Array[];
	polarizerCubes?: readonly IndependentCube[];
	overlay?: { width: number; height: number; rgba: Uint8Array };
}

export function supportsIndependentGraph({
	card,
}: {
	card: JianyingFilterCatalogCard;
}) {
	const profile = card.version
		? findIndependentGraphProfile({
				identity: { resourceId: card.resourceId, version: card.version },
			})
		: undefined;
	if (!profile) return false;
	const allowedRequirements = ["blit"];
	if (profile.kind === "portrait-dual-lut") allowedRequirements.push("matting");
	if (profile.dualLut?.emptySaliency)
		allowedRequirements.push("matting", "scene_recognition", "script");
	if (profile.kind === "polarizer")
		allowedRequirements.push("matting", "sky_seg");
	if (profile.dualLut || profile.maskInvariant)
		allowedRequirements.push("skin_seg");
	if (
		profile.dualLut ||
		profile.maskInvariant ||
		profile.kind === "film-soft-light"
	)
		allowedRequirements.push("face");
	if (profile.dualLut)
		allowedRequirements.push("ext_texture_producer", "texture_blit");
	return Boolean(
		card.available &&
			card.cacheStatus === "cached" &&
			card.version &&
			!card.sdkModel &&
			!card.requirements?.some((value) => !allowedRequirements.includes(value))
	);
}

export async function hashIndependentGraphControls({ root }: { root: string }) {
	const entries = await readdir(root, { recursive: true, withFileTypes: true });
	if (entries.length > 5000 || entries.some((entry) => entry.isSymbolicLink()))
		throw new Error("Unsafe or oversized independent graph package.");
	const paths = entries
		.filter((entry) => entry.isFile())
		.map((entry) => relative(root, join(entry.parentPath, entry.name)))
		.filter((path) =>
			/\.(lua|xshader|frag|vert|scene|material|rt|texture|json|config)$/.test(
				path
			)
		)
		.sort();
	const sizes = await Promise.all(
		paths.map(async (path) => (await stat(join(root, path))).size)
	);
	if (
		sizes.some((size) => size > 2 * 1024 * 1024) ||
		sizes.reduce((sum, size) => sum + size, 0) > 32 * 1024 * 1024
	)
		throw new Error("Graph control files exceed size limits.");
	const chunks = await Promise.all(
		paths.map(async (path) => ({
			path,
			bytes: await readFile(join(root, path)),
		}))
	);
	const hash = createHash("sha256");
	for (const { path, bytes } of chunks)
		hash.update(path).update("\0").update(bytes).update("\0");
	return hash.digest("hex");
}

async function verifiedGraphPackage({
	profile,
}: {
	profile: IndependentGraphProfile;
}) {
	const roots = [...new Set(jianyingFilterCacheRoots().map(dirname))].reverse();
	const candidates = roots.flatMap((root) =>
		["artistEffect", "effect"].map((container) =>
			join(root, container, profile.resourceId, profile.version)
		)
	);
	const existing = await Promise.all(
		candidates.map(async (path) => {
			try {
				return (await stat(path)).isDirectory() ? path : null;
			} catch {
				return null;
			}
		})
	);
	const root = existing.find(Boolean);
	if (!root)
		throw new Error("Independent graph package is not cached locally.");
	const resolved = await realpath(root);
	const parent = await realpath(dirname(root));
	if (!resolved.startsWith(parent + sep))
		throw new Error("Graph package escapes its cache.");
	if ((await hashIndependentGraphControls({ root })) !== profile.controlHash)
		throw new Error(
			"Independent graph controls changed. This package needs revalidation."
		);
	const { digest, sequence } = await readGraphAssets({ root, profile });
	if (digest !== profile.assetHash)
		throw new Error(
			"Independent graph assets changed. Restore the verified private package."
		);
	return { root, sequence };
}

export async function independentGraphPackageRoot({
	profile,
}: {
	profile: IndependentGraphProfile;
}) {
	return (await verifiedGraphPackage({ profile })).root;
}

export async function loadIndependentGraph({
	card,
}: {
	card: JianyingFilterCatalogCard;
}): Promise<IndependentGraphData> {
	if (!supportsIndependentGraph({ card }))
		throw new Error("Unsupported independent graph identity.");
	const profile = findIndependentGraphProfile({
		identity: { resourceId: card.resourceId, version: card.version! },
	})!;
	const { root, sequence } = await verifiedGraphPackage({ profile });
	const feature = join(root, profile.featureDirectory ?? "AmazingFeature");
	const dual = graphLutPair({ profile });
	if (dual) {
		const cubes = await Promise.all(
			[dual.backgroundPath, dual.skinPath].map((path) =>
				loadDualLutCube({
					filePath: join(feature, path),
					format: dual.format,
				})
			)
		);
		const [cube, skinCube] = cubes;
		if (!cube || !skinCube) throw new Error("Invalid dual LUT dimensions.");
		if (!usesCornerOverlay({ stages: dual.cornerStages }))
			return { profile, cube, skinCube };
		const overlay = await loadGraphOverlay({ feature });
		return { profile, cube, skinCube, overlay };
	}
	if (profile.maskInvariant) {
		const paths = invariantAssetPaths({
			format: profile.maskInvariant,
			kind: profile.kind,
		});
		const [background, skin] = await Promise.all(
			paths.map((path) => readFile(join(feature, path)))
		);
		if (profile.maskInvariant === "skin-only-vf") {
			const cube = decodeVfCube({ data: skin });
			if (!cube || cube.size !== 64)
				throw new Error("Invalid skin-only VF cube.");
			return { profile, cube };
		}
		if (!background.equals(skin))
			throw new Error("Mask-invariant LUTs no longer match.");
		const cube =
			profile.maskInvariant === "vf"
				? decodeVfCube({ data: background })
				: await loadTiledLutCube({ filePath: join(feature, paths[0]) });
		if (!cube) throw new Error("Invalid mask-invariant LUT.");
		if (
			profile.kind === "paper-soft-light" ||
			profile.kind === "atmospheric-blur"
		)
			return {
				profile,
				cube,
				overlay: await loadGraphOverlay({
					feature,
					relativePath:
						profile.kind === "atmospheric-blur" ? SOFT_ATLAS : PAPER_OVERLAY,
				}),
			};
		return { profile, cube };
	}
	if (profile.kind === "direct") {
		const path = join(
			feature,
			profile.alphaWeighted ? "texture/filter1.3dl" : "texture/filter.3dl"
		);
		if ((await stat(path)).size > 16 * 1024 * 1024)
			throw new Error("3DL file too large.");
		return {
			profile,
			cube: parseAdobeThreeDl({ text: await readFile(path, "utf8") }),
		};
	}
	const cube = await loadTiledLutCube({
		filePath: join(feature, graphTiledLutPath(profile)),
	});
	if (!cube) throw new Error("Independent graph LUT is invalid.");
	if (sequence) return { profile, cube, sequence };
	if (profile.kind === "polarizer") {
		const polarizerCubes = await Promise.all(
			POLARIZER_LUTS.map(async (path) => {
				const item = await loadTiledLutCube({ filePath: join(feature, path) });
				if (!item || item.size !== 64)
					throw new Error("Invalid polarizer atlas.");
				return item;
			})
		);
		return { profile, cube, polarizerCubes };
	}
	if (profile.kind === "paradise-film") {
		const paradiseImages = await loadParadiseTextures({ root });
		return { profile, cube, paradiseImages };
	}
	if (profile.kind === "film-soft-light")
		return {
			profile,
			cube,
			overlay: await loadGraphOverlay({
				feature: root,
				relativePath: SECONDARY_ATLAS,
			}),
		};
	if (profile.kind !== "vignette") return { profile, cube };
	return { profile, cube, overlay: await loadGraphOverlay({ feature }) };
}
async function loadGraphOverlay({
	feature,
	relativePath = "image/src1.png",
}: {
	feature: string;
	relativePath?: string;
}) {
	const path = join(feature, relativePath);
	if ((await stat(path)).size > 16 * 1024 * 1024)
		throw new Error("Overlay file too large.");
	const image = await loadImage(await readFile(path));
	if (
		image.width > 4096 ||
		image.height > 4096 ||
		image.width * image.height > 4096 * 4096
	)
		throw new Error("Overlay dimensions are unsupported.");
	const canvas = createCanvas(image.width, image.height);
	const context = canvas.getContext("2d");
	context.drawImage(image, 0, 0);
	return {
		width: image.width,
		height: image.height,
		rgba: new Uint8Array(
			context.getImageData(0, 0, image.width, image.height).data
		),
	};
}

export function encodeIndependentGraph({
	graph,
}: {
	graph: IndependentGraphData;
}) {
	const portrait = graph.profile.kind === "portrait-dual-lut";
	if (
		portrait &&
		(graph.profile.dualLut ||
			graph.profile.maskInvariant ||
			graph.profile.alphaWeighted ||
			graph.cube.size !== 64 ||
			graph.skinCube?.size !== 64)
	)
		throw new Error("Invalid portrait LUT pair.");
	const atmosphere = graph.profile.kind === "atmospheric-blur";
	const vintage = graph.profile.kind === "vintage-detail";
	const customKind = vintage ? 21 : 20;
	const kind =
		atmosphere || vintage
			? customKind
			: [
					"direct",
					"sharpen",
					"vignette",
					"soften",
					"detail-chain",
					"tiled-alpha",
					"spring",
					"edge-camera",
					"edge-glow",
					"mask-invariant",
					"mask-invariant-sharpen",
					"skin-dual-lut",
					"edge-soft-light",
					"film-soft-light",
					"paper-soft-light",
					"steam-sequence",
					"vinyl-grain",
					"paradise-film",
					"polarizer",
				].indexOf(portrait ? "skin-dual-lut" : graph.profile.kind);
	if (kind < 0 || ![0.5, 1].includes(graph.profile.corner))
		throw new Error("Invalid independent graph configuration.");
	const skinOnly = graph.profile.maskInvariant === "skin-only-vf";
	if (
		skinOnly &&
		(kind !== 0 || graph.profile.alphaWeighted || graph.cube.size !== 64)
	)
		throw new Error("Invalid skin-only grade.");
	const detailCode = [undefined, "sanyo", "resample-900"].indexOf(
		graph.profile.detailVariant
	);
	if (detailCode < 0 || (detailCode !== 0 && kind !== 4))
		throw new Error("Invalid detail-chain variant.");
	const overlay = graph.overlay;
	if (
		graph.profile.kind === "vinyl-grain" &&
		(graph.cube.size !== 64 ||
			graph.profile.alphaWeighted ||
			graph.profile.maskInvariant)
	)
		throw new Error("Invalid vinyl grain graph.");
	const polarizer = graph.profile.kind === "polarizer";
	if (
		polarizer !== Boolean(graph.polarizerCubes) ||
		(polarizer &&
			(graph.cube.size !== 64 ||
				graph.profile.alphaWeighted ||
				graph.profile.maskInvariant ||
				graph.polarizerCubes?.length !== POLARIZER_LUTS.length ||
				graph.polarizerCubes.some(({ size }) => size !== 64)))
	)
		throw new Error("Invalid polarizer LUTs.");
	const paradise = graph.profile.kind === "paradise-film";
	if (
		paradise !== Boolean(graph.paradiseImages) ||
		(paradise &&
			(graph.cube.size !== 64 ||
				graph.profile.alphaWeighted ||
				graph.profile.maskInvariant ||
				graph.paradiseImages?.length !== PARADISE_IMAGES.length ||
				PARADISE_IMAGES.some(
					({ side }, i) => graph.paradiseImages?.[i]?.length !== side * side * 4
				)))
	)
		throw new Error("Invalid paradise film textures.");
	const steam = graph.profile.kind === "steam-sequence";
	if (
		steam !== Boolean(graph.sequence) ||
		(steam &&
			(graph.cube.size !== 64 ||
				graph.sequence?.length !== STEAM_PATHS.length ||
				graph.profile.alphaWeighted ||
				graph.profile.maskInvariant))
	)
		throw new Error("Invalid steam sequence graph.");
	const dual = graphLutPair({ profile: graph.profile });
	if (
		(kind === 11) !== Boolean(dual) ||
		Boolean(dual) !== Boolean(graph.skinCube)
	)
		throw new Error("Dual LUT graph requires both cubes and a model profile.");
	let dualBytes = Buffer.alloc(0);
	if (dual && graph.skinCube) {
		if (
			![dual.backgroundStrength, dual.skinStrength, dual.sharpen ?? 0].every(
				(value) => Number.isFinite(value) && value >= 0 && value <= 1
			)
		)
			throw new Error("Invalid dual LUT configuration.");
		const sampling =
			dual.format === "adobe-3dl"
				? 0
				: ["vf", "tiled", "tiled-floor"].indexOf(dual.format);
		if (sampling < 0) throw new Error("Unknown dual LUT sampling.");
		const config = Buffer.alloc(24);
		config.writeFloatLE(dual.backgroundStrength, 0);
		config.writeFloatLE(dual.skinStrength, 4);
		config.writeUInt32LE(sampling, 8);
		config.writeUInt32LE(dual.clampAlpha ? 1 : 0, 12);
		config.writeFloatLE(dual.sharpen ?? 0, 16);
		config.writeUInt32LE(graph.skinCube.size, 20);
		dualBytes = Buffer.concat([
			config,
			encodeIndependentCube({ cube: graph.skinCube }),
		]);
	}
	const stages = dual?.cornerStages;
	const light = dual?.softLight;
	if (
		dual?.grain &&
		(dual.format !== "vf" ||
			light ||
			stages ||
			dual.sharpen ||
			dual.clampAlpha ||
			!graph.profile.alphaWeighted ||
			dual.backgroundStrength !== 1 ||
			dual.skinStrength !== 1 ||
			graph.cube.size !== 64 ||
			graph.skinCube?.size !== 64)
	)
		throw new Error("Invalid dual grain graph.");
	const hasCorner = usesCornerOverlay({ stages });
	if (
		light !== undefined &&
		((light !== "half" && light !== "short-720") ||
			stages !== undefined ||
			dual?.format !== "tiled-floor" ||
			dual.sharpen ||
			dual.clampAlpha ||
			dual.backgroundStrength !== 1 ||
			dual.skinStrength !== 1 ||
			!graph.profile.alphaWeighted ||
			graph.cube.size !== 64 ||
			graph.skinCube?.size !== 64)
	)
		throw new Error("Invalid dual soft light graph.");
	if (
		stages !== undefined &&
		(![3, 9, 11, 15, 27].includes(stages) ||
			dual?.format !== "tiled" ||
			dual.sharpen ||
			graph.cube.size !== 64 ||
			graph.skinCube?.size !== 64 ||
			(hasCorner && (overlay?.width !== 720 || overlay?.height !== 720)))
	)
		throw new Error("Invalid dual corner graph.");
	if (
		kind === 13 &&
		(graph.cube.size !== 64 || overlay?.width !== 512 || overlay.height !== 512)
	)
		throw new Error("Expected a pair of 64-level LUTs.");
	const paper = graph.profile.kind === "paper-soft-light";
	if (
		paper &&
		(graph.profile.maskInvariant !== "tiled" ||
			graph.profile.alphaWeighted ||
			graph.cube.size !== 64 ||
			overlay?.width !== 800 ||
			overlay.height !== 800)
	)
		throw new Error("Invalid paper soft light graph.");
	if (
		atmosphere &&
		(graph.profile.maskInvariant !== "tiled" ||
			graph.profile.alphaWeighted ||
			graph.cube.size !== 64 ||
			overlay?.width !== 512 ||
			overlay?.height !== 512)
	)
		throw new Error("Invalid atmospheric blur atlases.");
	if (
		vintage &&
		(graph.profile.maskInvariant !== "tiled" ||
			graph.profile.alphaWeighted ||
			graph.cube.size !== 64)
	)
		throw new Error("Invalid vintage detail graph.");
	const needsOverlay =
		atmosphere || kind === 2 || kind === 13 || paper || hasCorner;
	if (!needsOverlay && overlay) throw new Error("Unexpected graph overlay.");
	if (
		needsOverlay &&
		(!overlay ||
			!Number.isInteger(overlay.width) ||
			!Number.isInteger(overlay.height) ||
			overlay.width < 1 ||
			overlay.height < 1 ||
			overlay.width > 4096 ||
			overlay.height > 4096 ||
			overlay.rgba.length !== overlay.width * overlay.height * 4)
	)
		throw new Error("Invalid graph overlay.");
	const header = Buffer.alloc(24);
	header.writeUInt32LE(kind, 0);
	header.writeUInt32LE(graph.profile.alphaWeighted ? 1 : 0, 4);
	header.writeFloatLE(graph.profile.corner, 8);
	header.writeUInt32LE(overlay?.width ?? 0, 12);
	header.writeUInt32LE(overlay?.height ?? 0, 16);
	const variant = dual?.grain
		? 64
		: light === "half"
			? 16
			: light === "short-720"
				? 17
				: (stages ?? detailCode);
	header.writeUInt32LE(skinOnly ? 1 : variant, 20);
	return Buffer.concat([
		header,
		encodeIndependentCube({ cube: graph.cube }),
		dualBytes,
		overlay?.rgba ?? new Uint8Array(),
		...(graph.paradiseImages ?? []),
		...(graph.polarizerCubes?.map((item) =>
			encodeIndependentCube({ cube: item })
		) ?? []),
	]);
}
