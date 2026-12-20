import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	COLOR_PRESET_STORAGE_KEY,
	copyGradeToClip,
	createColorPreset,
	getGradeTargets,
	loadColorPresets,
	persistColorPresets,
} from "../color-presets";
import { DEFAULT_MEDIA_COLOR_SETTINGS } from "../color-properties";

describe("color presets", () => {
	const storage = new Map<string, string>();
	beforeEach(() => {
		storage.clear();
		vi.mocked(localStorage.getItem).mockImplementation(
			(key) => storage.get(key) ?? null
		);
		vi.mocked(localStorage.setItem).mockImplementation((key, value) => {
			storage.set(key, value);
		});
		vi.mocked(localStorage.removeItem).mockImplementation((key) => {
			storage.delete(key);
		});
	});

	it("saves named presets without clip-local masks or animation", () => {
		const settings = structuredClone(DEFAULT_MEDIA_COLOR_SETTINGS);
		settings.basic.exposure = 1.2;
		settings.mask = { enabled: true, maskIds: ["clip-mask"], invert: true };
		settings.keyframes = {
			"basic.exposure": [
				{ id: "exposure", frame: 10, value: 1.2, easing: "linear" },
			],
		};
		settings.curveShapeKeyframes = {
			"curves.master": [
				{
					id: "shape",
					frame: 10,
					points: settings.curves.master,
					easing: "linear",
				},
			],
		};
		const preset = createColorPreset({ settings, name: "  Night grade  " });
		expect(preset.name).toBe("Night grade");
		expect(preset.color.basic.exposure).toBe(1.2);
		expect(preset.color.mask).toEqual({
			enabled: false,
			maskIds: [],
			invert: false,
		});
		expect(preset.color.keyframes).toEqual({});
		expect(preset.color.curveShapeKeyframes).toEqual({});
	});

	it("targets only other unlocked image and video clips, including repeated sources", () => {
		const clip = ({ id, mediaId }: { id: string; mediaId: string }) => ({
			type: "media" as const,
			id,
			mediaId,
			name: id,
			duration: 1,
			startTime: 0,
			trimStart: 0,
			trimEnd: 0,
		});
		const track = {
			id: "main",
			name: "Main",
			type: "media" as const,
			elements: [
				clip({ id: "source", mediaId: "video" }),
				clip({ id: "copy", mediaId: "video" }),
				clip({ id: "photo", mediaId: "image" }),
				clip({ id: "voice", mediaId: "audio" }),
				clip({ id: "offline", mediaId: "missing" }),
			],
		};
		const targets = getGradeTargets({
			sourceId: "source",
			mediaItems: [
				{ id: "video", type: "video" },
				{ id: "image", type: "image" },
				{ id: "audio", type: "audio" },
			],
			tracks: [
				track,
				{ ...track, id: "locked", locked: true },
				{ ...track, id: "sound", type: "audio" },
			],
		});
		expect(
			targets.map(({ trackId, element }) => [trackId, element.id])
		).toEqual([
			["main", "copy"],
			["main", "photo"],
		]);
	});

	it("copies the grade while retaining the receiving clip’s masks and animation", () => {
		const source = structuredClone(DEFAULT_MEDIA_COLOR_SETTINGS);
		source.wheels.strength = 80;
		source.mask = { enabled: true, maskIds: ["source"], invert: true };
		const target = structuredClone(DEFAULT_MEDIA_COLOR_SETTINGS);
		target.mask = { enabled: true, maskIds: ["destination"], invert: false };
		target.keyframes = {
			"basic.exposure": [
				{ id: "exposure", frame: 4, value: 0.6, easing: "linear" },
			],
		};
		target.curveShapeKeyframes = {
			"curves.master": [
				{
					id: "curve",
					frame: 4,
					points: target.curves.master,
					easing: "linear",
				},
			],
		};
		const copied = copyGradeToClip({ source, target });
		expect(copied.wheels.strength).toBe(80);
		expect(copied.mask).toEqual(target.mask);
		expect(copied.keyframes).toEqual(target.keyframes);
		expect(copied.curveShapeKeyframes).toEqual(target.curveShapeKeyframes);
		copied.mask.maskIds.push("extra");
		copied.wheels.strength = 0;
		expect(target.mask.maskIds).toEqual(["destination"]);
		expect(source.wheels.strength).toBe(80);
		expect(copyGradeToClip({ source }).mask).toEqual(
			DEFAULT_MEDIA_COLOR_SETTINGS.mask
		);
	});

	it("persists, reloads, and safely rejects malformed storage", () => {
		const preset = createColorPreset({
			settings: structuredClone(DEFAULT_MEDIA_COLOR_SETTINGS),
			name: "Reusable",
		});
		persistColorPresets({ presets: [preset] });
		const stored = localStorage.getItem(COLOR_PRESET_STORAGE_KEY);
		expect(stored).not.toBeNull();
		expect(JSON.parse(stored ?? "[]")).toHaveLength(1);
		expect(loadColorPresets()).toEqual([preset]);
		localStorage.setItem(COLOR_PRESET_STORAGE_KEY, "not-json");
		expect(loadColorPresets()).toEqual([]);
	});
});
