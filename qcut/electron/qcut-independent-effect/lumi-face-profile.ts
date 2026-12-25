import type { PresetControls } from "./animated-presets.js";
import type { TextureSequence } from "./seek-stream.js";

type Curve = readonly [low: number, defaultValue: number, high: number];
interface FaceSprite {
	x: Curve;
	y: Curve;
	scale: Curve;
	pivot: readonly [number, number];
	angle: number;
	source: number;
}

export interface LumiFaceProfile extends PresetControls {
	family: "face-prop";
	kind: "lumi-face";
	effectId: string;
	resourceId: string;
	packageHash: string;
	name: string;
	category: string;
	vip: boolean;
	requiresMatte: false;
	streams: readonly TextureSequence[];
	sprites: readonly FaceSprite[];
	speedRange?: readonly [low: number, high: number];
	repeatedEndpoint?: boolean;
}

export function face({
	name,
	effectId,
	resourceId,
	packageHash,
	category,
	vip,
	defaultDurationMs,
	controls,
	fps,
	sources,
	sprites,
	speedRange,
	repeatedEndpoint,
}: Pick<
	LumiFaceProfile,
	| "name"
	| "effectId"
	| "resourceId"
	| "packageHash"
	| "category"
	| "vip"
	| "defaultDurationMs"
	| "sprites"
	| "speedRange"
	| "repeatedEndpoint"
> & {
	controls: readonly (readonly [key: string, value: number])[];
	fps: number;
	sources: readonly TextureSequence["strips"][number][];
}): LumiFaceProfile {
	const [primary, secondary, ...extraControls] = controls.map(
		([key, defaultValue]) => ({ key: "effects_adjust_" + key, defaultValue })
	);
	return {
		family: "face-prop",
		kind: "lumi-face",
		name,
		effectId,
		resourceId,
		packageHash,
		category,
		vip,
		defaultDurationMs,
		requiresMatte: false,
		slider: primary.key,
		defaultValue: primary.defaultValue,
		secondarySlider: secondary.key,
		secondaryDefault: secondary.defaultValue,
		extraControls,
		sprites,
		speedRange,
		repeatedEndpoint,
		streams: sources.map((strip) => ({ fps, strips: [strip] })),
	};
}
