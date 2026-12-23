import { compositePlate } from "./plate.js";
import { rescalePlate } from "./plate-sampler.js";
import { decodeEffectPng, readEffectAsset } from "./texture-asset.js";
import type { PlatePreset } from "./plate-presets.js";

export function readPlateUnderlay({
	profile,
	signal,
}: {
	profile: PlatePreset;
	signal?: AbortSignal;
}) {
	const png = profile.underlay;
	if (!png) return null;
	return readEffectAsset({
		effectId: profile.effectId,
		packageHash: profile.packageHash,
		segments: ["AmazingFeature", "resource", "images", png.filename],
		size: png.size,
		sha256: png.sha256,
		signal,
	});
}

export async function preparePlateUnderlay({
	profile,
	signal,
	width,
	height,
}: {
	profile: PlatePreset;
	signal: AbortSignal;
	width: number;
	height: number;
}) {
	if (!profile.underlay) return;
	const bytes = await readPlateUnderlay({ profile, signal });
	if (!bytes) throw new Error("Missing or invalid plate underlay.");
	const { textureWidth, textureHeight } = profile.underlay;
	const bitmap = await decodeEffectPng({
		bytes,
		pixels: textureWidth * textureHeight,
		signal,
	});
	const plate = rescalePlate({
		bitmap,
		textureWidth,
		textureHeight,
		width,
		height,
		scale: 1,
	});
	const channels = new Uint8ClampedArray(plate.buffer);
	for (let i = 0; i < plate.length; i += 4) {
		const alpha = plate[i + 3] / 255;
		for (let c = i; c < i + 3; c++) channels[c] *= alpha;
	}
	return ({ input }: { input: Uint8Array }) =>
		compositePlate({ input, plate, packed: true, opacity: 1 });
}

function cubic({ t, a, b }: { t: number; a: number; b: number }) {
	return t * (3 * (1 - t) * ((1 - t) * a + t * b) + t * t);
}

export function discZoom({ time }: { time: number }) {
	if (time <= 0) return 0.83;
	if (time >= 2.44) return 1.01;
	const intro = time < 2;
	const progress = intro ? time / 2 : (time - 2) / 0.44;
	let lo = 0,
		hi = 1;
	for (let i = 0; i < 10; i++) {
		const t = (lo + hi) / 2;
		if (
			cubic({ t, a: intro ? 0.21 : 1 / 6, b: intro ? 5 / 6 : 0.11 }) <= progress
		)
			lo = t;
		else hi = t;
	}
	const amount = cubic({
		t: (lo + hi) / 2,
		a: intro ? 0 : 1 / 6,
		b: intro ? 5 / 6 : 1,
	});
	return intro ? 0.83 + 0.05 * amount : 0.88 + 0.13 * amount;
}
