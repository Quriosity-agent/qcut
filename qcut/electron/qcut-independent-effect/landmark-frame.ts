interface Canvas {
	width: number;
	height: number;
}

export function validVisionSize({ width, height }: Canvas) {
	return (
		[width, height].every((v) => Number.isInteger(v) && v > 0 && v <= 4096) &&
		width * height <= 1920 * 1080
	);
}

interface DetectorFrame extends Canvas {
	lumi: boolean;
	multiFace?: boolean;
	portrait?: boolean;
}
export function landmarkSize({
	width,
	height,
	lumi,
	multiFace = false,
	portrait = false,
}: DetectorFrame) {
	const short = portrait ? 240 : lumi ? 360 : 128;
	const long = portrait ? 467 : lumi ? 640 : 224;
	const landscape = multiFace && width > height;
	const minWidth = landscape ? long : short;
	const minHeight = landscape ? short : long;
	if (width <= minWidth || height <= minHeight) return { width, height };
	if (width * minHeight >= height * minWidth)
		return {
			width: Math.floor((width * minHeight) / height),
			height: minHeight,
		};
	return { width: minWidth, height: Math.floor((height * minWidth) / width) };
}

function axis({
	source,
	target,
	stride,
}: {
	source: number;
	target: number;
	stride: number;
}) {
	const first = new Int32Array(target);
	const weight = new Int32Array(target);
	const scale = source / target;
	for (let i = 0; i < target; i++) {
		// Match algorithm_frame.axis: float32 position followed by ties-to-even Q11 quantization.
		const p = Math.fround((i + 0.5) * scale - 0.5);
		const lower = Math.floor(p);
		const scaled = (p - lower) * 2048;
		const rounded = Math.round(scaled);
		first[i] = lower * stride;
		weight[i] =
			rounded - Number(rounded - scaled === 0.5 && (rounded & 1) === 1);
	}
	return { first, weight };
}

function q11({
	width,
	height,
	size,
	output,
}: Canvas & { size: Canvas; output: Uint8Array }) {
	const columns = axis({ source: width, target: size.width, stride: 4 });
	const rows = axis({ source: height, target: size.height, stride: width * 4 });
	return ({ input }: { input: Uint8Array }) => {
		let out = 0;
		for (let y = 0; y < size.height; y++) {
			const row = rows.first[y];
			const b1 = rows.weight[y];
			const b0 = 2048 - b1;
			for (let x = 0; x < size.width; x++) {
				const start = row + columns.first[x];
				const a1 = columns.weight[x];
				const a0 = 2048 - a1;
				for (let i = start; i < start + 4; i++) {
					const j = i + width * 4;
					const top = (input[i] * a0 + input[i + 4] * a1) >> 4;
					const bottom = (input[j] * a0 + input[j + 4] * a1) >> 4;
					output[out++] = (((top * b0) >> 16) + ((bottom * b1) >> 16) + 2) >> 2;
				}
			}
		}
		return output;
	};
}

export function landmarkSampler({
	width,
	height,
	allowLarge = false,
	...options
}: DetectorFrame & { allowLarge?: boolean }) {
	const size = landmarkSize({ width, height, ...options });
	const dx = width / size.width;
	const dy = height / size.height;
	const centered = dx % 2 === 1 && dy % 2 === 1;
	const pixels = size.width * size.height;
	// Keep expensive large, nonintegral blits off the main thread.
	if (
		dx === 1 ||
		dy === 1 ||
		(!allowLarge && pixels > (centered ? 262144 : 98304))
	)
		return;
	const output = new Uint8Array(pixels * 4);
	if (!centered) return q11({ width, height, size, output });
	const packed = new Uint32Array(output.buffer);
	const first = Math.floor(dy / 2) * width + Math.floor(dx / 2);
	return ({ input }: { input: Uint8Array }) => {
		const view =
			input.byteOffset % 4 === 0
				? new Uint32Array(input.buffer, input.byteOffset, width * height)
				: undefined;
		let dst = 0;
		for (let y = 0; y < size.height; y++) {
			let src = first + y * dy * width;
			for (let x = 0; x < size.width; x++) {
				if (view) packed[dst] = view[src];
				else
					for (let c = 0; c < 4; c++) output[dst * 4 + c] = input[src * 4 + c];
				dst++;
				src += dx;
			}
		}
		return output;
	};
}
