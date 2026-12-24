import type { FrameTime } from "./layer-composition.js";
import { seekAttributes } from "./seek-attributes.js";

export function snapshotWindow({ time }: Pick<FrameTime, "time">) {
	if (time >= 22 / 30 && time < 31 / 30) return 1;
	if (time >= 49 / 30 && time < 62.2 / 30) return 2;
	return 0;
}
export function snapshotTrack({
	width,
	height,
	animation,
}: {
	width: number;
	height: number;
	animation?: Buffer | null;
}) {
	const channel = seekAttributes({ animation });
	const wide = width > height;
	const shift =
		(-0.06 *
			Math.max(0, Math.max(width / height, height / width) - 1000 / 822)) /
		(16 / 9 - 1000 / 822);
	const cards = [
		{
			at: 22,
			group: 1,
			slot: 1,
			frame: [1.62, 31, -0.07, 0.07],
			mat: [0.974, 0.974, 0, 0],
		},
		{
			at: 26,
			group: 1,
			slot: 2,
			frame: [1.065, 0, -0.0236, -0.02],
			mat: [0.926, 0.926, 0, 0],
		},
		{
			at: 49,
			group: 2,
			slot: 1,
			frame: [1.56, -30, -0.004, 0.001],
			mat: [0.7676, 0.7676, 0, 0],
			position: [305.6, 1658.4],
		},
		{
			at: 53,
			group: 2,
			slot: 2,
			frame:
				width >= height
					? [1.17, 82, -0.003, 0.2611]
					: [1.17, 82, 0.2611, -0.003],
			mat: width >= height ? [0.927, 0.7583, 0, 0] : [0.7583, 0.927, 0, 0],
			position: [756.5, 1065.7],
		},
		{
			at: 56.3,
			group: 2,
			slot: 3,
			frame: [1, -3, 0, 0],
			mat: [-0.974, -0.974, wide ? shift : 0, wide ? 0 : shift],
			position: [634.1, 518.2],
		},
	].map(({ group, slot, position, ...card }) => {
		function key({ label, axis = 0 }: { label: string; axis?: number }) {
			return channel({
				name: "ADBE_" + label + "_Flims_" + group + "_" + slot,
				axis,
			});
		}
		const axis = ({ index }: { index: number }) =>
			position
				? () => position[index]
				: key({ label: "Position", axis: index });
		return {
			...card,
			group,
			slot,
			x: axis({ index: 0 }),
			y: axis({ index: 1 }),
			angle:
				group === 1 ? () => (slot === 1 ? 7 : -5) : key({ label: "Rotate_Z" }),
			scale: key({ label: "Scale" }),
			exposure: key({ label: "Exposure" }),
		};
	});
	// The two-card interval leaves the third slot untouched, including its initial border.
	const values = new Float32Array(44);
	for (let i = 0; i < 3; i++)
		values.set([1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0, 0], i * 12);
	values[42] = 1;
	return ({ time }: FrameTime) => {
		const group = snapshotWindow({ time });
		const tick = { time: time * 30 };
		if (group === 0) values.fill(0, 40, 43);
		for (const card of cards) {
			if (group !== card.group) continue;
			const x = (card.x(tick) - 540) / 1080,
				y = (card.y(tick) - 960) / 1920;
			const offset = card.slot - 1;
			values.set(
				[
					card.scale(tick) * 0.01,
					card.angle(tick),
					wide ? y : x,
					wide ? -x : y,
					...card.frame,
					...card.mat,
				],
				offset * 12
			);
			values[36 + offset] = card.exposure(tick);
			values[40 + offset] = Number(time >= card.at / 30);
		}
		return values;
	};
}
