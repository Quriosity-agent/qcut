import type { EffectInstance } from "@qcut/editor-core";
import type { EffectPreset } from "@/types/effects";
import { inferEffectType } from "@/lib/utils/effects";
import { generateUUID } from "@/lib/utils";

export function createPresetInstance({
	preset,
}: {
	preset: EffectPreset;
}): EffectInstance {
	return {
		id: generateUUID(),
		presetId: preset.id,
		name: preset.name,
		effectType: preset.effectType ?? inferEffectType(preset.parameters),
		parameters: { ...preset.parameters },
		renderProgram: preset.renderProgram,
		audioCompanion: preset.audioCompanion,
		duration: 0,
		enabled: true,
		engine: preset.engine,
		packageHash: preset.packageHash,
		adjustParameters: preset.adjustParameters,
		adjustValues:
			preset.engine === "qcut-independent"
				? []
				: preset.adjustParameters?.map((parameter) => ({
						key: parameter.key,
						value: parameter.defaultValue,
					})),
	};
}

export const createRegionEffectInstance = createPresetInstance;
