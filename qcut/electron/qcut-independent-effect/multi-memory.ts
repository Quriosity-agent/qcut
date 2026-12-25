import { instantGraph, instantInputs } from "./multi-memory-instant.js";
import { record, rows, type MemorySettings } from "./multi-memory-tracks.js";
import { searchGraph, searchSettled } from "./multi-memory-search.js";
const formats = [
	["1_1", 1],
	["9_16", 9 / 16],
	["16_9", 16 / 9],
	["5.8", 1.125 / 2.436],
	["2_1", 2],
	["3_4", 0.75],
	["4_3", 4 / 3],
	["1.85_1", 1.85],
	["2.35_1", 2.35],
] as const;
export function selectedFormat({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const aspect = width / height;
	let best = 0;
	for (let j = 1; j < formats.length; j++)
		if (Math.abs(formats[j][1] - aspect) < Math.abs(formats[best][1] - aspect))
			best = j;
	return { suffix: formats[best][0], id: "image_" + best };
}
export function selectMemoryImages({
	data,
	width,
	height,
}: Pick<MemorySettings, "data" | "width" | "height">) {
	const doc = record(data);
	if (doc.w === 1000 && doc.h === 1000) return [];
	if (doc.w !== 1080 || doc.h !== 1920)
		throw new Error("Unexpected memory composition.");
	const { id } = selectedFormat({ width, height });
	if (
		!rows(doc.assets).some(
			(a) => a.id === id && a.p === "img_" + id.slice(6) + ".png"
		)
	)
		throw new Error("Missing photo frame.");
	return [id];
}
export function memoryInputs({
	effectId,
	data,
	seconds,
	speed,
}: Omit<MemorySettings, "textures"> & { seconds: number }):
	| readonly number[]
	| undefined {
	if (
		!Number.isFinite(seconds) ||
		seconds < 0 ||
		!Number.isFinite(speed) ||
		speed <= 0
	)
		return undefined;
	if (effectId === "7584420975496760639" && searchSettled({ seconds, speed }))
		return [0];
	if (effectId === "7651847893602651416") {
		try {
			return instantInputs({ data, seconds, speed });
		} catch {
			return undefined;
		}
	}
	return undefined;
}

export function multiMemoryGraph(settings: MemorySettings) {
	if (settings.effectId === "7651847893602651416")
		return instantGraph({ settings, suffix: selectedFormat(settings).suffix });
	if (settings.effectId === "7584420975496760639") return searchGraph(settings);
	throw new Error("Unknown memory composition.");
}
