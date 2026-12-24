import { layerAnimation } from "./layer-animation.js";
import type { FrameTime } from "./layer-composition.js";
import { layerSpeed } from "./layer-session.js";

// These one-shot cameras stretch their keys over the clip, with a three-second minimum.
export function flightClock({
	speed,
	span = 1,
}: {
	speed?: number;
	span?: number;
}) {
	const rate = span * layerSpeed({ speed });
	return ({ seconds, duration }: FrameTime) =>
		(rate * Math.round(seconds * 1e6)) /
		Math.max(3e6, Math.round(duration * 1e6));
}
export function flightTracks({
	animation,
	speed,
	span = 3,
}: {
	animation?: Buffer | null;
	speed?: number;
	span?: number;
}) {
	const track = layerAnimation({ animation });
	const clock = flightClock({ speed, span });
	return function curve({ name, axis = 0 }: { name: string; axis?: number }) {
		const value = track({ name, axis });
		return ({ ...frame }: FrameTime) => value({ time: clock(frame) });
	};
}
