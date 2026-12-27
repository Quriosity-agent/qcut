import { seekSeconds } from "./effect-clock.js";
import { layerAnimation } from "./layer-animation.js";

export function doorControls({
	values,
}: {
	values: readonly (number | undefined)[];
}) {
	if (
		values.some((value) => value !== undefined && !(value >= 0 && value <= 1))
	)
		throw new RangeError("Invalid revolving door controls.");
	const [speed, size, texture = 0, range = 0] = values;
	return {
		speed: speed === undefined ? 1 : 0.5 + 1.5 * speed,
		thickness: size === undefined ? 0.2 : 0.02 + 0.18 * size,
		wood: texture <= 0.33 ? -4 : texture <= 0.66 ? -5 : -6,
		margin: 2 * range,
	};
}

export function doorMotion({
	script,
	speed,
}: {
	script: Buffer;
	speed: number;
}) {
	const tracks = layerAnimation({ animation: script, subdivisions: 10 });
	const background = tracks({ name: "LumiLayer_145-trs#scale#vector" });
	const interior = tracks({ name: "LumiLayer_146-trs-blend#scale#vector" });
	const exterior = tracks({ name: "LumiLayer_95-trs-blend#scale#vector" });
	const interiorOpacity = tracks({
		name: "LumiLayer_142-trs-blend#opacity#number",
	});
	const exteriorOpacity = tracks({
		name: "LumiLayer_95-trs-blend#opacity#number",
	});
	const open = tracks({ name: "LumiLayer_96-trs-blend#u_doorop#number" });
	const left = tracks({ name: "LumiVATPBR2#rotation#vector", axis: 1 });
	const right = tracks({ name: "LumiVATPBR3#rotation#vector", axis: 1 });
	return ({ seconds }: { seconds: number }) => {
		const time = (seekSeconds({ seconds }) * speed) % 3;
		const stamp = { time };
		return {
			time,
			background: background(stamp) / 100,
			interior: interior(stamp) / 100,
			exterior: exterior(stamp) / 100,
			inside: interiorOpacity(stamp) / 100,
			outside: exteriorOpacity(stamp) / 100,
			open: open(stamp),
			left: (left(stamp) * Math.PI) / 180,
			right: (right(stamp) * Math.PI) / 180,
		};
	};
}
