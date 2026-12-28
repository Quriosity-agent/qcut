import { styleCapture } from "./makeup-style-stream.js";
import { qcutManagedEffectPackageRoot } from "../jianying-effect/catalog.js";
import { decodePupils, pupilFiles, pupilSurface } from "./face-pupil.js";
import { dirname, join } from "node:path";
import { lstatSync } from "node:fs";
import {
	CAMERA_BYTES,
	decodePanelFaces,
	panelSlotCount,
} from "./effect-landmarks.js";
import { decodeMesh, focusPaths, startCapture } from "./focus-stream.js";
import { meshLayout, vertexCount, eyeVertices } from "./tint-surface.js";
import type { FacePropSample } from "./face-prop-transform.js";

import { panelResources, panelMeshBytes } from "./panel-packet.js";
import { contourScene } from "./liquify-assets.js";
import type { EyeMakeupProfile } from "./face-makeup.js";

const maskEnd = meshLayout({ crowd: true }).packetBytes;
const eyeEnd = maskEnd + meshLayout({ eyes: true }).packetBytes;
const packetSize = eyeEnd + panelSlotCount * (CAMERA_BYTES + panelMeshBytes);

export function eyeMakeupPaths({ profile }: { profile: EyeMakeupProfile }) {
	const root = qcutManagedEffectPackageRoot();
	if (!root) return;
	const paths = focusPaths({ mesh: true, lumiFill: true });
	if (!paths) return;
	const files = panelResources({ root: paths.root });
	if (!files) return;
	const corners = join(paths.root, "features-corners-v1.npz");
	const artifact = lstatSync(corners, { throwIfNoEntry: false });
	if (!artifact?.isFile() || artifact.size !== 518) return;
	files.push(corners);
	if (profile.booth) {
		const iris = pupilFiles(paths);
		if (!iris) return;
		files.push(...iris);
	}
	const scene = contourScene({
		root,
		profile: { ...profile, kind: "face-liquify" },
	});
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
		flags: [
			...paths.flags,
			profile.booth ? "--booth-surfaces" : "--makeup-surfaces",
			scene.file,
			scene.sha256,
		],
	};
}

export function decodeEyeMakeup({
	bytes,
	booth = false,
}: {
	bytes: Buffer;
	booth?: boolean;
}): FacePropSample | null {
	const size = booth ? pupilSurface.width * 4 : 0;
	if (bytes.length !== packetSize + size)
		throw new Error("Unexpected makeup packet size.");
	const mask = decodeMesh({ bytes: bytes.subarray(0, maskEnd), crowd: true });
	const eyes = decodeMesh({
		bytes: bytes.subarray(maskEnd, eyeEnd),
		eyes: true,
	});
	const face = decodePanelFaces({
		bytes: bytes.subarray(eyeEnd + size),
		projected: true,
		mesh: true,
	});
	const count = mask ? mask.points.length / vertexCount : 0;
	const pupilSurfaceData = booth
		? decodePupils({
				bytes: bytes.subarray(eyeEnd, eyeEnd + size),
				count,
			})
		: undefined;
	if (!mask && !eyes && !face) return null;
	if (
		!mask ||
		!eyes ||
		!face ||
		count !== eyes.points.length / eyeVertices ||
		count !== 1 + (face.peers?.length ?? 0)
	)
		throw new Error("Inconsistent face and eyelid counts.");
	return {
		...face,
		pupilSurface: pupilSurfaceData,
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
		width,
		height,
		signal,
		cameraLibrary,
		projection: profile.booth ? "base" : "sprite",
		detail: true,
		mesh: true,
		...styleCapture({
			enabled: !!profile.booth,
			resolved,
			packetSize: packetSize + (profile.booth ? pupilSurface.width * 4 : 0),
			decode: ({ bytes }) => decodeEyeMakeup({ bytes, booth: !!profile.booth }),
		}),
	});
}
