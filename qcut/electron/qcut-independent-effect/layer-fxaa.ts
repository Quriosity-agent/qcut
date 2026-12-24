import { fragment } from "./seek-graph.js";

// The GLES material reserves more entries than the selected quality preset initializes.
// Advancing past the last distance changes which endpoint wins along a long edge.
export function boundedFxaa({ bytes }: { bytes: Buffer }) {
	const source = fragment({ bytes });
	const capacity = Number(/float\s+QUALITY\[(\d+)\]\s*;/.exec(source)?.[1]);
	const distances = Array.from(
		source.matchAll(/\bQUALITY\[(\d+)\]\s*=\s*([\d.]+)\s*;/g)
	);
	const count = distances.length;
	if (
		!Number.isSafeInteger(capacity) ||
		count < 3 ||
		count > capacity ||
		distances.some((m, k) => Number(m[1]) !== k || !(Number(m[2]) > 0))
	)
		throw new Error("Invalid FXAA distance table.");
	const pattern =
		/(for\s*\(\s*int\s+(\w+)\s*=\s*2\s*;\s*\2\s*<\s*)(\d+)(\s*;)/g;
	const loops = Array.from(source.matchAll(pattern));
	if (loops.length !== 1 || Number(loops[0][3]) < count)
		throw new Error("Unexpected FXAA search loop.");
	return source.replace(
		pattern,
		(_loop, start: string, _index: string, _end: string, stop: string) =>
			start + count + stop
	);
}

// Rounding gamma before the reciprocal and contracting the center tap separately
// both shift the winning axis when the two edge gradients differ by one ULP.
export function glowEdges({ bytes }: { bytes: Buffer }) {
	const source = bytes.toString("utf8");
	const gamma = /\b1\.\s*\/\s*2\.2\b/;
	const derivative = /abs\(-2\.0\s*\*\s*(luma\w+)\s*\+\s*(luma\w+)\s*\)/g;
	if (
		!gamma.test(source) ||
		Array.from(source.matchAll(derivative)).length !== 6
	)
		throw new Error("Unexpected glow edge material.");
	return Buffer.from(
		source
			.replace(gamma, String(Math.fround(1 / 2.2)))
			.replace(derivative, "abs(fma(-2.,$1,$2))")
	);
}
