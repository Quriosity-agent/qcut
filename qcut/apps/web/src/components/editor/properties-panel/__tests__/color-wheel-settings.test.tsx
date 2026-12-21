import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_MEDIA_COLOR_SETTINGS } from "@/lib/color/color-properties";
import { ColorWheelSettingsPanel } from "../color/color-wheel-settings";

function basicGradeBindings() {
	const settings = {
		...DEFAULT_MEDIA_COLOR_SETTINGS,
		basic: { ...DEFAULT_MEDIA_COLOR_SETTINGS.basic, exposure: 1 },
	};
	return {
		settings,
		resolvedSettings: settings,
		currentFrame: 0,
		onSettingsChange: vi.fn(),
		onPropertyChange: vi.fn(),
		onToggleKeyframe: vi.fn(),
		onCurvePointsChange: vi.fn(),
		onToggleCurveKeyframe: vi.fn(),
		onSeekFrame: vi.fn(),
		onApplyAll: vi.fn(),
		onSavePreset: vi.fn(),
		onInteractionStart: vi.fn(),
		onInteractionEnd: vi.fn(),
	};
}

const applyAll = { name: "应用调色到全部片段" };

describe("ColorWheelSettingsPanel", () => {
	it("applies a basic grade while wheels are disabled and keyframes are collapsed", () => {
		const bindings = basicGradeBindings();
		render(<ColorWheelSettingsPanel bindings={bindings} showApplyAll />);

		expect(
			screen.getByRole("checkbox", { name: "启用色轮" })
		).not.toBeChecked();
		const button = screen.getByRole("button", applyAll);
		expect(screen.getByTestId("color-module-wheels")).not.toContainElement(
			button
		);
		fireEvent.click(button);
		expect(bindings.onApplyAll).toHaveBeenCalledOnce();
		expect(bindings.onSettingsChange).not.toHaveBeenCalled();
	});

	it("omits apply-all for adjustment layers", () => {
		render(<ColorWheelSettingsPanel bindings={basicGradeBindings()} />);
		expect(
			screen.queryByRole("button", { ...applyAll, hidden: true })
		).toBeNull();
	});
});
