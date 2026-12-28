import type { EffectAsset } from "./texture-asset.js";
import type { HeadComposition } from "./head-layer.js";
import type { Magnifier } from "./face-magnifier.js";
import type { WarpProfile } from "./warp-asset.js";
import type { FaceMaterial } from "./lumi-face-material.js";
import type { ClipPin } from "./layer-video.js";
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
	space?: "face" | "camera" | "roll";
}

interface SpriteTiming {
	head?: HeadComposition;
	frames?: EffectAsset;
	magnifier?: Magnifier;
	warp?: Pick<WarpProfile, "input" | "boundary" | "organ"> & {
		strength: number;
		adjustIntensity?: boolean;
	};
	material?: FaceMaterial;
	loopSeconds?: number;
	animation?: "message" | "bounce";
	sequenceClock?: "repeat" | "hold" | "extended";
	weightedAlpha?: boolean;
}
export interface LumiFaceProfile extends PresetControls, SpriteTiming {
	family: "face-prop";
	kind: "lumi-face";
	effectId: string;
	resourceId: string;
	packageHash: string;
	name: string;
	category: string;
	vip: boolean;
	requiresMatte: boolean;
	streams: readonly TextureSequence[];
	clip?: ClipPin;
	sprites: readonly FaceSprite[];
	speedRange?: readonly [low: number, high: number];
	repeatedEndpoint?: boolean;
}

export function face({
	frames,
	head,
	magnifier,
	warp,
	material,
	animation,
	sequenceClock,
	weightedAlpha,
	loopSeconds,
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
	clip,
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
> &
	SpriteTiming & {
		controls: readonly (readonly [key: string, value: number])[];
	} & (
		| {
				fps: number;
				sources: readonly TextureSequence["strips"][number][];
				clip?: never;
		  }
		| { clip: ClipPin; fps?: never; sources?: never }
	)): LumiFaceProfile {
	const [primary, secondary, ...extraControls] = controls.map(
		([key, defaultValue]) => ({ key: "effects_adjust_" + key, defaultValue })
	);
	if (
		clip &&
		(!clip.packed ||
			clip.width % 2 ||
			sprites.some((sprite) => sprite.source !== 0))
	)
		throw new Error("Expected one split-alpha face video.");
	return {
		family: "face-prop",
		frames,
		head,
		magnifier,
		warp,
		animation,
		sequenceClock,
		weightedAlpha,
		loopSeconds,
		kind: "lumi-face",
		name,
		effectId,
		resourceId,
		packageHash,
		category,
		vip,
		defaultDurationMs,
		material,
		requiresMatte: !!material,
		slider: primary.key,
		defaultValue: primary.defaultValue,
		secondarySlider: secondary.key,
		secondaryDefault: secondary.defaultValue,
		extraControls,
		sprites,
		speedRange,
		repeatedEndpoint,
		clip,
		streams: clip ? [] : sources.map((strip) => ({ fps, strips: [strip] })),
	};
}
