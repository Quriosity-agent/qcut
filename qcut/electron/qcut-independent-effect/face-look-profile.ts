import type { SeekFaceProfile } from "./seek-face.js";
import type { EffectAsset } from "./texture-asset.js";

export function source({
	file,
	size,
	sha256,
}: {
	file: string;
	size: number;
	sha256: string;
}): EffectAsset {
	return { segments: file.split("/"), size, sha256 };
}
export function picture({
	width,
	height,
	...file
}: Parameters<typeof source>[0] & { width: number; height: number }) {
	return { ...source(file), width, height };
}
export interface LookProfile
	extends Omit<SeekFaceProfile, "kind" | "rig" | "requiresMatte"> {
	kind: "face-look";
	layout: "heart" | "vampire" | "gothic" | "angel";
	requiresMatte: boolean;
	files: readonly EffectAsset[];
	images: readonly ReturnType<typeof picture>[];
}
export function lookCoordinates({ layout }: Pick<LookProfile, "layout">) {
	return {
		paint: layout === "gothic" ? "compact" : "classic",
		stencil: layout === "angel" || layout === "gothic" ? "compact" : "classic",
	} as const;
}

export function lookProjection({
	profile,
}: {
	profile: Pick<LookProfile, "layout">;
}) {
	if (profile.layout === "angel") return "sprite";
	if (profile.layout === "vampire") return "base";
}

export function lookAtlas<T>({
	data,
	empty,
}: {
	data: readonly T[];
	empty: T;
}) {
	if (data.length < 9) throw new Error("Missing eye or cheek layers.");
	return [
		...data.slice(0, 5),
		empty,
		data[5],
		data[6],
		empty,
		...data.slice(7),
	];
}
