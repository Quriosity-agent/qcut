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
	layout,
}: {
	data: readonly T[];
	empty: T;
	layout?: LookProfile["layout"];
}) {
	if (data.length < 9) throw new Error("Missing eye or cheek layers.");
	// Vampire binds a transparent contour even though the package has a contour PNG.
	const contour = layout === "vampire" ? empty : data[2];
	return [
		data[0],
		data[1],
		contour,
		data[3],
		data[4],
		empty,
		data[5],
		data[6],
		empty,
		...data.slice(7),
	];
}

export function lookImages({ profile }: { profile: LookProfile }) {
	return lookAtlas<{ width: number; height: number; index: number | null }>({
		layout: profile.layout,
		data: profile.images.map(({ width, height }, index) => ({
			width,
			height,
			index,
		})),
		empty: { width: 1, height: 1, index: null },
	});
}
