import { cameraClock } from "./camera-flash-motion.js";
import { seekSeconds } from "./effect-clock.js";
import { layerAnimation } from "./layer-animation.js";
import { silhouetteBounds } from "./portrait-bounds.js";
import type { ShadowOptions } from "./portrait-shadow-motion.js";

export interface FlowSettings extends ShadowOptions {
	frameRate: number;
}

export function flowMotion({
	script,
	readMask,
	frameRate,
	values,
}: Pick<FlowSettings, "script" | "readMask" | "frameRate" | "values">) {
	if (
		!(Number.isFinite(frameRate) && frameRate > 0) ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1))
	)
		throw new RangeError("Invalid portrait flow controls.");
	const [, light = 1, strength = 1] = values;
	const animation = Buffer.from(
		script
			.toString("utf8")
			.replace(/\bdata\.ae_attribute\s*=/, "local ae_attribute =")
	);
	const track = layerAnimation({
		animation,
		trackTable: "ae_attribute",
		subdivisions: 10,
		endpointsOnly: true,
	});
	const radial = track({ name: "ADBE_Radial_Blur" });
	const size = track({ name: "CC_Lens_Size" });
	const convergence = track({ name: "CC_Lens_Convergence" });
	const bend = track({ name: "ADBE_TurblentDis_Size" });
	const noise = track({ name: "ADBE_TurblentDis_Evolution" });
	const front = track({ name: "ADBE_Liquid_Opacity_1" });
	const back = track({ name: "ADBE_Liquid_Opacity_2" });
	const zoom = track({ name: "ADBE_Radial_Blur_Global" });
	const threshold = track({ name: "ADBE_Adjust_Glow_Global" });
	const intensity = track({ name: "ADBE_Adjust_Glow_Intensity_Global" });
	const phase = ({ seconds }: { seconds: number }) =>
		Math.min(1, (seekSeconds({ seconds }) % 3.5) / 3);
	let center: number[] | undefined;
	let previous = Number.NEGATIVE_INFINITY;
	let loop = -1;
	return cameraClock({
		evaluate: ({ seconds }) => {
			const cycle = Math.floor(seekSeconds({ seconds }) / 3.5);
			const now = { time: phase({ seconds }) * 91 };
			if (!center || now.time <= 11 || seconds < previous || loop !== cycle) {
				const box = silhouetteBounds({ ...readMask(), margin: 0 });
				center = box
					? [box.x + box.width / 2, 1.1 - box.y - box.height / 2]
					: [0.5, 0.5];
			}
			previous = seconds;
			loop = cycle;
			const prev = {
				time: phase({ seconds: Math.max(0, seconds - 1 / frameRate) }) * 91,
			};
			const evolution = noise(now);
			const amount = bend(now) / 100;
			return {
				center,
				lens: [...center, size(now) * 1.2, convergence(now) * 1.25],
				radial: radial(now) * 0.75,
				// The first branch samples its previous controller update.
				trailing: seconds < 0.5 / frameRate ? 11.5773211 : radial(prev) * 0.75,
				warp: [Math.abs(evolution) / 36, amount],
				secondary: [Math.abs(evolution * 0.75 + 10015) / 36, amount / 2],
				opacity: [(front(now) * strength) / 100, (back(now) * strength) / 100],
				zoom: zoom(now) * 1.1,
				threshold: threshold(now) * 0.012,
				power: intensity(now) * light,
			};
		},
	});
}
