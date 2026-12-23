interface DefocusOptions {
	width: number;
	height: number;
	values?: readonly (number | undefined)[];
}
function smooth({ t }: { t: number }) {
	const s = Math.min(1, Math.max(0, t));
	return s * s * (3 - 2 * s);
}
const luma = Float32Array.from(
	{ length: 255 * 64 + 1 },
	(_, i) => (i / (255 * 64) + 0.003) ** 0.3
);
function taps({ step }: { step: number }) {
	const list = [];
	for (let y = -5; y <= 5; y++)
		for (let x = -5; x <= 5; x++) {
			const r = x * x + y * y;
			if (x && y && r > 9) continue;
			const dx = Math.round(x * step * 256) / 256,
				dy = Math.round(y * step * 256) / 256;
			const left = Math.floor(dx),
				top = Math.floor(dy);
			const u = dx - left,
				v = dy - top;
			list.push({
				r,
				left,
				top,
				tl: (1 - u) * (1 - v),
				tr: u * (1 - v),
				bl: (1 - u) * v,
				br: u * v,
			});
		}
	return list;
}
export function createDefocus({ width, height, values = [] }: DefocusOptions) {
	const [blur = 0.5, x = 0.5, y = 0.5] = values;
	// Blur distance follows the shorter side, while the focus radius uses the image width.
	const step = (Math.min(width, height) * 5 * blur) / 720;
	const samples = taps({ step });
	const mix = new Float32Array(width * height),
		base = new Float32Array(width * height);
	for (let j = 0; j < height; j++)
		for (let i = 0; i < width; i++) {
			const dx = (i + 0.5) / width - x,
				dy = (height * (1 - y) - j - 0.5) / width;
			const d = Math.sqrt(dx * dx + dy * dy) + 0.001;
			const deviation =
				0.011 + smooth({ t: (d - 0.2) / 1.186 }) * (0.406667 * 72 * 1.5 + 0.01);
			const p = j * width + i;
			mix[p] = smooth({ t: (d - 0.2) * 10 });
			base[p] = Math.exp(-1 / (2.25 * deviation));
		}
	return ({ input }: { input: Uint8Array }) => {
		if (blur === 0) return new Uint8Array(input);
		const out = new Uint8ClampedArray(input);
		const factors = new Float64Array(26);
		factors[0] = 1;
		for (let j = 0; j < height; j++)
			for (let i = 0; i < width; i++) {
				const p = j * width + i;
				if (!mix[p]) continue;
				let red = 0,
					green = 0,
					blue = 0,
					sum = 0;
				for (let k = 1; k < 26; k++) factors[k] = factors[k - 1] * base[p];
				for (const tap of samples) {
					const row = Math.min(height - 1, Math.max(0, j + tap.top));
					const col = Math.min(width - 1, Math.max(0, i + tap.left));
					const a = (row * width + col) * 4;
					const b = a + (i + tap.left < 0 || col === width - 1 ? 0 : 4);
					const down = j + tap.top < 0 || row === height - 1 ? 0 : width * 4;
					const r =
						input[a] * tap.tl +
						input[b] * tap.tr +
						input[a + down] * tap.bl +
						input[b + down] * tap.br;
					const g =
						input[a + 1] * tap.tl +
						input[b + 1] * tap.tr +
						input[a + 1 + down] * tap.bl +
						input[b + 1 + down] * tap.br;
					const l =
						input[a + 2] * tap.tl +
						input[b + 2] * tap.tr +
						input[a + 2 + down] * tap.bl +
						input[b + 2 + down] * tap.br;
					const weight =
						luma[Math.round((r * 0.3 + g * 0.59 + l * 0.11) * 64)] *
						factors[tap.r];
					red += r * weight;
					green += g * weight;
					blue += l * weight;
					sum += weight;
				}
				const k = p * 4;
				out[k] = input[k] + mix[p] * (red / sum - input[k]);
				out[k + 1] = input[k + 1] + mix[p] * (green / sum - input[k + 1]);
				out[k + 2] = input[k + 2] + mix[p] * (blue / sum - input[k + 2]);
			}
		return new Uint8Array(out.buffer);
	};
}
