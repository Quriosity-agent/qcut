export interface FollowFace {
	x: number;
	y: number;
	width: number;
	height: number;
	roll: number;
}

export interface CropSettings {
	scale: number;
	speed: number;
	inertia: number;
	velocity: number;
	finish: boolean;
}

type Target = { x: number; y: number; width: number; height: number };

function subject({
	faces,
	rotate,
}: {
	faces: readonly FollowFace[];
	rotate: boolean;
}) {
	if (!faces.length) return [];
	if (!rotate)
		return faces.filter(({ width, height }) => width * height >= 0.00095);
	let largest = faces[0];
	for (const face of faces) {
		if (face.width * face.height > largest.width * largest.height)
			largest = face;
	}
	return [largest];
}

function bounds({ faces }: { faces: readonly FollowFace[] }): Target {
	let x0 = 1,
		y0 = 1,
		x1 = 0,
		y1 = 0;
	for (const face of faces) {
		x0 = Math.min(x0, face.x);
		y0 = Math.min(y0, 1 - (face.y + face.height));
		x1 = Math.max(x1, face.x + face.width);
		y1 = Math.max(y1, 1 - face.y);
	}
	return {
		x: (x0 + x1) / 2,
		y: (y0 + y1) / 2,
		width: x1 - x0,
		height: y1 - y0,
	};
}

function createTarget({ aspect, rotate }: { aspect: number; rotate: boolean }) {
	let count = -1;
	let age = 0;
	let damping = 15;
	let first = true;
	let last: Target | undefined;
	let target: Target = { x: 0.5, y: 0.5, width: 1, height: 1 };
	return ({ faces }: { faces: readonly FollowFace[] }) => {
		const box = faces.length ? bounds({ faces }) : undefined;
		const jump = Boolean(
			rotate && box && last && Math.hypot(box.x - last.x, box.y - last.y) > 0.2
		);
		if (box) last = box;
		if (first && box) {
			count = faces.length;
			target = box;
		}
		first = false;
		if (!box) damping = Math.min(damping + 5, 30);
		if (count !== faces.length || jump) {
			damping = Math.min(damping + 20, 30);
			count = faces.length;
			age = 0;
		}
		if (box) {
			const move =
				age > 10 &&
				(Math.abs(target.x - box.x) > 0.02 ||
					Math.abs(target.y - box.y) > 0.02);
			const zoom =
				age > 10 &&
				(Math.abs(target.width - box.width) > 0.02 ||
					Math.abs(target.height - box.height) > 0.02);
			// The acquisition cap is one-sided. Negative motion can exceed it.
			const cap = age <= 10 ? 0.005 : Infinity;
			target = {
				x:
					target.x +
					Math.min(((box.x - target.x) / (move ? 20 : damping)) * aspect, cap),
				y: target.y + Math.min((box.y - target.y) / (move ? 20 : damping), cap),
				width:
					target.width +
					Math.min(
						((box.width - target.width) / (zoom ? 20 : damping)) * aspect,
						cap
					),
				height:
					target.height +
					Math.min((box.height - target.height) / (zoom ? 20 : damping), cap),
			};
			damping = Math.max(damping - 2, 2);
		}
		age++;
		return { target, jump };
	};
}

function createRoll() {
	const previous: number[] = [];
	let damping = 5;
	let count = -1;
	return ({
		angle,
		jump,
		subjects,
	}: {
		angle: number;
		jump: boolean;
		subjects: number;
	}) => {
		const last = previous.at(-1) ?? angle;
		damping =
			jump || (count >= 0 && count !== subjects)
				? Math.min(damping + 10, 20)
				: Math.max(damping - 1, 5);
		count = subjects;
		let delta = angle - last;
		if (previous.length === 4) {
			const start = delta > 0 ? 1 : 2;
			for (let i = start; i < 4; i++) {
				if ((previous[i] - previous[i - 1]) * delta < 0) delta = 0;
			}
		}
		if (Math.abs(delta) > 0.2)
			delta = Math.max(-0.1, Math.min(0.1, delta / damping));
		previous.push(last + delta);
		if (previous.length > 4) previous.shift();
		return last + delta;
	};
}

function cropCenter({
	center,
	extent,
	anchor,
	ratio,
}: {
	center: number;
	extent: number;
	anchor: number;
	ratio: number;
}) {
	const origin = Math.min(
		center - anchor * ratio,
		1 - ratio,
		center - extent / 2
	);
	return Math.max(0, origin) + ratio / 2;
}

export function createFollowCrop({
	aspect,
	rotate,
}: {
	aspect: number;
	rotate: boolean;
}) {
	let locate = createTarget({ aspect, rotate });
	let stabilize = createRoll();
	let ratio = 1;
	let anchor = 0.3;
	let confidence = 0;
	let width = 1,
		height = 1;
	let first = true;
	let initial = true;
	let last: { x: number; y: number; scale: number; angle: number } | undefined;
	return ({
		faces,
		settings,
		reset,
	}: {
		faces: readonly FollowFace[];
		settings: CropSettings;
		reset: boolean;
	}) => {
		if (reset) {
			locate = createTarget({ aspect, rotate });
			stabilize = createRoll();
			ratio = 1;
			last = undefined;
			initial = true;
		}
		if (faces.length) ({ width, height } = faces[0]);
		const selected = subject({ faces, rotate });
		const visible = selected.length > 0;
		confidence = visible ? 1.5 : confidence - 0.1;
		const roll = first ? 0 : (selected[0]?.roll ?? 0);
		first = false;
		if (confidence <= 0)
			selected.push({
				x: 0.5 - width / 2,
				y: 0.5 + (0.5 - anchor) * ratio - height / 2,
				width,
				height,
				roll: 0,
			});
		const { target, jump } = locate({ faces: selected });
		if (initial && selected.length) {
			if (target.y < 0.25) anchor = 0.16;
			initial = false;
		}
		const angle = rotate
			? stabilize({
					angle: Math.max(-0.5, Math.min(0.5, roll)),
					subjects: selected.length,
					jump,
				})
			: 0;
		const desired = Math.max(
			settings.scale,
			Math.max(target.width, target.height) + 0.1
		);
		ratio = settings.finish
			? settings.scale
			: Math.max(
					ratio - settings.speed,
					Math.min(desired, ratio + settings.speed, 1)
				);
		const x = cropCenter({
			center: target.x,
			extent: target.width,
			anchor: 0.5,
			ratio,
		});
		const y = cropCenter({
			center: target.y,
			extent: target.height,
			anchor,
			ratio,
		});
		if (last) {
			// Velocity is limited by horizontal displacement even for vertical moves.
			const keep = Math.max(
				settings.inertia,
				1 - settings.velocity / (Math.abs(x - last.x) + 1e-6)
			);
			const tilt = Math.min(keep + 0.3, 0.95);
			last = {
				x: keep * last.x + (1 - keep) * x,
				y: keep * last.y + (1 - keep) * y,
				scale: keep * last.scale + (1 - keep) * ratio,
				angle: tilt * last.angle + (1 - tilt) * angle,
			};
		} else last = { x, y, scale: ratio, angle };
		return { ...last, y: 1 - last.y, ratio, visible };
	};
}
