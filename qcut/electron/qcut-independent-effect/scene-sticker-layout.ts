import type { SeekFaceProfile } from "./seek-face.js";
import {
	estimateFaceCamera,
	projectFacePlane,
	type FacePropSample,
	type Layout,
} from "./face-prop-transform.js";
import { streamIndex } from "./seek-stream.js";

export interface SceneStickerProfile
	extends Omit<SeekFaceProfile, "rig" | "kind" | "requiresMatte"> {
	kind: "face-scene";
	requiresMatte: false;
	layout: "bunny" | "bitter" | "sweet";
	sceneCamera: "sprite" | "vertical";
}
interface Scene {
	profile: SceneStickerProfile;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}
type Camera = ReturnType<typeof estimateFaceCamera>;
const ratios = [9 / 16, 3 / 4, 1, 4 / 3, 16 / 9];
const bearPositions = [
	[-1.839, 4.368, 2.184, 0.575, -2.184, -1.724, 1.149, -3.563],
	[-2.989, 4.253, 3.218, 2.184, -3.218, -2.299, 2.299, -4.023],
	[-4.126, 4.052, 4.201, 2.193, -4.126, -3.903, 3.16, -3.903],
	[-5.465, 3.755, 5.911, 2.788, -6.134, -2.639, 5.019, -4.052],
	[-7.249, 3.606, 7.77, 2.937, -7.993, -3.68, 6.506, -3.606],
];

export function sceneStickerFrames({
	profile,
	seconds,
}: {
	profile: SceneStickerProfile;
	seconds: number;
}) {
	return profile.streams.map(({ fps, strips, hold }, i) => {
		const time =
			profile.layout === "bitter" && i === 3 && seconds > 1.9375
				? 1.9375 + ((seconds - 1.9375) % 2.9375)
				: seconds;
		return streamIndex({ seconds: time, fps, frames: strips[0].frames, hold });
	});
}

function flat({
	x = 0,
	y = 0,
	sx,
	sy,
}: {
	x?: number;
	y?: number;
	sx: number;
	sy: number;
}) {
	return [1 / sx, 0, -x / sx, 0, 1 / sy, -y / sy, 0, 0, 1];
}
function bunnyDecorations({ width, height, values, profile }: Scene) {
	const aspect = width / height;
	const bucket = ratios.findIndex(
		(ratio, j) =>
			j === ratios.length - 1 || aspect < (ratio + ratios[j + 1]) * 0.5
	);
	const points = bearPositions[bucket];
	const size = 0.2 + 0.8 * (values[1] ?? 0.5) * aspect;
	const y = Math.sqrt(3) / 10;
	const x = y / aspect;
	const strips = profile.streams.slice(1, 5);
	return [
		...strips.map(({ strips }, i) => {
			const image = strips[0];
			return flat({
				x: points[2 * i] * x,
				y: points[2 * i + 1] * y,
				sx: (x * size * image.width) / 100,
				sy: (y * size * image.height) / 100,
			});
		}),
		flat({
			sx: Math.max(1, 510 / 961 / aspect),
			sy: Math.max(1, (aspect * 961) / 510),
		}),
	];
}

function words({ profile, values }: Scene): Layout[] {
	const sweet = profile.layout === "sweet";
	const y = 20 * ((values[0] ?? 0.5) - 0.5) + (sweet ? 1 : 0);
	const x =
		10 * ((values[1] ?? (sweet ? 0.6 : 0.55)) - 0.5) + (sweet ? 3 : 3.6);
	const size = (sweet ? 1 : 2) + (values[2] ?? 0.5) * (sweet ? 8 : 12);
	const pair = [x, -x].map(
		(offset): Layout => ({
			offset: [offset, y, 3],
			scale: [size, size],
			shift: [0, sweet ? 0 : 0.5],
		})
	);
	return sweet
		? [{ offset: [0, -1, 3], scale: [10, 10] }, ...pair]
		: [...pair, { offset: [0, 5.5, 3], scale: [8, 8] }];
}

export function sceneStickerLayout({ profile, width, height, values }: Scene) {
	const scene = { profile, width, height, values };
	const bunny = profile.layout === "bunny";
	const attached: Layout[] = bunny
		? [{ offset: [0, 14.2, 0], scale: [16, 8.24], stretch: true }]
		: words(scene);
	const fixed = bunny ? bunnyDecorations(scene) : [];
	const count = attached.length + fixed.length;
	if (count + Number(!bunny) !== profile.streams.length)
		throw new Error("Unexpected scene sticker stream count.");
	const project = ({ camera }: { camera: Camera }) => [
		...attached.flatMap((placement, i) =>
			camera
				? projectFacePlane({
						camera,
						placement,
						width,
						height,
						strip: profile.streams[i].strips[0],
						verticalFov: profile.sceneCamera === "vertical",
					}).rows
				: Array<number>(9).fill(0)
		),
		...fixed.flat(),
	];
	return {
		count,
		project: ({ sample }: { sample: FacePropSample | null }) =>
			project({
				camera: sample?.camera
					? estimateFaceCamera({ width, height, sample })
					: null,
			}),
	};
}
