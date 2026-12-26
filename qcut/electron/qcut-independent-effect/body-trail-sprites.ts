interface Point {
	x: number;
	y: number;
}
interface Particle extends Point {
	vx: number;
	vy: number;
	angle: number;
	spin: number;
	tile: number;
	width: number;
	remaining: number;
	age: number;
}
export type TrailSheet = "notes" | "fire" | "stars" | "symbols";

function spriteNoise() {
	let a = 0,
		b = 1,
		c = 1812433254,
		d = 1900727103;
	return ({ count }: { count: number }) => {
		const samples: number[] = [];
		for (let j = 0; j < count; j++) {
			const t = a ^ (a << 11);
			a = b;
			b = c;
			c = d;
			d = t ^ (t >>> 8) ^ d ^ (d >>> 19);
			samples.push((d & 0x7fffff) / 0x7fffff);
		}
		return samples;
	};
}

function advance({ queue, delta }: { queue: Particle[]; delta: number }) {
	let index = 0;
	while (index < queue.length) {
		const sprite = queue[index];
		if (sprite.remaining < delta) {
			queue.splice(index, 1);
			// Removing the head advances the native iterator past its successor.
			if (index === 0) index++;
			continue;
		}
		sprite.remaining -= delta;
		sprite.age += delta;
		index++;
	}
}

export function trailSprites({
	sheet,
	timed,
}: {
	sheet: TrailSheet;
	timed: boolean;
}) {
	const ranges = spriteNoise();
	const shapes = spriteNoise();
	ranges({ count: 6 });
	const long = sheet === "symbols";

	const emitters = [0, 1].map(() => ({
		carry: 0,
		queue: [] as Particle[],
		visible: false,
	}));
	function create({ origin }: { origin: Point }): Particle {
		// Shape and range streams also advance for constant or unused 3D parameters.
		const r = ranges({ count: 17 });
		const s = shapes({ count: 11 });
		const x = 1 - 2 * s[0],
			y = 1 - 2 * s[1],
			z = 1 - 2 * s[2];
		const radius = (0.02 + 0.02 * s[3]) / (Math.hypot(x, y, z) || 1);
		const theta = (0.5 - r[1]) * Math.PI;
		const speed = 0.2 - 0.15 * r[4];
		const tiles = long ? 8 : 2;
		const tile =
			sheet === "notes"
				? (Math.floor(s[10] * 4) * 32) / 255
				: Math.floor(s[10] * tiles) / tiles;
		return {
			x: origin.x + x * radius,
			y: origin.y + y * radius,
			vx: Math.sin(theta) * Math.cos(2 * Math.PI * s[6]) * speed,
			vy: Math.cos(theta) * speed,
			angle: (0.5 - r[7]) * Math.PI,
			spin: ((0.5 - r[10]) * Math.PI) / 3,
			tile,
			width: sheet === "stars" ? 0.05 : 0.12 - 0.02 * r[16],
			remaining: long ? 3.2 - 1.7 * r[12] : 2 - r[12],
			age: 0,
		};
	}
	function step({
		hands,
		delta,
	}: {
		hands: readonly (Point & { visible: boolean })[];
		delta: number;
	}) {
		if (delta <= 0) return;
		for (const index of sheet === "notes" ? [1, 0] : [0, 1]) {
			const hand = hands[index],
				emitter = emitters[index];
			emitter.visible = hand.visible || sheet === "notes";
			if (!emitter.visible) continue;
			emitter.carry += delta * (10 - 8 * ranges({ count: 3 })[0]);
			const count = Math.floor(emitter.carry);
			emitter.carry -= count;
			const slots = long && (timed || index === 0) ? 15 : 20;
			const available = Math.min(count, slots - emitter.queue.length);
			for (let j = 0; j < available; j++)
				emitter.queue.push(create({ origin: hand }));
			advance({ queue: emitter.queue, delta });
		}
	}
	function pack() {
		const output: number[] = [];
		for (const emitter of emitters) {
			if (!emitter.visible) continue;
			for (const p of emitter.queue) {
				const width = Math.max(0, p.width - 0.08 * p.age);
				output.push(
					p.x + p.vx * p.age,
					p.y + p.vy * p.age,
					width,
					p.angle + p.spin * p.age,
					p.tile,
					0,
					0,
					0
				);
			}
		}
		return output;
	}
	return { step, pack };
}
