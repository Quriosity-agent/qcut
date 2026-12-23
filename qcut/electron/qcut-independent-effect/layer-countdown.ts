import { materialStages } from "./seek-graph.js";
import { layerGraph } from "./layer-composition.js";
import {
	imageIndex,
	openLayerSession,
	type LayerSession,
} from "./layer-session.js";
import { directionPass, gaussianPass } from "./layer-blur.js";
import { closestLayout, trackValue } from "./layer-keys.js";
import { remap, createPlateClock } from "./plate.js";
import { NUMBER_LAYOUTS, MIDNIGHT_LAYOUTS } from "./layer-countdown-layouts.js";
import { LAYER_COUNTDOWN_PRESETS } from "./layer-countdown-presets.js";

export type CountdownKind = (typeof LAYER_COUNTDOWN_PRESETS)[number]["kind"];
export function isCountdown(kind: string): kind is CountdownKind {
	return LAYER_COUNTDOWN_PRESETS.some((p) => p.kind === kind);
}

// Only the composition clock is shortened. The 75-image remap spans the full three seconds.
export const countdownTwoTiming = { duration: 3 - 0.00001 } as const;

const filmLayouts = [
	{ aspect: 9 / 19.5, clip: 1 },
	{ aspect: 9 / 16, clip: 3 },
	{ aspect: 3 / 4, clip: 1 },
	{ aspect: 1, clip: 0 },
	{ aspect: 4 / 3, clip: 2 },
	{ aspect: 16 / 9, clip: 4 },
	{ aspect: 1.85, clip: 4 },
	{ aspect: 2, clip: 4 },
	{ aspect: 2.35, clip: 4 },
];

export function filmLayout({ aspect }: { aspect: number }) {
	const { clip, aspect: selected } = filmLayouts.reduce((a, b) =>
		Math.abs(a.aspect - aspect) < Math.abs(b.aspect - aspect) ? a : b
	);
	return {
		clip,
		fit:
			selected === 16 / 9 || selected === 2
				? ("fit" as const)
				: ("fill" as const),
	};
}

export function countExit({
	time,
	start = 1.4,
}: {
	time: number;
	start?: number;
}) {
	return trackValue({
		time,
		keys: [{ start, end: 1.8, from: 0, to: 1, curve: [1, 0, 0.999, 1] }],
	});
}

export function metalScale({
	time,
	aspect,
	size,
}: {
	time: number;
	aspect: number;
	size?: number;
}) {
	const [from, to] =
		aspect < (1 + 9 / 16) / 2
			? [0.7, 3]
			: aspect < (1 + 16 / 9) / 2
				? [0.75, 2.2]
				: [0.9, 2];
	return (
		(from + (to - from) * countExit({ time })) *
		(size === undefined ? 1 : 1.5 * size)
	);
}

export function openCountdown({
	kind,
	...session
}: LayerSession & { kind: CountdownKind }) {
	const {
		profile,
		data,
		width,
		height,
		frameRate,
		values: [speed, amount, third],
	} = session;
	const graph = layerGraph({ width, height });
	const aspect = width / height;
	const [x, y] = materialStages({ data });
	const plan = { graph, width, height, layer: 0, x, y };
	switch (kind) {
		case "countdown-two": {
			const background = gaussianPass({ ...plan, strength: 90, maximum: 90 });
			const [pose] = closestLayout({ layouts: NUMBER_LAYOUTS, aspect });
			const foreground = graph.place({ layer: -1, fit: "fill", pose });
			graph.blend({ background, foreground });
			return openLayerSession({
				...session,
				graph,
				timing: countdownTwoTiming,
				images: ({ time }) => [
					imageIndex({ time, span: 3, fps: 25, frames: 75, loop: true }),
				],
			});
		}
		case "midnight-count": {
			const background = directionPass({
				...plan,
				bytes: x,
				amount: 80 * (amount ?? 0.5),
				quality: 0.25,
				angle: 90,
				exposure: 0.5 + (third ?? 0.5),
			});
			const [pose] = closestLayout({ layouts: MIDNIGHT_LAYOUTS, aspect });
			const foreground = graph.place({ layer: -1, fit: "fit", pose });
			graph.blend({ background, foreground });
			return openLayerSession({
				...session,
				graph,
				timing: {
					duration: 1.5,
					initialSpeed:
						speed === undefined ? 0.5 : 0.1 + 1.1 * Math.fround(speed),
				},
				images: ({ time }) => [
					imageIndex({ time, span: 5, fps: 24, frames: 36 }),
				],
			});
		}
		case "film-count": {
			const { clip, fit } = filmLayout({ aspect });
			const media = profile.clips?.[clip];
			if (!media) throw new Error("Missing film countdown media.");
			const background = gaussianPass({
				...plan,
				maximum: 30,
				strength: ({ time }) =>
					30 * (1 - remap({ progress: (time - 2.96) / (3 - 2.96) })),
			});
			const foreground = graph.place({ layer: -1, fit });
			graph.blend({
				background,
				foreground,
				opacity: ({ time }) => Number(time <= 3),
			});
			const clock = createPlateClock({
				profile: { ...media, cycleDuration: 4 },
				value: speed,
				frameRate,
			});
			return openLayerSession({
				...session,
				graph,
				clips: [media],
				timing: { duration: 4, speed },
				// The closing boundary draws the still visible plate with its previous sample.
				video: ({ time, seconds }) => [
					clock({
						seconds:
							time === 3 ? Math.max(0, seconds - 1 / frameRate) : seconds,
					}).index,
				],
			});
		}
		case "metal-count": {
			const maximum = (amount ?? 0.5) * 200;
			const background = gaussianPass({
				...plan,
				quality: 0.25,
				maximum,
				strength: ({ time }) =>
					maximum * (1 - countExit({ time, start: 1.466667 })),
			});
			const foreground = graph.place({
				layer: -1,
				fit: "fit",
				pose: ({ time }) => ({
					scale: metalScale({ time, aspect, size: third }),
				}),
			});
			graph.blend({
				background,
				foreground,
				opacity: ({ time }) => 1 - countExit({ time }),
			});
			return openLayerSession({
				...session,
				graph,
				timing: {
					duration: 2.4,
					initialSpeed:
						speed === undefined ? 0.6 : 0.2 + 0.8 * Math.fround(speed),
				},
				clips: profile.clips?.map((clip) => ({ ...clip, keyDuration: 2.6 })),
			});
		}
	}
}
