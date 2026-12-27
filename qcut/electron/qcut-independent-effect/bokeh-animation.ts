import { seekSeconds } from "./effect-clock.js";
import { layerAnimation } from "./layer-animation.js";

function bokehPhase({ local, speed }: { local: number; speed: number }) {
	const duration =
		3 * (speed < 0.33 ? 2 - speed / 0.33 : 1 - (0.5 * (speed - 0.33)) / 0.67);
	const period = duration + 0.001;
	return Math.min(
		1,
		((local % period) / period) * ((duration + 0.0001) / duration)
	);
}

export function bokehAnimation({
	script,
	values,
}: {
	script: Buffer;
	values: readonly (number | undefined)[];
}) {
	const [size = 1, number, , speed] = values;
	const channel = layerAnimation({
		animation: script,
		trackTable: "ae_attribute",
	});
	const depth = channel({ name: "CROSSPHERE_Bokeh_0003_2_5" });
	const scale = channel({ name: "ADBE_Scale_2_6" });
	const threshold = number === undefined ? 0.92 : 1 - number * 0.25;
	function glow({ phase }: { phase: number }) {
		return depth({ time: phase * 113 }) * Math.min(1, phase / 0.05);
	}
	return ({ seconds }: { seconds: number }) => {
		const local = seekSeconds({ seconds });
		// The iris and the plate start with independent speeds until the first slider event.
		const phase = bokehPhase({ local, speed: speed ?? 0.355 });
		const iris = speed === undefined ? bokehPhase({ local, speed: 1 }) : phase;
		const width = glow({ phase: iris });
		const gain = width / 18;
		return {
			alpha: iris === phase ? gain : glow({ phase }) / 18,
			scale: scale({ time: phase * 113 }) / 100,
			threshold: 1 + gain * (threshold + 0.005 * Math.sin(local * 15) - 1),
			radius: Math.trunc(gain * 2),
			spread: width * 0.05,
			amount: width * 0.1 * (0.1 + 1.65 * size),
			index: Math.floor(phase * 115),
		};
	};
}
