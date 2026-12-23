interface SampleSpan {
	start: number;
	end: number;
	first: number;
	second: number;
	weight: number;
}

// The texture origin is at the lower left. Center the long axis grid before
// selecting cells, then sample their centers in the original texture.
function sampleSpans({
	length,
	shortEdge,
	cells,
	longAxis,
	flip,
}: {
	length: number;
	shortEdge: number;
	cells: number;
	longAxis: boolean;
	flip: boolean;
}): SampleSpan[] {
	const f = Math.fround;
	const side = f(shortEdge * f(1 / cells));
	const count = longAxis ? f(length * f(1 / side)) : cells;
	const offset = longAxis
		? f((length - Math.floor(count) * side) * 0.5 * f(1 / length))
		: 0;
	const spans: SampleSpan[] = [];
	let lastCell = Number.NEGATIVE_INFINITY;
	for (let index = 0; index < length; index++) {
		const position = f((index + 0.5) / length);
		const coordinate = flip ? f(1 - position) : position;
		const cell = Math.floor(f(f(coordinate - offset) * count));
		if (cell === lastCell) {
			spans[spans.length - 1].end = index + 1;
			continue;
		}
		lastCell = cell;
		const center = f(f(cell / count) + f(0.5 / count));
		const sample = Math.min(
			length - 1,
			Math.max(0, f((flip ? f(1 - center) : center) * length) - 0.5)
		);
		const first = Math.floor(sample);
		spans.push({
			start: index,
			end: index + 1,
			first,
			second: Math.min(first + 1, length - 1),
			weight: Math.round((sample - first) * 256),
		});
	}
	return spans;
}

export function createMosaic({
	width,
	height,
	amount,
}: {
	width: number;
	height: number;
	amount: number;
}) {
	const grid = {
		shortEdge: Math.min(width, height),
		cells: Math.fround(25 - 20 * amount),
	};
	const columns = sampleSpans({
		...grid,
		length: width,
		longAxis: width >= height,
		flip: false,
	});
	const rows = sampleSpans({
		...grid,
		length: height,
		longAxis: height > width,
		flip: true,
	});
	return ({ input }: { input: Uint8Array }) => {
		const output = new Uint8Array(input.byteLength);
		const pixels = new Uint32Array(output.buffer);
		for (const row of rows) {
			const start = row.start * width;
			for (const column of columns) {
				const upper = row.first * width;
				const lower = row.second * width;
				for (let c = 0; c < 4; c++) {
					const x = column.weight;
					const top =
						input[(upper + column.first) * 4 + c] * (256 - x) +
						input[(upper + column.second) * 4 + c] * x;
					const bottom =
						input[(lower + column.first) * 4 + c] * (256 - x) +
						input[(lower + column.second) * 4 + c] * x;
					output[(start + column.start) * 4 + c] = Math.round(
						(top * (256 - row.weight) + bottom * row.weight) / 65536
					);
				}
				pixels.fill(
					pixels[start + column.start],
					start + column.start + 1,
					start + column.end
				);
			}
			for (let y = row.start + 1; y < row.end; y++)
				pixels.copyWithin(y * width, start, start + width);
		}
		return output;
	};
}
