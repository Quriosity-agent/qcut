import { sequenceFrameIndex } from "./sequence.js";
import { seekFaceTime } from "./seek-face.js";
import type { FacePropSample } from "./face-prop-transform.js";
import type { FaceCaptionProfile } from "./face-caption.js";
import { streamIndex } from "./seek-stream.js";

const layers = {
	comic: [[-0.3, 0.1, 1.2, 2.3]],
	praise: [
		[-0.2, -0.6, 1.2, 2.3],
		[-0.8, 0.03, 0.6, 5],
		[0.6, 0.03, 0.6, 5],
	],
	devil: [
		[0, 0.2, 1.6, 1.6],
		[-1, -0.1, 0.46, 5],
		[-0.2, 1.15, 0.55, 4.5],
		[1, 0, 0.45, 5],
	],
	flags: [
		[-0.75, 0.03, 0.6, 5],
		[0.8, 0.03, 0.6, 5],
	],
};
export function hasCaptionLayers({ profile }: { profile: FaceCaptionProfile }) {
	return (
		profile.streams.length === layers[profile.layout].length &&
		profile.streams.every(
			({ strips }) => strips.length === 1 && strips[0].frames > 0
		)
	);
}
function loop({
	frame,
	start,
	length,
}: {
	frame: number;
	start: number;
	length: number;
}) {
	return frame < start ? frame : start + ((frame - start) % length);
}
export function captionFrames({
	profile,
	seconds,
}: {
	profile: FaceCaptionProfile;
	seconds: number;
}) {
	const time = seekFaceTime({ seconds });
	return profile.streams.map(({ fps, strips }, i) => {
		const frames = strips[0].frames;
		switch (profile.layout) {
			case "praise":
				return Math.min(
					frames - 1,
					loop({ frame: Math.floor(time * 15), start: 7, length: 17 })
				);
			case "devil":
				return loop({
					frame: Math.floor(time * 10),
					start: i === 0 ? 8 : 5,
					length: i === 0 ? 9 : 25,
				});
			case "flags": {
				// The scene loops after the microsecond seek. Rounding the result again changes boundary frames.
				const cursor = loop({ frame: time, start: 47 / 30, length: 32 / 30 });
				return sequenceFrameIndex({
					profile: { fps, frames },
					seconds: 0,
					startOffset: cursor,
				});
			}
			default:
				return streamIndex({ fps, frames, seconds: time });
		}
	});
}
function chin({
	sample,
	width,
	height,
}: {
	sample: FacePropSample;
	width: number;
	height: number;
}) {
	const { points, yaw = 0, pitch = 0 } = sample;
	const mid = points[16],
		side = points[yaw < 0 ? 12 : 20];
	const weight = Math.abs(yaw) * 2;
	const x = Math.fround((mid.x + (side.x - mid.x) * weight) / width);
	const y = Math.fround(1 - (mid.y + (side.y - mid.y) * weight) / height);
	const chinHeight =
		(Math.hypot(mid.x - points[46].x, mid.y - points[46].y) * 26) / 14;
	const cheekWidth = Math.hypot(
		points[1].x - points[31].x,
		points[1].y - points[31].y
	);
	return {
		x: 2 * x - 1,
		y: 2 * y - 1,
		scale: Math.max(chinHeight, cheekWidth) / height / 0.263,
		lift: 0.7 * Math.sin(pitch),
	};
}
export function captionPlanes({
	sample,
	profile,
	width,
	height,
	values,
}: {
	sample: FacePropSample;
	profile: FaceCaptionProfile;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}) {
	const { layout } = profile;
	const pair = layout === "flags";
	const size = pair ? 1.26 : 0.5 + (values[0] ?? 0.5);
	const vertical = (values[pair ? 0 : 1] ?? 0.5) - 0.5,
		horizontal = (values[pair ? 1 : 2] ?? 0.5) - 0.5;
	if (!hasCaptionLayers({ profile }) || sample.points.length !== 106)
		throw new Error("Invalid face caption geometry.");
	const center = chin({ sample, width, height });
	if (!(center.scale > 0))
		return Array(profile.streams.length * 6).fill(0) as number[];
	// All four scenes share a fixed, slightly tilted projection in the chin plane.
	const a = 0.99988818,
		b = -0.008595,
		c = 0.01064083,
		d = 0.9839034;
	const det = a * d - b * c;
	const positions = layers[layout];
	return positions.flatMap(([x, y, scale, offset], i) => {
		const strip = profile.streams[i].strips[0];
		const edge = Math.max(strip.width, strip.height);
		const extent = center.scale * scale;
		const tx = (center.x * width) / height + x * extent;
		const ty =
			center.y +
			(y + center.lift * (layout === "devil" && i === 0 ? 0.2 : 1)) * extent;
		const dx = offset * horizontal + (pair ? (i === 0 ? -0.16 : 0.16) : 0);
		const dy = offset * vertical + (pair ? -0.35 : 0);
		const sx = edge / (strip.width * size * det * extent);
		const sy = edge / (strip.height * size * det * extent);
		return [
			(d * sx * width) / height,
			-b * sx,
			(b * ty - d * tx - dx * det * extent) * sx,
			(-c * sy * width) / height,
			a * sy,
			(c * tx - a * ty - dy * det * extent) * sy,
		];
	});
}
