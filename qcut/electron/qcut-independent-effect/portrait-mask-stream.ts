import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { usesCameraSkin } from "./camera-skin.js";
import type { Portrait } from "./portrait-assets.js";
import { updatePortraitMask } from "./portrait-cutout.js";

export function maskStream({
	width,
	height,
	orientation,
	retainOnEmpty = false,
}: Pick<SkinMaskFrame, "width" | "height" | "orientation"> & {
	retainOnEmpty?: boolean;
}) {
	const data = Buffer.alloc(width * height * 4);
	const expanded = new Uint32Array(
		data.buffer,
		data.byteOffset,
		width * height
	);
	const bottomUpStride = orientation === "bottom-left" ? width : undefined;
	return {
		texture: { width, height, stream: true },
		data,
		update({ mask }: { mask: SkinMaskFrame }) {
			if (
				mask.orientation !== orientation ||
				mask.width !== width ||
				mask.height !== height
			)
				throw new Error("Unexpected portrait matte layout.");
			updatePortraitMask({
				bytes: mask.bytes,
				bottomUpStride,
				expanded,
				retainOnEmpty,
			});
		},
	};
}

export function portraitMaskStream({
	first,
	profile,
}: {
	first?: Pick<SkinMaskFrame, "width" | "height">;
	profile: Portrait;
}) {
	if (!first || profile.kind === "face-projection") return undefined;
	return maskStream({
		width: first.width,
		height: first.height,
		orientation: usesCameraSkin(profile) ? "bottom-left" : "top-left",
		retainOnEmpty:
			profile.kind === "portrait-disturbance" ||
			profile.kind === "portrait-eraser" ||
			(profile.kind === "portrait-lumi" &&
				(profile.layout === "roses" || profile.layout === "clouds")) ||
			(profile.kind === "portrait-surface" && profile.layout === "halo"),
	});
}
