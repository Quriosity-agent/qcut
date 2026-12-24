import { FOOTAGE_LIGHT_PRESETS } from "./layer-footage-light-presets.js";
import { FOOTAGE_WEATHER_PRESETS } from "./layer-footage-weather-presets.js";
import { FOOTAGE_SCENERY_PRESETS } from "./layer-footage-scenery-presets.js";
import { FOOTAGE_PEARL_PRESETS } from "./layer-footage-pearl-presets.js";

export const LAYER_FOOTAGE_PRESETS = [
	...FOOTAGE_LIGHT_PRESETS,
	...FOOTAGE_WEATHER_PRESETS,
	...FOOTAGE_SCENERY_PRESETS,
	...FOOTAGE_PEARL_PRESETS,
] as const;
