import { eyeOpening, eyeCamera, hiddenEyePlane } from "./eye-pose.js";
import {
	projectFaceMesh,
	storedFaceCamera,
	type FacePropSample,
} from "./face-prop-transform.js";
import { rotate, type Basis, type Vec } from "./face-rotation.js";
import { luaRandom } from "./lua-random.js";

interface Canvas {
	width: number;
	height: number;
}
type Camera = ReturnType<typeof storedFaceCamera>;
export const heartsPerEye = 25;
const beamOffsets: Vec[] = [
	[3.12, 1.14, 3.5],
	[-3.08, 1.14, 3.5],
];
const hidden = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 2, 0, 1];
const hiddenLight = [...hidden, ...hidden];

export function heartDepths({ speed }: { speed: number }) {
	const depths = Float32Array.from({ length: heartsPerEye }, (_, i) => i * 6);
	let lastTime = 0;
	return ({
		seconds,
		present = true,
	}: {
		seconds: number;
		present?: boolean;
	}) => {
		// Each detection advances one authored step, even at repeated timestamps.
		const step = 1.8 * Math.fround(speed) * (seconds < lastTime ? -1 : 1);
		lastTime = seconds;
		if (!present) return depths;
		for (const [i, z] of depths.entries()) {
			const next = z + step;
			depths[i] = next > 150 ? 0 : next < 0 ? 150 : next;
		}
		return depths;
	};
}

// Tiny rotations on the sprite parents are amplified by the 500x beam depth.
const heartAxes = [
	rotate({ x: 0.00002235174, y: 0.00002980232 }),
	rotate({ x: 0.00001117587, y: 0.00005463758 }),
].map((axes): Basis => {
	const scale = ({ axis: [x, y, z] }: { axis: Vec }): Vec => [
		x * 0.3,
		y * 0.3,
		z * 500,
	];
	return [
		scale({ axis: axes[0] }),
		scale({ axis: axes[1] }),
		scale({ axis: axes[2] }),
	];
});
function heartColumns({
	width,
	height,
	camera,
	side,
	depths,
}: Canvas & {
	camera: Camera;
	side: number;
	depths: Float32Array;
}) {
	const planeCamera = eyeCamera({
		camera,
		offset: beamOffsets[side],
		local: heartAxes[side],
	});
	const base = projectFaceMesh({
		width,
		height,
		camera: planeCamera,
		offset: [0, 0, 0],
		scale: [3, 3, 0.002],
	});
	const columns: number[] = [];
	for (const depth of depths) {
		const scale = 0.8 + 0.005 * Math.min(80, depth);
		for (let k = 0; k < 8; k++) columns.push(base[k] * scale);
		for (let k = 0; k < 4; k++)
			columns.push(base[12 + k] + base[8 + k] * depth);
	}
	return columns;
}

function lineColumns({ width, height, camera }: Canvas & { camera: Camera }) {
	const rotated = eyeCamera({
		camera,
		offset: [0, 1.256, 3.333],
		local: rotate({ z: Math.PI / 150 }),
	});
	const matrix = projectFaceMesh({
		width,
		height,
		camera: rotated,
		offset: [0, 0, 0],
		scale: [8, 8, 1],
	});
	return [...matrix.slice(0, 8), ...matrix.slice(12)];
}

export function laserMotion({
	width,
	height,
	speed,
}: Canvas & { speed?: number }) {
	const hearts = speed !== undefined;
	const advance = hearts ? heartDepths({ speed }) : undefined;
	// Native seeds the streak with wall time. Give each session a repeatable local stream.
	const random = luaRandom();
	const empty = Array.from({ length: hearts ? heartsPerEye * 2 : 1 }).flatMap(
		() => hiddenEyePlane
	);
	let previousDepth = hearts ? -36.4563408 : -46.1515503;
	let frame = 0;
	return ({
		sample,
		seconds,
	}: {
		sample: FacePropSample | null;
		seconds: number;
	}) => {
		frame += 1;
		const line = !hearts && (frame % 4.001 < 2 || random() > 0.5);
		const depths = advance?.({ seconds, present: !!sample });
		if (!sample)
			return { beams: hiddenLight, sprites: empty, center: [0.5, 0.5] };
		const { landmarks } = sample;
		if (
			!sample.camera ||
			sample.points.length < 174 ||
			landmarks?.length !== 106
		)
			throw new Error("Missing laser eye pose.");
		const camera = storedFaceCamera({ matrix: sample.camera });
		const center = [78, 79, 43].reduce(
			([x, y], index) => {
				const p = landmarks[index];
				return [x + p.x / (3 * width), y - p.y / (3 * height)];
			},
			[0, 1]
		);
		// The script reads the last published transform before advancing the current pose.
		const threshold =
			0.3 + 0.7 * Math.max(0, Math.min(1, (previousDepth + 50) / 20));
		previousDepth = camera.origin[2] + 10;
		const active = [true, false].map(
			(right) => eyeOpening({ width, height, sample, right }) >= threshold
		);
		const radius = hearts ? 0.3 : 0.1;
		const beams = beamOffsets.flatMap((offset, side) => {
			if (!active[side] || (!hearts && side === 1)) return hidden;
			return projectFaceMesh({
				width,
				height,
				camera,
				offset,
				scale: [radius, radius, 500],
			});
		});
		if (!depths)
			return {
				beams,
				center,
				sprites: line ? lineColumns({ width, height, camera }) : empty,
			};
		const sprites = active.flatMap((visible, side) =>
			visible
				? heartColumns({ width, height, camera, side, depths })
				: empty.slice(0, heartsPerEye * 12)
		);
		return { beams, center, sprites };
	};
}
