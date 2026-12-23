import type { PlatePreset } from "./plate-presets.js";

function curve({ t }: { t: number }) {
	return t * (0.5 + t * (1.5 - t));
}

// The native time remap uses ten bisections even for diagonal Bezier handles.
// Replacing it with the identity changes the selected frame near half steps.
function remap({ progress }: { progress: number }) {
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

export function createPlateClock({
	profile,
	value,
}: {
	profile: Pick<PlatePreset, "fps" | "frames" | "kind">;
	value?: number;
}) {
	const speed = value === undefined ? 1 : Math.fround(0.5 + 1.5 * value);
	let last = 0,
		delay = 1;
	return ({ seconds }: { seconds: number }) => {
		const t = ((Math.round(seconds * 1e6) / 1e6) * speed) % 3;
		const target = Math.min(
			profile.frames - 1,
			Math.round(remap({ progress: t / 3 }) * 3 * profile.fps)
		);
		// A seek to frame zero primes the texture immediately. The looping halo
		// also primes on reaching its final source frame before a wrap.
		if (target < last)
			delay =
				target === 0 ||
				(profile.kind === "firework-halo" && last === profile.frames - 1)
					? 0
					: 1;
		last = target;
		const opacity =
			profile.kind === "floating-dust"
				? Math.min(remap({ progress: t * 3 }), remap({ progress: (3 - t) * 6 }))
				: 1;
		return { index: Math.max(0, target - delay), opacity };
	};
}

export function compositePlate({
	input,
	plate,
	packed,
	opacity,
}: {
	input: Uint8Array;
	plate: Uint8Array;
	packed: boolean;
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
			const pixel = packed
				? plate[j] + base * (1 - alpha / 255)
				: base + ((255 - base) * plate[j]) / 255;
			out[j] = base + (pixel - base) * opacity;
		}
	}
	return new Uint8Array(out.buffer);
}
