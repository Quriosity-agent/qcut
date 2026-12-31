interface PortableSettings {
	type?: string;
	direction?: string;
	easing?: string;
	maskShape?: string;
	tuning?: { intensity?: number; frequency?: number; tint?: string };
}

interface StandardBinding extends PortableSettings {
	hostId: string;
	type: string;
}

// Portable defaults are part of the identity. Edited parameters must stay editable,
// even when two cards have the same name or share a portable renderer.
export const STANDARD_TRANSITION_BINDINGS: ReadonlyMap<
	string,
	StandardBinding
> = new Map<string, StandardBinding>([
	["dissolve", { hostId: "dissolve", type: "dissolve", easing: "linear" }],
	[
		"zoom-blur",
		{ hostId: "lens-rush", type: "zoom-blur", tuning: { intensity: 0.85 } },
	],
	[
		"page-flip",
		{
			hostId: "page-turn",
			type: "page-flip",
			easing: "linear",
			direction: "left",
			tuning: { intensity: 0.7 },
		},
	],
	[
		"move-left",
		{
			hostId: "move-left",
			type: "push",
			easing: "easeInOutQuint",
			direction: "right",
		},
	],
	[
		"move-right",
		{
			hostId: "move-right",
			type: "push",
			easing: "easeInOutQuint",
			direction: "left",
		},
	],
	[
		"dissolve-zoom-in",
		{ hostId: "dolly-fade", type: "zoom-in-blur", tuning: { intensity: 0.22 } },
	],
	[
		"additive-overlay",
		{
			hostId: "overlay",
			type: "flash",
			tuning: { intensity: 0.32, tint: "#ffffff" },
		},
	],
	[
		"radial-burst",
		{ hostId: "radial-zoom", type: "zoom-blur", tuning: { intensity: 0.85 } },
	],
	[
		"shake-zoom",
		{
			hostId: "shake-zoom",
			type: "shake",
			tuning: { intensity: 0.9, frequency: 7 },
		},
	],
	[
		"memory-slide-down",
		{
			hostId: "ae-memory-slide",
			type: "whip-pan",
			direction: "down",
			tuning: { intensity: 0.55, tint: "#fff6e8" },
		},
	],
	[
		"light-sweep",
		{
			hostId: "seq-light-sweep",
			type: "light-leak",
			direction: "right",
			tuning: { intensity: 0.8, tint: "#ffd27a" },
		},
	],
	[
		"mosaic-shuffle",
		{
			hostId: "camera-rebuild",
			type: "pixelate",
			tuning: { intensity: 0.85, frequency: 8 },
		},
	],
	[
		"circle-expand",
		{ hostId: "circle-mask-in", type: "texture-mask", maskShape: "circle" },
	],
	[
		"blinds-sweep",
		{ hostId: "seq-blind-wipe", type: "texture-mask", maskShape: "blinds" },
	],
	[
		"curtain-open",
		{ hostId: "stage-open", type: "texture-mask", maskShape: "curtain" },
	],
	[
		"fold-unfold",
		{
			hostId: "book-unfold",
			type: "page-flip",
			direction: "left",
			tuning: { intensity: 1.4 },
		},
	],
]);

export function matchesStandardSettings({
	binding,
	settings,
}: {
	binding: StandardBinding;
	settings: PortableSettings;
}) {
	// Timeline reconciliation clamps the stock shake and mosaic frequencies to 4.
	const frequency = binding.tuning?.frequency;
	const matchesFrequency =
		settings.tuning?.frequency === frequency ||
		(frequency !== undefined &&
			frequency > 4 &&
			settings.tuning?.frequency === 4);
	return (
		settings.type === binding.type &&
		settings.direction === binding.direction &&
		(settings.easing ?? "easeInOut") === (binding.easing ?? "easeInOut") &&
		settings.maskShape === binding.maskShape &&
		settings.tuning?.intensity === binding.tuning?.intensity &&
		settings.tuning?.tint === binding.tuning?.tint &&
		matchesFrequency
	);
}
