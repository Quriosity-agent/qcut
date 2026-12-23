import { sampler, noiseSine } from "./channel-texture.js";
export type RefractionKind = "strong-sharpen" | "rgb-glitch-ii";
interface Settings {
	width: number;
	height: number;
	kind: RefractionKind;
	values?: readonly (number | undefined)[];
}
const f = Math.fround;
const weights = [-2, -1, 0, 1, 2].map((x) => Math.exp((-x * x) / 8));
const total = weights.reduce((a, b) => a + b, 0);

function sharpen({ width, height, values = [] }: Settings) {
	const strength = f(5 * f(values[0] ?? 1));
	const channels = Float32Array.from({ length: 256 }, (_, i) => i / 255);
	const temp = new Float32Array(width * height * 3);
	return ({ input }: { input: Uint8Array }) => {
		if (strength === 0) return input;
		const sharp = new Uint8ClampedArray(input);
		for (let y = 0; y < height; y++)
			for (let x = 0; x < width; x++) {
				const p = y * width + x;
				for (let c = 0; c < 3; c++) {
					let acc = 0;
					for (let k = 0; k < 5; k++) {
						const col = Math.min(width - 1, Math.max(0, x + k - 2));
						acc += weights[k] * input[(y * width + col) * 4 + c];
					}
					temp[p * 3 + c] = acc / total;
				}
			}
		for (let y = 0; y < height; y++)
			for (let x = 0; x < width; x++) {
				const p = y * width + x;
				for (let c = 0; c < 3; c++) {
					let acc = 0;
					for (let k = 0; k < 5; k++) {
						const row = Math.min(height - 1, Math.max(0, y + k - 2));
						acc += weights[k] * temp[(row * width + x) * 3 + c];
					}
					const value = input[p * 4 + c];
					sharp[p * 4 + c] =
						255 *
						f(
							channels[value] +
								strength * (channels[value] - channels[Math.round(acc / total)])
						);
				}
			}
		return new Uint8Array(sharp.buffer);
	};
}
function moveRows({
	input,
	width,
	height,
	offset,
}: {
	input: Uint8Array;
	width: number;
	height: number;
	offset: (y: number) => number;
}) {
	const layer = new Uint8ClampedArray(input);
	for (let j = 0; j < height; j++) {
		const row = width * j;
		const shift = Math.round(offset(1 - (j + 0.5) / height) * 256) / 256;
		if (!shift) continue;
		for (let i = 0; i < width; i++) {
			const u = Math.min(width - 1, Math.max(0, i + shift)),
				l = Math.floor(u);
			const a = (row + l) * 4,
				b = a + (l + 1 < width ? 4 : 0);
			for (let c = 0; c < 3; c++)
				layer[(row + i) * 4 + c] =
					input[a + c] + (input[b + c] - input[a + c]) * (u - l);
		}
	}
	return new Uint8Array(layer.buffer);
}
function jitter({
	input,
	width,
	height,
	time,
}: {
	input: Uint8Array;
	width: number;
	height: number;
	time: number;
}) {
	const phase = f(time % f(99.99));
	const random = f(noiseSine({ x: time }) * f(43758.5453));
	const bottom = random - Math.floor(random) < 0.5;
	const spot = f(noiseSine({ x: f(time % 100) }) * f(43758.5453));
	const start = spot - Math.floor(spot);
	const amount = Math.sin(time + 4 * Math.cos(time * 4)) >= 0.3 ? 5.5 : 1;
	const stripes = (y: number) => {
		const edge = Math.min(Math.abs(y - start), Math.abs(y - start - 0.1));
		return edge < 0.005 ? amount * (Math.cos(edge * 314) + 1) * 0.5 : 0;
	};
	const border = (y: number) => {
		const active = bottom ? y < 0.2 : y > 0.8;
		if (!active || phase - Math.floor(f(phase * 10)) * f(0.1) < 0.065) return 0;
		return (
			Math.sin(y * 10 + phase) * (1 + Math.cos(phase * 80)) * 0.005 * width
		);
	};
	const first = moveRows({ input, width, height, offset: stripes });
	return moveRows({ input: first, width, height, offset: border });
}
export function createRefraction(settings: Settings) {
	const { width, height, values = [], kind } = settings;
	const sharp = kind === "strong-sharpen";
	const [speed = 1, h = sharp ? 0.625 : 0.75, v = 0.5] = values;
	const dx = (h - 0.5) * width * (sharp ? 0.16 : 0.0944444);
	const dy = (v - 0.5) * width * (sharp ? 0.16 : 0.0944444);
	const prepare = sharp ? sharpen(settings) : undefined;
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		const source = prepare ? prepare({ input }) : input;
		const read = sampler({ width, height, input: source });
		const result = new Uint8ClampedArray(source);
		for (let y = 0; y < height; y++) {
			const v = (y + 0.5) / height;
			for (let x = 0; x < width; x++) {
				const u = (x + 0.5) / width;
				const factor = Math.abs((dy === 0 ? u : v) - 0.5) * 2;
				const a = dx * (sharp ? u * (1 - u) : factor),
					b = dy * (sharp ? v * (1 - v) : factor);
				const p = (y * width + x) * 4;
				result[p] = read({ x: x + a, y: y - b, channel: 0 });
				result[p + 2] = read({ x: x - a, y: y + b, channel: 2 });
			}
		}
		const color = new Uint8Array(result.buffer);
		if (sharp) return color;
		const time = f((Math.round(seconds * 1e6) / 1e6) * (0.5 + speed * 1.5));
		return jitter({ input: color, width, height, time });
	};
}
