import {
	estimateFaceCamera,
	projectFacePlane,
	type FacePropSample,
	type Layout,
} from "./face-prop-transform.js";
import type { LiquifyProfile } from "./liquify-assets.js";
import { facePlanes } from "./face-capture.js";
import { streamIndex } from "./seek-stream.js";

// The attachment point is expressed in sprite UVs and can fall outside the image.
const drops = [
	[3.4, -8.3, 0.9, 0.02802234, 0.406006, 0.759784],
	[4.6, 1, 2.6, 0.02369185, -0.197784, 0.855058],
	[1, 3.3, 3.9, 0.02467269, 0.605591, 0.0281],
	[-1, 1.2, 2.8, 0.02690202, 0.494476, 0.451905],
	[-3.7, 3.1, 2.9, 0.02802234, 0.616974, -0.282185],
	[-2.8, -5, 3.4, 0.02261093, 1.675232, 0.45731],
] as const;

export function liquifyOverlay({
	profile,
	width,
	height,
}: {
	profile: LiquifyProfile;
	width: number;
	height: number;
}) {
	if (profile.overlay === "wilt") {
		if (profile.streams.length !== 1)
			throw new Error("Expected a single flower texture.");
		return ({
			sample,
		}: {
			sample: FacePropSample | null;
			seconds: number;
		}) => ({
			planes: facePlanes({
				sample,
				width,
				height,
				slots: 3,
				strip: profile.streams[0].strips[0],
				layout: () => ({
					offset: [4.7, 8.2, 0.3],
					scale: [(158 * 0.015) / 2, (345 * 0.015) / 2],
					stretch: true,
					shift: [1 - 2 * 0.406006, 1 - 2 * 0.759784],
				}),
			}),
			indices: [0],
		});
	}
	if (profile.overlay !== "drops" || profile.streams.length !== drops.length)
		throw new Error("Unexpected liquify overlay.");
	const attachments = drops.map(([x, y, z, pitch, ax, ay], i) => {
		const { strips, fps } = profile.streams[i];
		const strip = strips[0];
		const placement: Layout = {
			offset: [x, y, z],
			scale: [(strip.width * pitch) / 2, (strip.height * pitch) / 2],
			stretch: true,
			shift: [1 - 2 * ax, 1 - 2 * ay],
		};
		return { placement, strip, fps, speed: i === 0 ? 0.7 : 1 };
	});
	return ({
		sample,
		seconds,
	}: {
		sample: FacePropSample | null;
		seconds: number;
	}) => {
		const camera = sample?.camera
			? estimateFaceCamera({ sample, width, height })
			: null;
		const planes = attachments.flatMap(({ placement, strip }) =>
			camera
				? projectFacePlane({ camera, placement, width, height, strip }).rows
				: Array<number>(9).fill(0)
		);
		const indices = attachments.map(({ strip, fps, speed }) =>
			streamIndex({ seconds, fps, speed, frames: strip.frames })
		);
		return { planes, indices };
	};
}
