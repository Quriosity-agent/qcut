import { styleCapture } from "./makeup-style-stream.js";
import { qcutManagedEffectPackageRoot } from "../jianying-effect/catalog.js";
import {
	panelMeshBytes,
	panelResources,
	readPanelContour,
} from "./panel-packet.js";
import { contourScene } from "./liquify-assets.js";
import type { ExpressionStickerProfile } from "./face-expression-sticker.js";
import { dirname, join } from "node:path";
import { lstatSync } from "node:fs";
import { decodeHead, headPacketBytes } from "./effect-head.js";
import { CAMERA_BYTES } from "./effect-landmarks.js";
import { managedTrackerRoot, trackerFiles } from "./tracker-paths.js";
import { startCapture } from "./focus-stream.js";
import {
	decodeExpression,
	decodeExpressionCamera,
	expressionBytes,
	expressionPaths,
} from "./expression-stream.js";
import type { FacePropSample } from "./face-prop-transform.js";

export const styleTexture = { width: 512, height: 512, stream: true };
const poseEnd = expressionBytes + CAMERA_BYTES;
const styleStart = poseEnd + 24;
const styleBytes = styleStart + styleTexture.width * styleTexture.height * 4;

export interface StickerFace extends FacePropSample {
	eyeBlink?: boolean;
	style?: { affine: number[]; rgba: Buffer };
}

export function expressionStickerPaths({
	profile,
}: {
	profile: ExpressionStickerProfile;
}) {
	const packageRoot = qcutManagedEffectPackageRoot();
	if (!packageRoot) return;
	const resolved = expressionPaths({ projection: "vertical" });
	if (!resolved) return;
	const root = managedTrackerRoot({ feature: "effect-head" });
	if (!root) return;
	const base = dirname(resolved.script);
	const script = join(base, "effect_expression_head.py");
	const flags = [...resolved.flags, "--head-models", root];
	const files = [
		script,
		join(base, "effect_head.py"),
		join(base, "effect_baoman.py"),
		join(base, "effect_style_session.py"),
		...trackerFiles({ feature: "effect-head" }).map(({ name }) =>
			join(root, name)
		),
	];
	if (profile.layout === "pearls") {
		const folder = managedTrackerRoot({ feature: "effect-baoman" });
		if (!folder) return;
		files.push(
			...trackerFiles({ feature: "effect-baoman" }).map(({ name }) =>
				join(folder, name)
			)
		);
		flags.push("--baoman-models", folder);
	}
	const contour = panelResources({ root: resolved.root });
	if (!contour) return;
	const scene = contourScene({
		root: packageRoot,
		profile: { ...profile, kind: "face-liquify" },
	});
	files.push(
		...contour,
		join(resolved.root, "features-corners-v1.npz"),
		scene.file,
		...[
			"effect_panel_mesh",
			"features_geometry",
			"features_assets",
			"eye_support",
			"eye_trig",
		].map((name) => join(base, name + ".py"))
	);
	flags.push("--panel-mesh", scene.file, scene.sha256);
	if (
		files.some((file) => !lstatSync(file, { throwIfNoEntry: false })?.isFile())
	)
		return;
	return {
		...resolved,
		script,
		files: [...resolved.files, resolved.script, ...files],
		flags,
	};
}

export function decodeHeadExpression({
	bytes,
}: {
	bytes: Buffer;
}): StickerFace | null {
	if (bytes.length !== expressionBytes + headPacketBytes)
		throw new Error("Invalid head expression size.");
	const sample = decodeExpression({
		bytes: bytes.subarray(0, expressionBytes),
	});
	const pose = decodeHead({ bytes: bytes.subarray(expressionBytes) });
	if (!sample && !pose) return null;
	if (!sample || !pose) throw new Error("Missing tracked head geometry.");
	const { points, ...tracked } = pose;
	return { ...sample, ...tracked, landmarks: points };
}

export function decodeStyleExpression({
	bytes,
}: {
	bytes: Buffer;
}): StickerFace | null {
	if (bytes.length !== styleBytes)
		throw new Error("Invalid portrait style size.");
	const sample = decodeExpressionCamera({ bytes: bytes.subarray(0, poseEnd) });
	if (!sample) {
		if (bytes.subarray(poseEnd).some((value) => value !== 0))
			throw new Error("Orphaned portrait style.");
		return null;
	}
	const affine = Array.from({ length: 6 }, (_, i) =>
		bytes.readFloatLE(poseEnd + i * 4)
	);
	const [a, b, , d, e] = affine;
	if (!affine.every((v) => Math.abs(v) <= 65536) || a * e - b * d <= 0)
		throw new RangeError("Invalid style projection.");
	return { ...sample, style: { affine, rgba: bytes.subarray(styleStart) } };
}

export function startExpressionSticker({
	profile,
	...options
}: {
	profile: ExpressionStickerProfile;
	width: number;
	height: number;
	signal: AbortSignal;
	cameraLibrary?: string;
}) {
	const head = profile.layout === "cute";
	const resolved = expressionStickerPaths({ profile });
	if (!resolved)
		throw new Error("Install the expression sticker packs in Model Manager.");
	const offset = head ? expressionBytes + headPacketBytes : styleBytes;
	const parse = head ? decodeHeadExpression : decodeStyleExpression;
	function decode({ bytes }: { bytes: Buffer }) {
		const sample = parse({ bytes: bytes.subarray(0, offset) });
		const contour = readPanelContour({ bytes, offset, present: !!sample });
		return sample ? { ...sample, contour } : null;
	}
	return startCapture({
		...options,
		detail: true,
		mesh: true,
		projection: "vertical",
		...styleCapture({
			enabled: true,
			resolved,
			packetSize: offset + panelMeshBytes,
			decode,
		}),
	});
}
