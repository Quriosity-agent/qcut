export type TemporalKind = "echo" | "echo-ii" | "haze" | "stall";
interface Request {
	kind: TemporalKind;
	value?: number;
	secondaryValue?: number;
	width: number;
	height: number;
}
interface Frame {
	input: Uint8Array;
	seconds: number;
}
const channels = Float32Array.from({ length: 256 }, (_, value) => value / 255);

function blend({
	input,
	history,
	amount,
}: {
	input: Uint8Array;
	history: Uint8Array;
	amount: number;
}) {
	const result = new Uint8ClampedArray(input);
	for (let i = 0; i < input.length; i++) {
		if (i % 4 === 3) continue;
		const prior = channels[history[i]];
		// Preserve the normalized target rounding before feedback into the next frame.
		result[i] =
			255 *
			Math.fround(prior + Math.fround(amount) * (channels[input[i]] - prior));
	}
	return new Uint8Array(result.buffer);
}

function ringFrame({
	input,
	previous,
	index,
	ring,
	period,
	lead,
}: {
	input: Uint8Array;
	previous: Uint8Array;
	index: number;
	ring: (Uint8Array | undefined)[];
	period: number;
	lead: number;
}) {
	const cycle = Math.floor((index - lead) / period);
	const result = new Uint8ClampedArray(input);
	if (cycle >= 2) {
		const a = ring[(cycle + 1) % 4] ?? previous,
			b = ring[(cycle + 2) % 4] ?? previous,
			c = ring[(cycle + 3) % 4] ?? previous,
			d = ring[cycle % 4] ?? previous;
		for (let i = 0; i < input.length; i++) {
			if (i % 4 !== 3)
				result[i] = (d[i] + a[i] + 2 * b[i] + 4 * c[i] + 8 * input[i]) / 16;
		}
	}
	// The first capture uses two frames. A changed slider adds one priming frame.
	if (index === 1) ring[0] = new Uint8Array(input);
	else if (cycle > 0 && (index - lead) % period === 1)
		ring[cycle % 4] = new Uint8Array(input);
	return new Uint8Array(result.buffer);
}
function createHistory({ kind, value, secondaryValue }: Request) {
	const speed = Math.fround(value ?? 1);
	const period =
		kind === "echo"
			? Math.floor(9 * (1 - speed)) + 1
			: kind === "haze"
				? Math.floor(30 * (2 - speed))
				: Math.floor(8 * (1 - speed) + 2);
	const spacing = 2 + Math.floor(2 * (value ?? 0));
	const b = (3 ** 2.5 - 5) / (5 * (Math.sqrt(3) - 1));
	const stallRate = Math.fround(secondaryValue ?? 1);
	const advance = (1 - b) * stallRate ** 1.5 + b * stallRate;
	const ring: (Uint8Array | undefined)[] = [];
	let previous: Uint8Array | undefined;
	let count = 0;
	let captured = 0;
	let cursor = 6;
	return ({ input, seconds }: Frame) => {
		const index = count++;
		if (kind === "stall") {
			if (seconds < 0.05) return new Uint8Array(input);
			if (captured < 5) {
				if (captured === 0 || captured === spacing)
					ring[captured] = new Uint8Array(input);
				captured++;
				return new Uint8Array(input);
			}
			const slot = Math.floor(cursor) % 2 === 0 ? 0 : spacing;
			cursor += advance;
			return new Uint8Array(ring[slot] ?? input);
		}
		if (kind === "haze") {
			if (index % period === 0 || !previous) previous = new Uint8Array(input);
			return blend({
				input,
				history: previous,
				amount: (index % period) / period,
			});
		}
		if (kind === "echo") {
			const out = previous
				? blend({ input, history: previous, amount: 0.1 })
				: new Uint8Array(input);
			if ((index + 1) % period === 0) previous = new Uint8Array(out);
			return out;
		}
		const out = ringFrame({
			input,
			previous: previous ?? input,
			index,
			ring,
			period,
			lead: speed === 1 ? 0 : 1,
		});
		previous = new Uint8Array(input);
		return out;
	};
}

export function createTemporal(options: Request) {
	let render = createHistory(options);
	let last = -1;
	return ({ input, seconds }: Frame) => {
		if (input.length !== options.width * options.height * 4)
			throw new RangeError("Expected an RGBA frame.");
		if (seconds <= last) render = createHistory(options);
		last = seconds;
		return render({ input, seconds });
	};
}
