import type { FrameTime } from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import type { LayerSession } from "./layer-session.js";
const f = Math.fround;
const length = 90.000092;
export function vibrationRate({ speed }: { speed?: number }) {
	if (speed === undefined) return 0.33;
	if (speed === 0.33) return 1 / 3;
	return speed < 0.33
		? 0.165 + speed * 0.5
		: 0.33 + ((speed - 0.33) / 0.67) * 0.33;
}
export function vibrationClock({
	animation,
	values,
}: {
	animation?: Buffer | null;
	values: LayerSession["values"];
}) {
	const read = layerAnimation({
		animation,
		trackTable: "ae_attribute",
		subdivisions: 14,
	});
	const [
		speed,
		intensity = 0.7,
		soft = 0.6,
		chromatic = 1,
		luminance = 0.6,
		distortion = 0.5,
	] = values;
	const rate = vibrationRate({ speed });
	const tx = read({ name: "ADBE_Position_0_0" }),
		ty = read({ name: "ADBE_Position_0_0", axis: 1 });
	const rz = read({ name: "ADBE_Rotate_Z_0_2" });
	const sx = read({ name: "ADBE_Scale_0_1" }),
		sy = read({ name: "ADBE_Scale_0_1", axis: 1 });
	const size = read({ name: "ADBE_IE_92959d1fb849aa97f8ff858-0001_0_0" });
	const fringeX = read({ name: "ADBE_IE_2528058df9f12b8e1d3123e-0002_0_1" });
	const fringeY = read({ name: "ADBE_IE_2528058df9f12b8e1d3123e-0003_0_2" });
	const glow = read({ name: "ADBE_IE_6bef21f3d8718ceb19fdaaf-0001_0_0" });
	const light = read({ name: "ADBE_IE_5a1ff1b7caffac514aaba44-0001_0_0" });
	function phase(seconds: number) {
		const period = 1 / rate;
		return ((seconds % period) / period) * length;
	}
	function at({ seconds, duration }: FrameTime) {
		const end = Math.max(3, Math.round(duration * 1e6) / 1e6);
		const now = Math.round(seconds * 1e6) / 1e6,
			stop = end - 0.3;
		const release = stop >= 0 && now >= stop;
		const mix = release ? Math.min(1, Math.max(0, (end - now) / 0.3)) : 1;
		const time = phase(release ? stop : now);
		const gain = (intensity / 0.7) * mix;
		return { time, mix, gain, now };
	}
	const step = length / 90;
	function cameraFrame(frame: FrameTime) {
		const { time, mix, gain } = at(frame);
		function sample(t: number) {
			const p = { time: Math.max(0, t) };
			return [
				rz(p) * gain,
				1 + (sx(p) / 100 - 1) * gain,
				1 + (sy(p) / 100 - 1) * gain,
			];
		}
		return [...sample(time), 2 * mix, ...sample(time - step)];
	}
	function offsets(frame: FrameTime) {
		const { time, gain } = at(frame);
		const points: number[] = [];
		for (let i = 0; i < 17; i++) {
			const p = { time: time + (2 - i / 4) * step };
			points.push(
				((f(tx(p)) - 540) / 1080) * gain,
				((960 - f(ty(p))) / 1920) * gain
			);
		}
		return points;
	}
	return {
		cameraFrame,
		offsets,
		warp: (frame: FrameTime) => {
			const p = at(frame);
			return [(((size(p) / 100) * distortion) / 0.5) * p.mix];
		},
		fringe: (frame: FrameTime) => {
			const { now, mix } = at(frame);
			const p = { time: phase(now) },
				gain = 0.008 * (chromatic - 0.5) * mix;
			return [(fringeX(p) - 50) * gain, (fringeY(p) - 50) * gain];
		},
		brightness: (frame: FrameTime) => {
			const p = at(frame);
			return ((glow(p) * soft) / 0.6) * p.mix;
		},
		exposure: (frame: FrameTime) => {
			const p = at(frame);
			return [((light(p) * luminance) / 0.6) * p.mix];
		},
	};
}
