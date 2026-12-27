import { layerAnimation } from "./layer-animation.js";
import { layerElapsed } from "./layer-session.js";
import { cameraFade } from "./camera-flash-motion.js";
import type { FaceLensOptions } from "./face-lens.js";

export function chromaticTime({
	seconds,
	duration,
	rate,
}: {
	seconds: number;
	duration: number;
	rate?: number;
}) {
	const speed = rate === undefined ? 1 : 0.5 + 1.5 * rate;
	return {
		time: layerElapsed({ seconds, speed }) % 2.4,
		fade: cameraFade({ seconds, duration, tail: 0.2 }),
	};
}

export function chromaticMotion({
	width,
	height,
	script,
	values,
	readFace,
}: Pick<
	FaceLensOptions,
	"width" | "height" | "script" | "values" | "readFace"
>) {
	const [
		amount = 0.5,
		channels = 0.5,
		blur = 1,
		overlay = 1,
		brightness = 0.6,
		color = 1,
		rate,
	] = values;
	const read = layerAnimation({ animation: script });
	const prefix = "lumi_motion_blur_2d_101-effect1#";
	const velocity = read({ name: prefix + "vIntensity#number" });
	const toCamera = ({ previous }: { previous: boolean }) => {
		const key = prefix + (previous ? "ae_pre_" : "");
		const offset = key + "position#vector";
		const x = read({ name: offset }),
			y = read({ name: offset, axis: 1 });
		const sx = read({ name: key + "scale_x#number" }),
			sy = read({ name: key + "scale_y#number" });
		return ({
			time,
			gain,
			anchorX,
			anchorY,
		}: {
			time: number;
			gain: number;
			anchorX: number;
			anchorY: number;
		}) => {
			const position = ({ value, anchor }: { value: number; anchor: number }) =>
				Math.fround(0.5 + anchor + (Math.fround(value) - 0.5) * gain) - 0.5;
			const scale = ({ value }: { value: number }) =>
				Math.fround(1 + (value - 1) * gain);
			return {
				x: position({ value: x({ time }), anchor: anchorX }),
				y: position({ value: y({ time }), anchor: anchorY }),
				scaleX: scale({ value: sx({ time }) }),
				scaleY: scale({ value: sy({ time }) }),
				rotation: 0,
			};
		};
	};
	const current = toCamera({ previous: false }),
		previous = toCamera({ previous: true });
	const xForm = "AE_Transform_101-trs#p0_position#vector";
	const x = read({ name: xForm }),
		y = read({ name: xForm, axis: 1 });
	const scale = read({ name: prefix + "scale_x#number" });
	const offset = read({ name: "LuaStrongSharpen_106-effect0#offsetY#number" });
	const sharpen = read({
		name: "LuaStrongSharpen_106-effect0#strength#number",
	});
	const samples = read({
		name: "LumiDirectionBlur_105-effect0#intensity#number",
	});
	const angle = read({ name: "LumiDirectionBlur_105-effect0#angle#number" });
	const opacity = read({ name: "AE_Transform_108-trs#opacity#number" });
	const exposure = read({ name: "LumiDeepGlow_126-effect0#exposure#number" });
	let u = 0.5,
		v = 0.5;
	return ({ seconds, duration }: { seconds: number; duration: number }) => {
		const clock = chromaticTime({ seconds, duration, rate });
		const point = readFace?.()?.points[44];
		if (point) {
			u = Math.fround(point.x / width);
			v = Math.fround(1 - point.y / height);
		}
		const { time, fade } = clock;
		u = Math.fround(0.5 + (u - 0.5) * fade);
		v = Math.fround(0.5 + (v - 0.5) * fade);
		const anchorX = u - 0.5,
			anchorY = v - 0.5,
			gain = 2 * amount * fade;
		const pose = { time, anchorX, anchorY, gain };
		const move = scale(clock) > 1.5 ? gain : 0;
		return {
			shutter: {
				anchorX,
				anchorY,
				current: current(pose),
				previous: previous(pose),
				center: -0.25,
				intensity: velocity(clock),
			},
			placement: {
				x: 0.5 + move * (x(clock) / 1080 - 0.5),
				y: 0.5 - move * (y(clock) / 1920 - 0.5),
			},
			direction: [
				Math.floor(0.1 * samples(clock) * blur * fade),
				90 - angle(clock),
			],
			sharpen: Math.max(0, Math.min(1, sharpen(clock))),
			offset:
				0.2 * Math.max(-1, Math.min(1, offset(clock) * 2 * channels * fade)),
			gaussian: 12.5 * color,
			brightness: exposure(clock) * 4 * (brightness / 0.6) * fade,
			shade: Math.min(1, Math.max(0, (opacity(clock) * overlay * fade) / 100)),
		};
	};
}
