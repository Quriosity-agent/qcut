import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	markCompositionPainted,
	usePreviewCaptureSurface,
} from "../use-preview-capture-surface";

function Preview({
	visible = true,
	pausedTime = 0,
	projectId = "first",
}: {
	visible?: boolean;
	pausedTime?: number | null;
	projectId?: string;
}) {
	const { bindCaptureSurface } = usePreviewCaptureSurface({
		projectId,
		pausedTime,
	});
	return visible ? (
		<div ref={bindCaptureSurface} data-testid="surface" />
	) : null;
}

function flushFrame() {
	vi.advanceTimersToNextFrame();
}

describe("paused preview capture", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		cleanup();
		vi.useRealTimers();
	});

	it("confirms frame zero when the first import mounts the surface without a seek", () => {
		const { rerender } = render(<Preview visible={false} />);
		flushFrame();
		rerender(<Preview />);
		const surface = screen.getByTestId("surface");
		flushFrame();
		expect(surface.dataset.qcutPaintedTime).toBeUndefined();
		flushFrame();
		expect(surface.dataset.qcutPaintedTime).toBe("0");
		rerender(<Preview visible={false} />);
		expect(surface.dataset.qcutPaintedTime).toBeUndefined();
		rerender(<Preview />);
		flushFrame();
		flushFrame();
		expect(screen.getByTestId("surface").dataset.qcutPaintedTime).toBe("0");
	});

	it("retires the previous time on a seek, playback or a project switch", () => {
		const { rerender } = render(<Preview pausedTime={1} />);
		const { dataset } = screen.getByTestId("surface");
		flushFrame();
		rerender(<Preview pausedTime={2} />);
		flushFrame();
		expect(dataset.qcutPaintedTime).toBeUndefined();
		flushFrame();
		expect(dataset.qcutPaintedTime).toBe("2");
		rerender(<Preview pausedTime={2} projectId="second" />);
		expect(dataset.qcutPaintedTime).toBeUndefined();
		flushFrame();
		rerender(<Preview pausedTime={null} projectId="second" />);
		flushFrame();
		flushFrame();
		expect(dataset.qcutPaintedTime).toBeUndefined();
	});

	it("ignores a decoded composition that was replaced before it painted", () => {
		const image = document.createElement("img");
		document.body.append(image);
		try {
			image.src = "blob:first";
			markCompositionPainted({ currentTarget: image });
			flushFrame();
			image.src = "blob:second";
			flushFrame();
			expect(image.dataset.paintedSource).toBeUndefined();
			markCompositionPainted({ currentTarget: image });
			flushFrame();
			flushFrame();
			expect(image.dataset.paintedSource).toBe(image.src);
		} finally {
			image.remove();
		}
	});
});
