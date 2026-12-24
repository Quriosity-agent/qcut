import type { PlatePreset } from "./plate-presets.js";

function curve({ t }: { t: number }) {
	return t * (0.5 + t * (1.5 - t));
}

// The native time remap uses ten bisections even for diagonal Bezier handles.
// Replacing it with the identity changes the selected frame near half steps.
export function remap({ progress }: { progress: number }) {
	if (progress <= 0 || progress >= 1) return Math.max(0, Math.min(progress, 1));
	let lo = 0,
		hi = 1;
	for (let step = 0; step < 10; step++) {
		const t = (lo + hi) / 2;
		if (curve({ t }) <= progress) lo = t;
		else hi = t;
	}
	return curve({ t: (lo + hi) / 2 });
}

function localTime({ seconds, speed }: { seconds: number; speed: number }) {
	return (Math.round(seconds * 1e6) / 1e6) * speed;
}
export function compositionTime({
	elapsed,
	cycle,
	speed,
	loopStart = 0,
}: {
	elapsed: number;
	cycle: number;
	speed: number;
	loopStart?: number;
}) {
	if (elapsed < cycle) return elapsed;
	if (!loopStart) return elapsed % cycle;
	const span = cycle - loopStart;
	const time = (elapsed - loopStart * speed) % span;
	return loopStart + (time < 0 ? span + time : time);
}
export function plateSpeed({
	profile,
	value,
}: {
	profile: Pick<PlatePreset, "minimumSpeed" | "initialSpeed">;
	value?: number;
}) {
	const minimum = profile.minimumSpeed ?? 0.5;
	return value === undefined
		? (profile.initialSpeed ?? 1)
		: minimum + (2 - minimum) * Math.fround(value);
}
export function createPlateClock({
	profile,
	value,
	frameRate,
	loopStart = 0,
	primeOnce = false,
	wrapAtEnd = false,
}: {
	primeOnce?: boolean;
	wrapAtEnd?: boolean;
	profile: Pick<
		PlatePreset,
		| "fps"
		| "frames"
		| "precompose"
		| "minimumSpeed"
		| "initialSpeed"
		| "keyDuration"
		| "sourceOffset"
		| "cycleDuration"
		| "loop"
		| "fadeIn"
		| "fadeOut"
		| "endHold"
	> & { kind?: PlatePreset["kind"] };
	value?: number;
	frameRate?: number;
	loopStart?: number;
}) {
	const speed = plateSpeed({ profile, value });
	const cycle = profile.cycleDuration ?? (profile.precompose ? 89 / 30 : 3);
	if (loopStart < 0 || loopStart >= cycle)
		throw new RangeError("Invalid texture loop start.");
	const span = profile.keyDuration ?? 3;
	const looping = profile.loop || profile.kind === "firework-halo";
	const sourceFrame = ({ time }: { time: number }) =>
		Math.round(
			remap({ progress: (time + (profile.sourceOffset ?? 0)) / span }) *
				span *
				profile.fps
		);
	// Floor(elapsed / cycle) can disagree with JS remainder at a fractional frame boundary.
	const cycleIndex = ({ elapsed }: { elapsed: number }) =>
		Math.round((elapsed - (elapsed % cycle)) / cycle);
	// A seek needs the first displayed frame of this cycle, not the most recently requested preview.
	function seekDelay({ elapsed, rate }: { elapsed: number; rate: number }) {
		const lap = cycleIndex({ elapsed });
		const start = lap * cycle;
		if (start === 0)
			return looping && sourceFrame({ time: elapsed }) >= profile.frames
				? 0
				: 1;
		if (looping) return 0;
		const before = Math.floor((start * rate) / speed);
		const first = localTime({ seconds: before / rate, speed });
		const onBoundary = cycleIndex({ elapsed: first }) >= lap;
		const after = onBoundary
			? first
			: localTime({ seconds: (before + 1) / rate, speed });
		// If the previous sample rounded up to frame zero, the decoder is already primed.
		if (wrapAtEnd) {
			const previous = onBoundary
				? localTime({ seconds: (before - 1) / rate, speed })
				: first;
			if (sourceFrame({ time: previous % cycle }) >= profile.frames) return 0;
		}
		return sourceFrame({ time: after % cycle }) === 0 ? 0 : 1;
	}
	let last = 0,
		delay = 1;
	return ({ seconds }: { seconds: number }) => {
		const elapsed = localTime({ seconds, speed });
		const t = compositionTime({ elapsed, cycle, speed, loopStart });
		const requested = sourceFrame({ time: t });
		const target =
			looping || wrapAtEnd
				? requested % profile.frames
				: Math.min(profile.frames - (profile.endHold ? 0 : 1), requested);
		if (primeOnce) delay = elapsed < cycle ? 1 : 0;
		else if (loopStart > 0) delay = 1;
		else if (frameRate) delay = seekDelay({ elapsed, rate: frameRate });
		else if (target < last) delay = target === 0 || looping ? 0 : 1;
		last = target;
		const fadeRate = profile.precompose ? 3 : 6;
		const opacity = profile.fadeOut
			? 1 -
				remap({
					progress:
						(t - profile.fadeOut[0]) /
						(profile.fadeOut[1] - profile.fadeOut[0]),
				})
			: profile.precompose || profile.kind === "floating-dust"
				? Math.min(
						remap({ progress: t * 3 }),
						remap({ progress: (3 - t) * fadeRate })
					)
				: 1;
		const index = Math.min(profile.frames - 1, Math.max(0, target - delay));
		return {
			index,
			opacity: profile.fadeIn
				? Math.min(opacity, remap({ progress: t / profile.fadeIn }))
				: opacity,
		};
	};
}
function dodge({ base, source }: { base: number; source: number }) {
	if (base === 0) return 0;
	return source === 255 ? 255 : Math.min(255, (base * 255) / (255 - source));
}
export function compositePlate({
	input,
	plate,
	packed,
	blend,
	gain = 1,
	opacity,
}: {
	input: Uint8Array;
	plate: Uint8Array;
	packed: boolean;
	blend?: PlatePreset["blend"];
	gain?: number;
	opacity: number;
}) {
	if (plate.length !== input.length || input.length % 4 !== 0)
		throw new RangeError("Invalid plate dimensions.");
	const out = new Uint8ClampedArray(input);
	for (let i = 0; i < input.length; i += 4) {
		const alpha = plate[i + 3];
		if (packed && alpha === 0) continue;
		for (let j = i; j < i + 3; j++) {
			const base = input[j];
			const pixel =
				blend === "multiply"
					? (base * plate[j]) / 255
					: blend === "add"
						? Math.min(255, base + plate[j])
						: blend === "color-dodge"
							? dodge({ base, source: plate[j] })
							: blend === "lighten"
								? Math.max(base, plate[j] * gain)
								: packed
									? plate[j] + base * (1 - alpha / 255)
									: base + ((255 - base) * plate[j]) / 255;
			out[j] = base + (pixel - base) * opacity;
		}
	}
	return new Uint8Array(out.buffer);
}
