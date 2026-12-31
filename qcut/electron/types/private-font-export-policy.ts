import type { ClaudeTimeline } from "./claude-api.js";

// ASS receives only the CSS alias. The live editor resolves the asset ID and rasterizes the glyphs.
export function timelineRequiresPrivateFontRenderer({
	timeline,
}: {
	timeline: ClaudeTimeline;
}): boolean {
	return timeline.tracks.some(
		(track) =>
			!track.hidden &&
			track.elements.some((element) => {
				if (
					element.type !== "text" ||
					element.hidden ||
					!element.content?.trim() ||
					element.endTime <= element.startTime ||
					element.jianyingTextStyle ||
					element.style?.jianyingTextStyle
				)
					return false;
				const asset = element.fontAsset ?? element.style?.fontAsset;
				return Boolean(
					asset &&
						typeof asset === "object" &&
						"kind" in asset &&
						asset.kind === "local-font" &&
						"source" in asset &&
						asset.source === "jianying-cache"
				);
			})
	);
}
