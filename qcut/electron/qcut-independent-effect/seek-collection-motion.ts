import { list, table, readAnimationLiteral } from "./animation-literal.js";
export function rawTime({ seconds }: { seconds: number }) {
	return Math.fround(Math.round(seconds * 1e6) / 1e6);
}
export function pathPoints({ name, text }: { name: string; text: string }) {
	const data = table(readAnimationLiteral({ name, text }));
	const parse = (key: string) =>
		list(data[key]).map((row) => {
			const { x, y } = table(row);
			if (typeof x !== "number" || typeof y !== "number")
				throw new Error("Invalid motion point.");
			return [x, y];
		});
	const position = parse("position"),
		scale = parse("scale");
	if (position.length !== 202 || scale.length !== position.length)
		throw new Error("Invalid window motion.");
	return ({
		time,
		intensity,
		offset,
	}: {
		time: number;
		intensity: number;
		offset: number;
	}) => {
		const phase = (time * 16) % position.length;
		const i = Math.floor(phase),
			j = (i + 1) % position.length,
			t = phase - i;
		const at = (values: number[][], axis: number) =>
			values[i][axis] * (1 - t) + values[j][axis] * t;
		const center = (axis: number) =>
			position[0][axis] + intensity * (at(position, axis) - position[0][axis]);
		return [
			center(0) / 720,
			1 - center(1) / 1280 + offset,
			at(scale, 0) / 100,
			at(scale, 1) / 100,
		];
	};
}
