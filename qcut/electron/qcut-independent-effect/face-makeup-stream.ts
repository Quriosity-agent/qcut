import { dirname, join } from "node:path";
import { lstatSync } from "node:fs";
import { CAMERA_BYTES, decodeLandmarks } from "./effect-landmarks.js";
import { decodeMesh, focusPaths, startCapture } from "./focus-stream.js";
import { meshLayout, vertexCount, eyeVertices } from "./tint-surface.js";
import type { FacePropSample } from "./face-prop-transform.js";

import {
	panelResources,
	panelMeshBytes,
	readPanelContour,
} from "./panel-packet.js";
import { contourScene } from "./liquify-assets.js";
import type { EyeMakeupProfile } from "./face-makeup.js";

const maskEnd = meshLayout({ crowd: true }).packetBytes;
const eyeEnd = maskEnd + meshLayout({ eyes: true }).packetBytes;
const poseEnd = eyeEnd + CAMERA_BYTES;
const packetSize = poseEnd + panelMeshBytes;

export function eyeMakeupPaths({ profile }: { profile: EyeMakeupProfile }) {
	const paths = focusPaths({ mesh: true, lumiFill: true });
	if (!paths) return;
	const files = panelResources({ root: paths.root });
	if (!files) return;
	const corners = join(paths.root, "features-corners-v1.npz");
	const artifact = lstatSync(corners, { throwIfNoEntry: false });
	if (!artifact?.isFile() || artifact.size !== 518) return;
	files.push(corners);
	const scene = contourScene({ profile: { ...profile, kind: "face-liquify" } });
	const modules = [
		"effect_panel_mesh.py",
		"features_geometry.py",
		"features_assets.py",
		"eye_support.py",
		"eye_trig.py",
		"effect_face_camera.py",
		"effect_face_epnp.py",
	].map((name) => join(dirname(paths.script), name));
	if (
		!modules.every((file) =>
			lstatSync(file, { throwIfNoEntry: false })?.isFile()
		)
	)
		return;
	return {
		...paths,
		files: [...paths.files, ...modules, ...files, scene.file],
		flags: [...paths.flags, "--makeup-surfaces", scene.file, scene.sha256],
	};
}

export function decodeEyeMakeup({
	bytes,
}: {
	bytes: Buffer;
}): FacePropSample | null {
	if (bytes.length !== packetSize)
		throw new Error("Unexpected makeup packet size.");
	const mask = decodeMesh({ bytes: bytes.subarray(0, maskEnd), crowd: true });
	const eyes = decodeMesh({
		bytes: bytes.subarray(maskEnd, eyeEnd),
		eyes: true,
	});
	const face = decodeLandmarks({ bytes: bytes.subarray(eyeEnd, poseEnd) });
	const contour = readPanelContour({ bytes, offset: poseEnd, present: !!face });
	if (!mask && !eyes && !face) return null;
	if (
		!mask ||
		!eyes ||
		!face ||
		mask.points.length / vertexCount !== eyes.points.length / eyeVertices
	)
		throw new Error("Inconsistent face and eyelid counts.");
	return {
		...face,
		contour,
		maskSurface: bytes.subarray(4, maskEnd),
		eyeSurface: bytes.subarray(maskEnd + 4, eyeEnd),
	};
}

export function startEyeMakeup({
	profile,
	width,
	height,
	signal,
	cameraLibrary,
}: {
	profile: EyeMakeupProfile;
	width: number;
	height: number;
	signal: AbortSignal;
	cameraLibrary?: string;
}) {
	const resolved = eyeMakeupPaths({ profile });
	if (!resolved)
		throw new Error(
			"Install effect-face, effect-detail and effect-mesh in Model Manager."
		);
	return startCapture({
		resolved,
		width,
		height,
		signal,
		cameraLibrary,
		projection: "sprite",
		detail: true,
		mesh: true,
		packetSize,
		decode: decodeEyeMakeup,
	});
}
