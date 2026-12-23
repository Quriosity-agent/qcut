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

// At most one 256 by 256 channel table per active haze phase and echo gain.
const weights = new Map<number, Uint8ClampedArray>();
function blendTable({ amount }: { amount: number }) {
	const value = Math.fround(amount);
	const stored = weights.get(value);
	if (stored) return stored;
	// Quantize after normalized blending, before feedback into the next frame.
	const table = new Uint8ClampedArray(65536);
	for (let h = 0; h < 256; h++) {
		const prior = channels[h];
		for (let v = 0; v < 256; v++) {
			table[(h << 8) | v] =
				255 * Math.fround(prior + value * (channels[v] - prior));
		}
	}
	if (weights.size >= 64) weights.clear();
	weights.set(value, table);
	return table;
}

function blend({
	input,
	history,
	amount,
}: {
	input: Uint8Array;
	history: Uint8Array;
	amount: number;
}) {
	if (input === history || amount === 0) return new Uint8Array(input);
	const result = new Uint8Array(input.length);
	const values = blendTable({ amount });
	for (let i = 0; i < input.length; i += 4) {
		result[i] = values[(history[i] << 8) | input[i]];
		result[i + 1] = values[(history[i + 1] << 8) | input[i + 1]];
		result[i + 2] = values[(history[i + 2] << 8) | input[i + 2]];
		result[i + 3] = input[i + 3];
	}
	return result;
}

function words({ bytes }: { bytes: Uint8Array }) {
	const aligned = bytes.byteOffset % 4 ? new Uint8Array(bytes) : bytes;
	return new Uint32Array(
		aligned.buffer,
		aligned.byteOffset,
		aligned.byteLength / 4
	);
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
		const output = new Uint32Array(result.buffer);
		const x = words({ bytes: a }),
			y = words({ bytes: b }),
			z = words({ bytes: c }),
			w = words({ bytes: d });
		// Two independent 12-bit sums fit per word. Bias by seven plus the
		// retained low bit to match Uint8ClampedArray ties-to-even.
		const rb = 0x00ff00ff,
			g = 0xff00;
		for (let i = 0; i < output.length; i++) {
			const current = output[i];
			const pair =
				(x[i] & rb) +
				2 * (y[i] & rb) +
				4 * (z[i] & rb) +
				(w[i] & rb) +
				8 * (current & rb);
			const green =
				(x[i] & g) +
				2 * (y[i] & g) +
				4 * (z[i] & g) +
				(w[i] & g) +
				8 * (current & g);
			output[i] =
				(current & 0xff000000) |
				(((pair + 0x70007 + ((pair >>> 4) & 0x10001)) >>> 4) & rb) |
				(((green + 0x700 + ((green >>> 4) & 0x100)) >>> 4) & g);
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
