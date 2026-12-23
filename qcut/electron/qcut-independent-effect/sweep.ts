import { sampler } from "./channel-texture.js";
import { ease, cameraPath, TRIMMED_CAMERA_PERIOD } from "./camera-path.js";
import { createRewind } from "./rewind.js";
export type SweepKind = "ad-camera" | "rewind-view";
const left = 0.24984984985,
	right = 0.74124124124;
const path = [
	cameraPath({
		start: 0.5,
		a: 0.54020687580109,
		b: 0.78293293073127,
		end: right,
	}),
	cameraPath({ start: right, a: 0.69954955174873, b: left, end: left }),
	cameraPath({ start: left, a: left, b: 0.69954955174873, end: right }),
	cameraPath({
		start: right,
		a: 0.78293293073127,
		b: 0.54020687580109,
		end: 0.5,
	}),
];
export function createSweep({
	kind,
	width,
	height,
	values = [],
}: {
	width: number;
	height: number;
	kind: SweepKind;
	values?: readonly (number | undefined)[];
}) {
	if (
		!Number.isInteger(width) ||
		!Number.isInteger(height) ||
		width < 1 ||
		height < 1
	)
		throw new RangeError("Invalid camera effect dimensions.");
	const rewind =
		kind === "rewind-view"
			? createRewind({ width, height, values })
			: undefined;
	const [speed = 1 / 3, size = 0, h = 0.5, v = 0.5] = values;
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		if (
			!Number.isFinite(seconds) ||
			seconds < 0 ||
			input.length !== width * height * 4
		)
			throw new RangeError("Invalid camera effect frame.");
		if (rewind) return rewind({ input, seconds });
		const phase =
			((Math.round(seconds * 1e6) / 1e6) * (0.5 + 1.5 * speed)) %
			TRIMMED_CAMERA_PERIOD;
		const index = Math.floor(phase / 0.75);
		const r = (phase - index * 0.75) / 0.75;
		const u = ease({ t: r, keys: [0.33333333, 0, 0.66666667, 1] });
		const factor = ease({ t: r, keys: [0.333333, 0, 0.666667, 1] });
		const pos = path[index]({ factor }).x;
		const scale =
			(index === 0 ? 1 + 0.5 * u : index === 3 ? 1.5 - 0.5 * u : 1.5) *
			(1 + size);
		// Outside the transformed plane the editor retains the input frame.
		const dx = pos * 2 * h;
		const dy = v;
		const read = sampler({ width, height, input });
		const out = new Uint8ClampedArray(input);
		for (let j = 0; j < height; j++) {
			const y = ((j + 0.5) / height - dy) / scale + 0.5;
			if (y < 0 || y > 1) continue;
			for (let i = 0; i < width; i++) {
				const x = ((i + 0.5) / width - dx) / scale + 0.5;
				if (x < 0 || x > 1) continue;
				for (let channel = 0; channel < 3; channel++)
					out[(j * width + i) * 4 + channel] = read({
						x: x * width - 0.5,
						y: y * height - 0.5,
						channel,
					});
			}
		}
		return new Uint8Array(out.buffer);
	};
}
