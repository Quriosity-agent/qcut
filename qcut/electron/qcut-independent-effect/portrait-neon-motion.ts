import { luaRandom } from "./lua-random.js";
import { seekSeconds } from "./effect-clock.js";
import { bodyFrameTime } from "./body-anchor-motion.js";
import type { PORTRAIT_NEONS } from "./portrait-neon-presets.js";

export type Neon = (typeof PORTRAIT_NEONS)[number];

export function neonMotion({
	profile,
	frameRate,
	values,
}: {
	profile: Neon;
	frameRate: number;
	values: readonly (number | undefined)[];
}) {
	const scan = profile.layout === "scan";
	const speed = scan ? 1 : 0.5 + 1.5 * (values[0] ?? profile.defaultValue);
	const strip = profile.streams[0];
	const frames = strip?.strips[0].frames ?? 0;
	const fps = strip?.fps ?? 1;
	const duration = frames / fps;
	const glitch = profile.layout === "glitch";
	const period = glitch ? 4.05 : duration + 1;
	let time = 0,
		cycle = -1,
		palette = 0;
	let index = 0;
	let bloom = false;
	let first = false;
	const color =
		profile.layout !== "cyborg" ? 1 : (values[1] ?? profile.secondaryDefault);
	return {
		color,
		update({ seconds }: { seconds: number }) {
			const stamp =
				(scan
					? seekSeconds({ seconds })
					: bodyFrameTime({ seconds, frameRate })) * speed;
			const current = Math.floor(stamp / period);
			const wasActive = bloom && cycle === current;
			time = stamp % period;
			if (cycle !== current && profile.layout !== "cyborg") {
				// The scan material discards one draw before choosing each new color band.
				const skip = scan ? current * 2 + 1 : current;
				palette = luaRandom({ skip })();
			}
			cycle = current;
			bloom = time > 0 && time < (glitch ? 2.75 : duration);
			first = !scan && !wasActive && bloom;
			index = bloom && strip ? Math.min(frames - 1, Math.floor(time * fps)) : 0;
		},
		tint: () => [
			profile.layout === "cyborg" ? 0.5 : palette,
			first && cycle === 0 ? 1 : color,
		],
		glitch: () => [time > 2.85 ? time * 2 : -1],
		sequence: () => [Number(bloom && !first)],
		indices: () => (glitch ? [] : [index]),
		clock: () => {
			const rate = 5 * (time - (glitch ? 5.583 : 0));
			const start = !glitch && first;
			const strength = start ? 1 : Math.abs(Math.cos(rate)) * 0.7 + 0.3;
			const reveal = start ? 1 : (time * 2) / (glitch ? 1 : duration);
			return [
				strength * (glitch ? 3 : 1),
				strength * 2.5,
				reveal,
				Number(bloom),
			];
		},
	};
}
