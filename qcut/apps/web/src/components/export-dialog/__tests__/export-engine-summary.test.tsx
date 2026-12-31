import { describe, expect, it } from "vitest";
import { render, screen } from "@/test/test-utils";
import { ExportFormat } from "@/types/export";
import { DetailsCard } from "../export-settings-cards";

describe("export engine summary", () => {
	const settings = {
		resolution: { label: "1080×1920" },
		estimatedSize: "10 MB",
		timelineDuration: 10,
		format: ExportFormat.MP4,
		frameRate: 30,
		engineRecommendation: "Native FFmpeg CLI (High Performance)",
	} as const;

	it("does not mislabel a manual selection with a stale recommendation", () => {
		const { rerender } = render(
			<DetailsCard {...settings} engineType="auto" />
		);
		expect(
			screen.getByText(/Recommended engine.*Native FFmpeg CLI/)
		).toBeTruthy();
		rerender(<DetailsCard {...settings} engineType="standard" />);
		expect(screen.getByText("Standard")).toBeTruthy();
		expect(screen.queryByText(/Native FFmpeg CLI/)).toBeNull();
		rerender(
			<DetailsCard {...settings} engineType="cli" engineRecommendation={null} />
		);
		expect(screen.getByText("Native CLI")).toBeTruthy();
	});
});
