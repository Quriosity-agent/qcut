import { faceSlots, faceSurfaceVertex } from "./tint-surface.js";

// Atlas slots are cheeks, contour, three eyelid layers, two lip shapes,
// gloss or extra blush, then the separate iris and overlay textures.
type Gains = readonly [
	number,
	number,
	number,
	number,
	number,
	number,
	number,
	number,
	number,
	number,
];
const full: Gains = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
const soft: Gains = [0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8];
const muted: Gains = [0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3];

const palettes = {
	booth: [[0, 0, 0.6, 0, 0, 0.3, 0.3, 0.3, 0.75, 0], soft],
	gothic: [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0], soft],
	scar: [[1, 1, 1, 0, 1, 0.3, 0.3, 1, 1, 1], full],
	snow: [[0, 0.3, 0, 0, 0, 0, 0, 0, 0.3, 0], soft],
	tree: [muted, [0.8, 0.8, 0.8, 0.8, 0.8, 0.65, 0.65, 0.8, 0.8, 0.8]],
	cute: [
		[0.5, 1, 0, 0, 0.5, 0.35, 0.35, 0, 1, 0],
		[1, 1, 1, 1, 1, 0.8, 0.8, 1, 1, 1],
	],
	pearls: [
		[0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
		[1, 1, 1, 1, 1, 0.8, 0.8, 1, 0.75, 1],
	],
} as const satisfies Record<string, readonly [Gains, Gains]>;

export function indexedSurface({
	vertices,
	vertex = faceSurfaceVertex,
}: {
	vertices: number;
	vertex?: string;
}) {
	return vertex
		.replace("out vec2 vUv;", "out vec2 vUv; flat out int faceIndex;")
		.replace("vUv=uv;", `vUv=uv;faceIndex=gl_VertexID/${vertices};`);
}
export const slotGain = "(faceIndex<4?qClock[faceIndex]:qExtra.x)";

export function makeupMaterial({ layout }: { layout: keyof typeof palettes }) {
	const [first, second] = palettes[layout];
	const routes = Array<number>(faceSlots).fill(0);
	function weights({ index }: { index: 8 | 9 }) {
		return routes.map((route) =>
			route === 1 ? first[index] : route === 2 ? second[index] : 1
		);
	}
	return {
		update({ styles }: { styles?: readonly number[] }) {
			if (
				styles &&
				(styles.length !== faceSlots ||
					styles.some((v) => v !== 0 && v !== 1 && v !== 2))
			)
				throw new RangeError("Invalid material routes.");
			for (let i = 0; i < faceSlots; i++) routes[i] = styles?.[i] ?? 0;
		},
		// Each draw has eight clock floats. Keep the existing mouth bit in the
		// low position so five independent faces still fit in a single draw.
		clock({ opened }: { opened: readonly boolean[] }) {
			return routes.map((v, i) => 2 * v + Number(opened[i]));
		},
		iris: () => weights({ index: 8 }),
		overlay: () => weights({ index: 9 }),
		gain({ index }: { index: number }) {
			const a = first[index],
				b = second[index];
			if (a === 1 && b === 1) return "1.";
			return `(style==1?${a.toFixed(2)}:style==2?${b.toFixed(2)}:1.)`;
		},
	};
}
export type MakeupMaterial = ReturnType<typeof makeupMaterial>;
