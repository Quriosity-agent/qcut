import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { measureFilterLabMasks } from "../../electron/native-pipeline/filters/filter-lab-image-metrics.js";
import {
	encodeSkinMask,
	type SkinMaskFrame,
	type SkinMaskSource,
} from "../../electron/qcut-independent-filter/skin-mask-source.js";

function inspectMask({ mask }: { mask: SkinMaskFrame }) {
	const { width, height } = mask;
	const pixels = encodeSkinMask({ mask }).subarray(-(width * height));
	let foreground = 0;
	for (const value of pixels) if (value >= 128) foreground++;
	return {
		frame: { width, height, pixels },
		evidence: {
			width,
			height,
			foreground,
			sha256: createHash("sha256").update(pixels).digest("hex"),
		},
	};
}

// Observe the candidate's exact Metal input. The reference only enters after render.
export function observeSkinSource({ source }: { source: SkinMaskSource }) {
	let sample: { mask: SkinMaskFrame; elapsedMs: number } | undefined;
	const maskSource: SkinMaskSource = {
		...source,
		async render(request) {
			if (sample) throw new Error("Expected one skin mask per frame.");
			const start = performance.now();
			const mask = await source.render(request);
			sample = { mask, elapsedMs: performance.now() - start };
			return mask;
		},
		dispose: () => source.dispose(),
	};
	function compare({ reference }: { reference: SkinMaskFrame | undefined }) {
		if (!sample || !reference)
			throw new Error("Missing candidate or reference skin mask.");
		const { mask, elapsedMs } = sample;
		sample = undefined;
		const native = inspectMask({ mask: reference });
		const candidate = inspectMask({ mask });
		const dimensionsMatch =
			reference.width === mask.width && reference.height === mask.height;
		const details = {
			native: native.evidence,
			candidate: candidate.evidence,
			dimensionsMatch,
			candidateMs: elapsedMs,
		};
		if (!dimensionsMatch) return details;
		const metrics = measureFilterLabMasks({
			reference: native.frame,
			candidate: candidate.frame,
		});
		let max = 0;
		for (let i = 0; i < native.frame.pixels.length; i++) {
			const delta = native.frame.pixels[i] - candidate.frame.pixels[i];
			max = Math.max(max, Math.abs(delta));
		}
		return {
			...details,
			...metrics,
			maskMae255: metrics.maskMae * 255,
			maskMax: max,
		};
	}
	return { maskSource, compare };
}
