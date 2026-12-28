import { luaRandom } from "./lua-random.js";
import { readReactiveSpectrum } from "./reactive-spectrum.js";
import { seekSeconds } from "./effect-clock.js";

interface Beam {
	start: number;
	angle: number;
	size: number;
	span: number;
	station: number;
	type: number;
	x: number;
	y: number;
}
interface Input {
	seconds: number;
	spectrum?: Float32Array;
	center?: number;
}

function sweep({
	phase,
	station,
	color,
}: {
	phase: number;
	station: number;
	color: number;
}) {
	let time: number, light: number;
	if (phase < 0.4) {
		time = station * (phase / 0.4) ** 0.32;
		light = 1.5 - 2 * time;
	} else if (phase < 0.75) {
		time = station + 0.05 * ((phase - 0.4) / 0.35);
		light = 0.7;
	} else {
		const finish = (phase - 0.75) / 0.25;
		time = station + 0.08 + 0.495 * finish ** 1.3;
		light = 0.7 * (1 - finish);
	}
	return { x: -0.674 + 1.454 * time, fade: Math.min(1, light * color) };
}

export function curtainMotion({
	width,
	height,
	values,
}: {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}) {
	const [threshold = 0.65, widthControl = 0.35, , , color = 0.6] = values;
	const size = 0.35 + 1.5 * widthControl;
	const beams: Beam[] = [];
	let last = -1;
	let active = false;
	let random = luaRandom();
	let peak = 0.03;
	const main = new Float32Array(20),
		extra = new Float32Array(20);
	return ({ seconds, spectrum, center }: Input) => {
		const t = seekSeconds({ seconds });
		if (last > t) {
			active = false;
			beams.length = 0;
			peak = 0.03;
			random = luaRandom();
		}
		const { energy, onset } = readReactiveSpectrum({ spectrum });
		if (t - last >= 0.01) peak = Math.max(peak * 0.992, energy);
		last = t;
		const hit = onset * 255 > 250 - 200 * threshold;
		if (hit && !active && beams.length < 5) {
			const a = random() * 0.7 - 0.2,
				b = random() * 0.5 - 0.2;
			const x = random() * 0.2 - 0.1,
				y = random() * 0.2 - 0.1,
				angle = random() * 3.6;
			const strong = energy / (peak + 1e-8) > 0.99;
			const band = strong ? size - b : size;
			const scale =
				width >= height
					? band * 1.2
					: strong
						? band * 0.666667 * 1.3
						: (size - a) * 1.125;
			beams.push({
				start: t,
				angle,
				size: scale,
				span: 1.25 * (strong ? 0.65 : 0.62),
				station: (center ?? 0.5) - 0.08,
				type: strong ? 0 : 1,
				x: center === undefined ? x : center - 0.5,
				y,
			});
			active = true;
		} else if (!hit) active = false;
		while (beams.length && t - beams[0].start >= beams[0].span) beams.shift();
		main.fill(0);
		extra.fill(0);
		for (const [i, beam] of beams.entries()) {
			const phase = (t - beam.start) / beam.span;
			if (beam.type === 0) {
				const { x, fade } = sweep({ phase, station: beam.station, color });
				main.set([0.2, x, beam.y, beam.size], 4 * i);
				extra.set([0, 0, fade, 0], 4 * i);
			} else {
				main.set(
					[
						beam.angle,
						beam.x,
						beam.y,
						beam.size * (1 - 0.4 * Math.min(0.5, phase)),
					],
					4 * i
				);
				extra.set([1, Math.max(0, phase * 2 - 1), 1, 0], 4 * i);
			}
		}
		return { count: beams.length, main, extra };
	};
}
