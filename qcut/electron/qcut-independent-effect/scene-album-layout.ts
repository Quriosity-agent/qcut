import { cardCamera, cardFrame } from "./scene-card-camera.js";
import { sceneFaces } from "./scene-surface.js";

const stripCamera = cardCamera({ x: 10, y: 20, z: 10 });
const strips = Array.from({ length: 100 }, (_, i) => {
	const lane = Math.floor(i / 20);
	return {
		x: [0, -11, 11, -22, 22][lane],
		z: ((i % 20) - 9) * 11,
		pitch: -Math.PI / 2,
		light: i % 10,
	};
});
export function stripFrame({ ms }: { ms: number }) {
	const t = ms <= 110 ? 0 : Math.min(1, (ms - 100) / 5800);
	const progress = t < 0.5 ? 16 * t ** 5 : 1 - 16 * (1 - t) ** 5;
	const offset = 55 - 110 * progress;
	const cards = strips.map((p) => ({
		...p,
		z: p.z + (Math.abs(p.x) === 11 ? -offset : offset),
	}));
	return cardFrame({ camera: stripCamera, cards });
}
export function sliceFrame({ ms }: { ms: number }) {
	const camera = cardCamera({ z: 10 + (ms <= 10 ? 2.64 : ms) / 500 });
	const rows = camera({ light: 0 });
	for (let z = 1; z <= 10; z++) {
		const odd = z % 2 === 1,
			index = Math.floor((z - 1) / 2);
		const start = z === 10 ? 4500 : index * 1000,
			span = z === 10 ? 500 : 1000;
		const light = (index + (odd ? 1 : 6)) % 10;
		// Pending halves are primed from the last scheduled group back to the first.
		const priority =
			z === 10 ? 0 : z === 9 ? 2 : 4 * (4 - index) + (odd ? 0 : 2);
		for (let side = 0; side < 2; side++) {
			const elapsed =
				ms <= start + 10 ? 2 + 0.04 * (priority + side) : ms - start;
			const x =
				elapsed >= span ? 0 : (side ? 5 : -5) * 2 ** ((-10 * elapsed) / span);
			rows.push(...camera({ x, y: odd ? x : -x, z, light }));
		}
	}
	return rows;
}
export function sliceFaces() {
	const { points } = sceneFaces({ count: 22 });
	const indices = [0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5];
	for (let i = 0; i < 10; i++) {
		const base = 8 + i * 8;
		const pair = i % 2 === 0 ? [1, 0, 3, 4, 6, 7] : [3, 1, 2, 5, 4, 6];
		for (const v of pair) indices.push(base + v);
	}
	return { points, indices: Buffer.from(new Uint16Array(indices).buffer) };
}
