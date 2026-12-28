import { dirname, join } from "node:path";
import { lstatSync } from "node:fs";
import type { FacePropSample } from "./face-prop-transform.js";
import type { focusPaths } from "./focus-stream.js";
import { faceSlots } from "./tint-surface.js";
import { managedTrackerRoot } from "./tracker-paths.js";

export function needsMakeupStyles({
	profile,
}: {
	profile: { kind: string; layout?: unknown; booth?: unknown };
}) {
	switch (profile.kind) {
		case "face-eye-makeup":
			return !!profile.booth;
		case "face-expression-sticker":
			return true;
		case "face-look":
			return profile.layout === "gothic";
		case "face-festive":
			return profile.layout === "tree";
		case "face-gloss":
			return profile.layout === "scar" || profile.layout === "snow";
		default:
			return false;
	}
}

export function makeupStyleRoot() {
	try {
		return (
			managedTrackerRoot({ feature: "effect-makeup" }) ??
			managedTrackerRoot({ feature: "effect-cartoon" })
		);
	} catch {
		// A partial pack must disable only the profiles that use its selector.
		return;
	}
}

interface Packet<T> {
	packetSize: number;
	decode: ({ bytes }: { bytes: Buffer }) => T | null;
}

// Both booth and fitted captures start with the crowd mesh count. Booth
// landmarks hold only the primary face, even if several meshes follow.
export function styledPacket<T extends FacePropSample>({
	packetSize,
	decode,
}: Packet<T>): Packet<T> {
	return {
		packetSize: packetSize + faceSlots,
		decode({ bytes }) {
			if (bytes.length !== packetSize + faceSlots)
				throw new Error("Unexpected makeup style packet size.");
			const payload = bytes.subarray(faceSlots);
			const count = payload.readFloatLE(0);
			const routes = Array.from(bytes.subarray(0, faceSlots));
			if (
				!Number.isInteger(count) ||
				count < 0 ||
				count > faceSlots ||
				routes.some((v, i) => v > 2 || (i >= count && v !== 0))
			)
				throw new Error("Invalid makeup style slots.");
			const sample = decode({ bytes: payload });
			if (!!sample !== count > 0)
				throw new Error("Inconsistent makeup style subject.");
			return sample ? { ...sample, makeupStyles: routes } : null;
		},
	};
}

export function styleCapture<T extends FacePropSample>({
	enabled,
	resolved,
	...packet
}: Packet<T> & {
	enabled: boolean;
	resolved: NonNullable<ReturnType<typeof focusPaths>>;
}) {
	if (!enabled) return { resolved, ...packet };
	const folder = makeupStyleRoot();
	if (!folder)
		throw new Error(
			"Install effect-makeup in Model Manager for tracked makeup."
		);
	const modules = [
		"effect_makeup_styles.py",
		"effect_portrait_attributes.py",
	].map((name) => join(dirname(resolved.script), name));
	if (
		!modules.every((file) =>
			lstatSync(file, { throwIfNoEntry: false })?.isFile()
		)
	)
		throw new Error("Incomplete makeup style runtime.");
	return {
		resolved: {
			...resolved,
			flags: [...resolved.flags, "--makeup-styles", folder],
			files: [
				...resolved.files,
				...modules,
				join(folder, "effect-attribute-age-v1.npz"),
			],
		},
		...styledPacket(packet),
	};
}
