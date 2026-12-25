// 8192 real samples are packed as 4096 complex pairs for six radix-4 stages.
export const PLAYER_WINDOW = 8192;
const pairs = PLAYER_WINDOW / 2;
const round = Math.fround;
function coefficients() {
	const real = new Float32Array(pairs);
	const imaginary = new Float32Array(pairs);
	const splitReal = new Float32Array(pairs);
	const splitImaginary = new Float32Array(pairs);
	const reversed = new Uint16Array(pairs);
	for (let k = 0; k < pairs; k++) {
		const angle = (-2 * Math.PI * k) / pairs;
		real[k] = Math.cos(angle);
		imaginary[k] = Math.sin(angle);
		const half = -Math.PI * (k / pairs + 0.5);
		splitReal[k] = Math.cos(half);
		splitImaginary[k] = Math.sin(half);
		let offset = 0;
		let value = k;
		for (let stride = 1; stride < pairs; stride *= 4) {
			offset = offset * 4 + (value & 3);
			value >>= 2;
		}
		reversed[k] = 2 * offset;
	}
	return { real, imaginary, splitReal, splitImaginary, reversed };
}
let table: ReturnType<typeof coefficients> | undefined;

function transform({
	work,
	real,
	imaginary,
}: {
	work: Float32Array;
	real: Float32Array;
	imaginary: Float32Array;
}) {
	// A one-ULP change in a bin can switch the downstream shader's brightness hash.
	// Round each multiply before the butterfly addition, including the real split.
	for (let length = 1; length < pairs; length *= 4) {
		const step = 2 * length;
		const stride = pairs / (4 * length);
		for (let base = 0; base < PLAYER_WINDOW; base += 4 * step) {
			for (let j = 0; j < length; j++) {
				const a = base + 2 * j;
				const b = a + step;
				const c = b + step;
				const d = c + step;
				const k = j * stride;
				const br = round(
					round(work[b] * real[k]) - round(work[b + 1] * imaginary[k])
				);
				const bi = round(
					round(work[b] * imaginary[k]) + round(work[b + 1] * real[k])
				);
				const cr = round(
					round(work[c] * real[2 * k]) - round(work[c + 1] * imaginary[2 * k])
				);
				const ci = round(
					round(work[c] * imaginary[2 * k]) + round(work[c + 1] * real[2 * k])
				);
				const dr = round(
					round(work[d] * real[3 * k]) - round(work[d + 1] * imaginary[3 * k])
				);
				const di = round(
					round(work[d] * imaginary[3 * k]) + round(work[d + 1] * real[3 * k])
				);
				const evenR = round(work[a] + cr);
				const evenI = round(work[a + 1] + ci);
				const oddR = round(work[a] - cr);
				const oddI = round(work[a + 1] - ci);
				const sumR = round(br + dr);
				const sumI = round(bi + di);
				const diffR = round(br - dr);
				const diffI = round(bi - di);
				work[a] = evenR + sumR;
				work[a + 1] = evenI + sumI;
				work[b] = oddR + diffI;
				work[b + 1] = oddI - diffR;
				work[c] = evenR - sumR;
				work[c + 1] = evenI - sumI;
				work[d] = oddR - diffI;
				work[d + 1] = oddI + diffR;
			}
		}
	}
}

export function frameMagnitudes({
	samples,
	end,
	first,
	count,
}: {
	samples: Float32Array;
	end: number;
	first: number;
	count: number;
}) {
	if (
		!Number.isInteger(first) ||
		!Number.isInteger(count) ||
		first < 1 ||
		count < 1 ||
		first + count > pairs
	)
		throw new RangeError("Invalid audio frequency range.");
	const result = new Float32Array(count);
	const start = end - PLAYER_WINDOW;
	if (start >= samples.length || end <= 0) return result;
	table ??= coefficients();
	const { real, imaginary, splitReal, splitImaginary, reversed } = table;
	const work = new Float32Array(PLAYER_WINDOW);
	for (let i = 0; i < pairs; i++) {
		const index = start + reversed[i];
		work[2 * i] = samples[index] ?? 0;
		work[2 * i + 1] = samples[index + 1] ?? 0;
	}
	transform({ work, real, imaginary });
	for (let i = 0; i < count; i++) {
		const k = i + first;
		const a = 2 * k;
		const b = PLAYER_WINDOW - a;
		const evenR = round(work[a] + work[b]);
		const evenI = round(work[a + 1] - work[b + 1]);
		const diffR = round(work[a] - work[b]);
		const diffI = round(work[a + 1] + work[b + 1]);
		const oddR = round(
			round(diffR * splitReal[k]) - round(diffI * splitImaginary[k])
		);
		const oddI = round(
			round(diffR * splitImaginary[k]) + round(diffI * splitReal[k])
		);
		const re = round(evenR + oddR);
		const im = round(evenI + oddI);
		// Magnitude uses a fused real square plus rounded imaginary square.
		result[i] =
			Math.sqrt(round(re * re + round(im * im))) / (2 * PLAYER_WINDOW);
	}
	return result;
}
