import { orientHairLut } from "./portrait-hair.js";
import { premultiplyRgba } from "./layer-alpha.js";
import type { Portrait } from "./portrait-assets.js";
import { premultiplyInk } from "./portrait-ink.js";

export function applyPortraitAlpha({
	profile,
	pixels,
}: {
	profile: Portrait;
	pixels: readonly Buffer[];
}) {
	if (profile.kind === "portrait-relight") {
		premultiplyRgba({ pixels: pixels.slice(-3), rounding: "byte" });
		return;
	}
	if (
		profile.kind === "portrait-hair" ||
		profile.kind === "portrait-digital" ||
		(profile.kind === "portrait-camera" && profile.layout === "reversal")
	) {
		if (profile.kind === "portrait-hair")
			orientHairLut({ image: profile.images[0], pixels: pixels[0] });
		// Lookup textures use straight RGB. Only the final plate is composited.
		premultiplyRgba({ pixels: pixels.slice(-1), rounding: "byte" });
		return;
	}
	if (
		profile.kind === "portrait-bokeh" ||
		profile.kind === "portrait-vhs" ||
		(profile.kind === "portrait-collage" && profile.layout === "torn") ||
		(profile.kind === "portrait-lumi" && profile.layout === "paper-cut")
	) {
		premultiplyRgba({ pixels, rounding: "byte" });
		return;
	}
	if (profile.kind === "portrait-stroke" && profile.layout === "ink") {
		premultiplyInk({ pixels });
		return;
	}
	if (
		profile.kind === "body-beam" ||
		profile.kind === "body-trail" ||
		(profile.kind === "portrait-stroke" && profile.layout === "chant")
	)
		premultiplyRgba({ pixels });
}
