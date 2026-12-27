import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { writeLayerTransform } from "./animation-transform.js";
import { seekSeconds } from "./effect-clock.js";
import { layerAnimation } from "./layer-animation.js";
import type { FrameTime } from "./layer-composition.js";
import { silhouetteBounds } from "./portrait-bounds.js";

export interface ShadowOptions {
	width: number;
	height: number;
	script: Buffer;
	values: readonly (number | undefined)[];
	readMask: () => SkinMaskFrame;
}
const samples = 32;
export function shadowAnchor({ mask }: { mask: SkinMaskFrame }) {
	const box = silhouetteBounds({ ...mask, margin: 0 });
	return box
		? {
				anchorX: Math.fround(box.x + box.width / 2),
				anchorY: Math.fround(1 - box.y - box.height * 0.75),
			}
		: { anchorX: 0.5, anchorY: 0.5 };
}

export function shadowMotion({
	width,
	height,
	script,
	values,
	readMask,
}: ShadowOptions) {
	const [speed = 0.3333333333, light = 1, strength = 1] = values;
	const channel = layerAnimation({
		animation: script,
		trackTable: "AE",
		fullRangeOnMiss: true,
	});
	const view = { width: (1280 * width) / height, height: 1280 };
	const track = ({ id }: { id: number }) => ({
		x: channel({ name: "Position" + id }),
		y: channel({ name: "Position" + id, axis: 1 }),
		scale: channel({ name: "Scale" + id }),
	});
	const camera = track({ id: 0 });
	const copies = [2, 3, 4, 5, 7].map((id) => {
		const transform = track({ id });

		return {
			...transform,
			originX: transform.x({ time: 0 }),
			originY: transform.y({ time: 0 }),
			rotate: channel({ name: "Rotate" + id }),
			matrices: new Float32Array(9 * (samples + 1)),
		};
	});
	const opacity = [2, 3, 4, 5, 6, 7].map((id) =>
		channel({ name: "Opacity" + id })
	);
	const radial = channel({ name: "RadialBlur1" });
	const near = channel({ name: "Light6" });
	const overall = channel({ name: "Light0" });
	const base = new Float32Array(9);
	let current: FrameTime | undefined;
	let anchor = { anchorX: 0.5, anchorY: 0.5 };
	let time = 0;
	function update(frame: FrameTime) {
		if (current === frame) return;
		current = frame;
		anchor = shadowAnchor({ mask: readMask() });
		const elapsed = seekSeconds(frame) * (0.5 + speed * 1.5);
		time = 5 + (elapsed % (110 / 30)) * 30;
		for (let i = 0; i <= samples; i++) {
			const phase = { time: time + i / samples };
			const parent = {
				...view,
				anchorX: 0,
				anchorY: 0,
				x: anchor.anchorX * view.width + (camera.x(phase) - 619.5) * strength,
				y: anchor.anchorY * view.height + (640 - camera.y(phase)) * strength,
				scale: 1 + (camera.scale(phase) / 100 - 1) * strength,
			};
			if (i === 0)
				writeLayerTransform({
					output: base,
					planes: [{ ...parent, ...anchor }],
					viewport: view,
				});
			for (const copy of copies) {
				const scale = copy.scale(phase) / 100;
				// A collapsed sprite has no inverse. Keep its UV outside the clip square.
				if (scale === 0) {
					copy.matrices.set([0, 0, 0, 0, 0, 0, -1, -1, 1], i * 9);
					continue;
				}
				writeLayerTransform({
					output: copy.matrices,
					offset: i * 9,
					planes: [
						parent,
						{
							...view,
							...anchor,
							x: copy.x(phase) - copy.originX,
							y: copy.originY - copy.y(phase),
							rotation: -copy.rotate(phase),
							scale,
						},
					],
				});
			}
		}
	}
	return {
		screen: [view.width, view.height],
		transform: (f: FrameTime) => {
			update(f);
			return [base[0], base[4], base[6], base[7]];
		},
		copies: copies.map(({ matrices }) => ({
			name: "u_matrices",
			width: 3 as const,
			count: 3 * (samples + 1),
			sample: (f: FrameTime) => {
				update(f);
				return matrices;
			},
		})),
		radial: () => [anchor.anchorX, anchor.anchorY, radial({ time })],
		alpha: () =>
			opacity.map(
				(value, i) => (value({ time }) * (i === 4 ? 1 : strength)) / 100
			),
		near: () => near({ time }) * light,
		overall: () => overall({ time }) * light,
	};
}
