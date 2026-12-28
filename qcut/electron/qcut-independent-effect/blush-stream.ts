import {
	decodeHead,
	headPacketBytes,
	headPaths,
	startHeadCapture,
} from "./effect-head.js";
import { decodeMesh, focusPaths } from "./focus-stream.js";
import { meshLayout } from "./tint-surface.js";
import { visionFileIdentity } from "./tracker-paths.js";

const meshBytes = meshLayout({ crowd: true }).packetBytes;
export const blushPacketBytes = meshBytes + headPacketBytes;
export function blushPaths() {
	const head = headPaths();
	const mesh = focusPaths({ lumiFill: true });
	if (!head || !mesh) return;
	if (mesh.flags[0] !== "--detail-models" || mesh.flags[4] !== "--mesh-models")
		return;
	return {
		...head,
		key: [
			...head.key,
			...mesh.files.map((file) => visionFileIdentity({ file })),
		],
		flags: [...head.flags, ...mesh.flags.slice(0, 2), ...mesh.flags.slice(4)],
	};
}

export function decodeBlush({ bytes }: { bytes: Buffer }) {
	if (bytes.length !== blushPacketBytes)
		throw new Error("Unexpected head blush packet size.");
	const mesh = decodeMesh({ bytes: bytes.subarray(0, meshBytes), crowd: true });
	const face = decodeHead({ bytes: bytes.subarray(meshBytes) });
	if (!mesh && !face) return null;
	if (!mesh || !face || face.camera)
		throw new Error("Inconsistent head blush surfaces.");
	return { ...face, landmarks: face.points, points: mesh.points };
}

export function startHeadBlush(options: {
	width: number;
	height: number;
	signal: AbortSignal;
}) {
	const paths = blushPaths();
	if (!paths)
		throw new Error("Install effect-head and effect-mesh in Model Manager.");
	return startHeadCapture({
		...options,
		paths,
		packetSize: blushPacketBytes,
		decode: decodeBlush,
	});
}
