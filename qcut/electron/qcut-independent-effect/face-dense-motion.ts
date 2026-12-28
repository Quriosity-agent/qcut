import { denseBytes } from "./face-dense-stream.js";
import { luaRandom } from "./lua-random.js";

interface Frame {
	dense?: Buffer;
	seconds: number;
}
interface Scene {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));

function coordinates({ dense }: { dense: Buffer }) {
	if (dense.length !== denseBytes) throw new Error("Missing dense face.");
	function point({ index }: { index: number }) {
		const base = index * 32;
		const scale = 0.5 / dense.readFloatLE(base + 12);
		return {
			x: clamp(0.5 + scale * dense.readFloatLE(base)),
			y: clamp(0.5 + scale * dense.readFloatLE(base + 4)),
		};
	}
	const left = point({ index: 760 });
	const leftEnd = point({ index: 777 });
	const right = point({ index: 27 });
	const rightEnd = point({ index: 44 });
	return {
		point,
		dx: (left.x + leftEnd.x - right.x - rightEnd.x) / 2,
		dy: (left.y + leftEnd.y - right.y - rightEnd.y) / 2,
	};
}

export function scanMotion({ width, height, values }: Scene) {
	const [, speed = 0.5, direction = 0] = values;
	const vertical = direction < 0.5;
	const forward = direction < 0.25 || (direction >= 0.5 && direction < 0.75);
	const span = vertical ? 0.3 : 0.6;
	const maxX = 1 - 1 / width;
	const maxY = 1 - 1 / height;
	return ({ dense, seconds }: Frame) => {
		if (!dense)
			return {
				inner: [0, 0, 0, 0],
				outer: [0, 0, 0, 0],
				center: [0, 0],
				glow: 0,
			};
		const { point, dx } = coordinates({ dense });
		let left = 1,
			right = 0,
			top = 1,
			bottom = 0;
		for (let index = 0; index < dense.length / 32; index++) {
			const { x, y } = point({ index });
			left = Math.min(x, left);
			right = Math.max(x, right);
			top = Math.min(1 - y, top);
			bottom = Math.max(1 - y, bottom);
		}
		const start = vertical ? top : left;
		const end = vertical ? bottom : right;
		const progress = (((0.5 + 1.5 * speed) * seconds) / 1.5) % 1;
		const position = ({ offset }: { offset: number }) => {
			const fraction = clamp(progress * (1 + span) - offset);
			return start + (end - start) * (forward ? fraction : 1 - fraction);
		};
		function box({ inset }: { inset: number }) {
			const first = position({ offset: span - inset });
			const last = position({ offset: inset });
			const x1 = vertical ? Math.max(0, left - 10 / width) : first;
			const x2 = Math.min(maxX, vertical ? right + 10 / width : last);
			const y1 = Math.min(maxY, vertical ? first : top - 10 / height);
			const y2 = vertical ? last : Math.min(maxY, bottom + 10 / height);
			return [
				x1 + x2 - 1,
				1 - Math.max(0, y1) - y2,
				Math.abs(x2 - x1),
				Math.abs(y2 - Math.max(0, y1)),
			];
		}
		const inner = box({ inset: span / 3 });
		const outer = box({ inset: 0 });
		const bridge = point({ index: 165 });
		const distance = vertical
			? Math.abs(bridge.y - (1 + inner[1]) / 2)
			: Math.abs(bridge.x - (1 + inner[0]) / 2);
		const extent = vertical ? outer[3] : Math.abs(dx);
		const ratio = extent > 0 ? distance / extent : Infinity;
		const glow = vertical
			? ratio <= 0.5
				? 1
				: Math.max(0, (0.7 - ratio) * 2)
			: Math.max(0, 0.8 - ratio);
		return {
			inner,
			outer,
			center: [(left + right) / 2, 1 - (top + bottom) / 2],
			glow,
		};
	};
}

function depthShift(step: number) {
	if (step < 0.25) return 0.2;
	return step > 0.7 ? -0.03 : 0.07;
}

function glitchCycle({ speed }: { speed: number }) {
	const groups = Math.floor((5 - 5 * speed) * 3 + 3);
	const lead = 2 * groups - 2;
	const tail = 6 * groups;
	const period = tail + groups - 4;
	let previous = 0,
		lastSeconds = -1;
	let steps = [0, 0, 0];
	let random = luaRandom();
	const draw = () => (1 + Math.floor(100 * random())) / 100;
	return ({ seconds, active }: { seconds: number; active: boolean }) => {
		if (seconds < lastSeconds) {
			random = luaRandom();
			previous = 0;
			steps = [0, 0, 0];
		}
		lastSeconds = seconds;
		const progress = ((seconds * 30) / period) % 1;
		const next = Math.floor(progress * period);
		const frame = next <= previous ? next + 1 : next;
		previous = frame;
		if (!active) return;
		const phase = (frame - lead) % 6;
		let a = frame / period,
			b = a,
			c = a + 0.3;
		if (c > 1) c -= 1;
		let f1 = 0,
			f2 = 0,
			f3 = 0;
		let region = 0,
			low = 0,
			tattoo = 0,
			ratio = 1;
		if (frame < lead) {
			a = 0.22;
			f1 = 1;
			if (frame < lead - 1) ratio = (0.6 * frame) / lead;
		} else if (frame < tail) {
			if (phase <= 1) {
				const fraction = Math.floor((frame - lead) / 6) * 0.3 + 0.05 * draw();
				a = 0.4 + 0.4 * (fraction > 1 ? fraction % 1 : fraction);
				f1 = 1;
				region = 1;
			} else if (phase <= 3) {
				c =
					phase === 3
						? Math.max(0.1, steps[0] - 0.05 * (1 + draw()))
						: steps[2];
				f3 = 0.3;
				low = 0.8;
			} else if (phase === 4) {
				// The first draw still advances the sequence for a stationary third line.
				draw();
				c = steps[2];
				b = Math.max(0.12, c + 0.15 + 0.1 * draw());
				f3 = 0.3;
				f2 = 0.8;
				region = 0.1;
			} else {
				c = Math.max(0.13, steps[2] - 0.08 * (1 + draw()));
				b = Math.max(0.14, steps[1] - 0.08 * (1 + draw()));
				f2 = 1;
				f3 = 1;
				low = 0.5;
			}
			if (b > 0.8) b -= 0.3 * (1 + draw());
			if (c > 0.8) c -= 0.15 * (1 + draw());
			if (b < 0.2) b += 0.3 * (1 + draw());
			if (c < 0.2) c += 0.15 * (1 + draw());
			tattoo = frame > tail / 2 ? 1 : 0;
		} else {
			const decay = (period - frame) / Math.max(1, period - tail);
			if (phase % 2 === 1 && frame - tail <= 8) low = 0.5 * decay;
			a = 0.75;
			f1 = 0.3 * decay;
			if (frame > tail) ratio = f1;
		}
		if (frame === 0 || frame === period - 1) f1 = 0;
		steps = [a, b, c];
		return {
			steps,
			intensity: [f1, f2, f3],
			progress,
			region,
			low,
			ratio,
			tattoo,
			edge: frame < lead || frame >= tail,
		};
	};
}

export function glitchMotion({ width, height, values }: Scene) {
	const cycle = glitchCycle({ speed: values[3] ?? 0.5 });
	return ({ dense, seconds }: Frame) => {
		const state = cycle({ seconds, active: !!dense });
		if (!dense || !state) return { ratio: 0, lines: new Float32Array(32) };
		const { point, dx, dy } = coordinates({ dense });
		const chin = point({ index: 642 });
		const brow = point({ index: 641 });
		const rise = brow.y - chin.y;
		const ratio = clamp((rise - 0.05) / 0.25);
		const lines = state.steps.map((step, index) => {
			const x = chin.x + step * (brow.x - chin.x);
			const y = chin.y + step * rise;
			const x1 = Math.max(0, x + 2 * dx),
				x2 = Math.min(1 - 1 / width, x - 2 * dx);
			const y1 = Math.max(0, y + 2 * dy),
				y2 = Math.min(1 - 1 / height, y - 2 * dy);
			const s = index === 0 ? (1 - state.ratio) / 2 : 0;
			return [
				x1 + s * (x2 - x1),
				y1 + s * (y2 - y1),
				x2 + s * (x1 - x2),
				y2 + s * (y1 - y2),
			];
		});
		const visible = lines.filter((_, index) => state.intensity[index] > 0);
		const around = state.edge
			? lines[0][1]
			: Math.min(1, ...visible.map((line) => line[1]));
		const controls = [
			...lines.flat(),
			...(visible[0] ?? [0, 0, 0, 0]),
			...state.steps.map(depthShift),
			Math.abs(rise + 4 * dy),
			...state.intensity,
			state.region,
			around,
			state.low,
			state.progress,
			state.tattoo,
			1,
			0,
			0,
			0,
		];
		return { ratio, lines: controls };
	};
}
