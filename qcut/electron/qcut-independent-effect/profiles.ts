import { LUMI_FACE_PROFILES } from "./lumi-face-presets.js";
import { FOLLOW_PROFILES } from "./follow-presets.js";
import { AVATAR_PROFILES } from "./avatar-presets.js";
import { FACE_PROP_PROFILES } from "./face-prop-presets.js";
import { PORTRAIT_PROFILES } from "./portrait-presets.js";
import { TEMPLATE_PROFILES } from "./multi-input-plan.js";
import { SEEK_PRESETS } from "./seek-presets.js";
import { SWEEP_PRESETS } from "./sweep-presets.js";
import { MAGNIFIER_PRESETS } from "./magnifier-presets.js";
import { TRAVEL_PRESETS } from "./travel-presets.js";
import { PULSE_PRESETS } from "./pulse-presets.js";
import { LENS_PRESETS } from "./lens-presets.js";
import { SIGNAL_PRESETS } from "./signal-presets.js";
import { LUMI_PRESETS } from "./lumi-presets.js";
import { CHANNEL_PRESETS } from "./channel-presets.js";
import { PROCEDURAL_PRESETS } from "./procedural-presets.js";
import { BLUR_PRESETS } from "./blur-presets.js";
import { SEQUENCE_PRESETS } from "./sequence-presets.js";
import { PLATE_PRESETS } from "./plate-presets.js";
import { ANIMATED_PRESETS, type PresetControls } from "./animated-presets.js";
import { MOTION_PRESETS } from "./motion-presets.js";

import type {
	JianyingEffectCategory,
	JianyingEffectDefinition,
} from "../jianying-effect/jianying-effect-contract.js";

export const VIGNETTE = {
	kind: "vignette",
	name: "暗角",
	effectId: "7399495012515433728",
	resourceId: "6723086142658318860",
	packageHash: "3babc458b93d295185fa01f972f8ec71",
	slider: "effects_adjust_texture",
	category: "7728",
} as const;
const builtins = [
	{
		kind: "mirror",
		name: "镜像",
		effectId: "7399493298437492002",
		resourceId: "6956148985400660517",
		packageHash: "38820e94f0348e59f96c4487370d12bb",
		slider: "",
		category: "7728",
	},
	{
		kind: "letterbox",
		name: "电影感画幅",
		effectId: "7399495734216641807",
		resourceId: "6746135410218373646",
		packageHash: "bf3670f2ed3f3063d7de3d85edbea770",
		slider: "effects_adjust_range",
		category: "39246",
	},
	{
		kind: "mosaic",
		name: "马赛克",
		effectId: "7399497824628477236",
		resourceId: "6770564289074827784",
		packageHash: "e1bf3968327df26d58755c43cfd88ce5",
		slider: "effects_adjust_blur",
		category: "7728",
	},
	{
		kind: "fade-in",
		name: "渐显开幕",
		effectId: "7399492718386269440",
		resourceId: "6722343568188379661",
		packageHash: "3e2a66e4f055168fc7502d7fb298ed41",
		slider: "effects_adjust_speed",
		category: "7728",
	},
	{
		kind: "fade-out",
		name: "渐隐闭幕",
		effectId: "7399492611670625551",
		resourceId: "6723050814006366734",
		packageHash: "d467f729c5d8a3bdc93bcf6f241a06b3",
		slider: "effects_adjust_speed",
		category: "7728",
	},
	{
		kind: "white-in",
		name: "白色渐显",
		effectId: "7399491533268962595",
		resourceId: "6723790385069429262",
		packageHash: "62293a85a91d68ba3161913b446425bb",
		slider: "effects_adjust_speed",
		category: "7728",
	},
	VIGNETTE,
] as const;

const profiles = [
	...builtins.map((item) => ({
		...item,
		family: "base" as const,
		defaultValue:
			item.kind === "vignette"
				? 1
				: item.slider === "effects_adjust_speed"
					? 0.33
					: 0.5,
	})),
	...ANIMATED_PRESETS,
	...MOTION_PRESETS,
	...PLATE_PRESETS,
	...BLUR_PRESETS,
	...PROCEDURAL_PRESETS,
	...SEQUENCE_PRESETS,
	...CHANNEL_PRESETS,
	...SIGNAL_PRESETS,
	...SWEEP_PRESETS,
	...MAGNIFIER_PRESETS,
	...SEEK_PRESETS,
	...TRAVEL_PRESETS,
	...PULSE_PRESETS,
	...LENS_PRESETS,
	...LUMI_PRESETS,
	...TEMPLATE_PROFILES,
	...FACE_PROP_PROFILES,
	...AVATAR_PROFILES,
	...FOLLOW_PROFILES,
	...LUMI_FACE_PROFILES,
	...PORTRAIT_PROFILES,
];

const profilesById = new Map<string, (typeof profiles)[number]>(
	profiles.map((profile) => [profile.effectId, profile])
);

export function effectControls({ profile }: { profile: PresetControls }) {
	const { slider, defaultValue, secondarySlider, secondaryDefault } = profile;
	if (!slider) return [];
	const parameters = [{ key: slider, defaultValue }];
	if (secondarySlider && secondaryDefault !== undefined)
		parameters.push({ key: secondarySlider, defaultValue: secondaryDefault });
	parameters.push(...(profile.extraControls ?? []));
	return parameters.map(({ key, defaultValue }) => {
		const [minimum, maximum] = profile.controlRanges?.[key] ?? [0, 1];
		return { key, defaultValue, minimum, maximum };
	});
}

export function independentEffectLibrary({
	vignetteInstalled = false,
	ramps = new Set<string>(),
	plates = new Set<string>(),
	templates = new Set<string>(),
	vision = new Set<string>(),
	lumi = new Set<string>(),
	sequences = new Set<string>(),
}: {
	vignetteInstalled?: boolean;
	ramps?: ReadonlySet<string>;
	plates?: ReadonlySet<string>;
	templates?: ReadonlySet<string>;
	vision?: ReadonlySet<string>;
	lumi?: ReadonlySet<string>;
	sequences?: ReadonlySet<string>;
} = {}): {
	effects: JianyingEffectDefinition[];
	categories: JianyingEffectCategory[];
} {
	const categories: JianyingEffectCategory[] = [
		{ id: "37381", name: "暗黑", panel: "effects2", categoryIds: ["37381"] },
		{
			id: "5913770",
			name: "投影",
			panel: "effects2",
			categoryIds: ["5913770"],
		},
		{ id: "39264", name: "DV", panel: "effects2", categoryIds: ["39264"] },
		{ id: "34203", name: "环绕", panel: "face-prop", categoryIds: ["34203"] },
		{ id: "38389", name: "热门", panel: "face-prop", categoryIds: ["38389"] },
		{ id: "34204", name: "装饰", panel: "face-prop", categoryIds: ["34204"] },
		{ id: "38501", name: "挡脸", panel: "face-prop", categoryIds: ["38501"] },
		{ id: "32026", name: "形象", panel: "face-prop", categoryIds: ["32026"] },
		{ id: "34205", name: "头饰", panel: "face-prop", categoryIds: ["34205"] },
		{ id: "31759", name: "情绪", panel: "face-prop", categoryIds: ["31759"] },
		{ id: "40521", name: "克隆", panel: "face-prop", categoryIds: ["40521"] },
		{ id: "34206", name: "手部", panel: "face-prop", categoryIds: ["34206"] },
		{ id: "34207", name: "身体", panel: "face-prop", categoryIds: ["34207"] },
		{ id: "40042", name: "暗黑", panel: "face-prop", categoryIds: ["40042"] },
		{ id: "39654", name: "热门", panel: "effects2", categoryIds: ["39654"] },
		{ id: "39539", name: "扭曲", panel: "effects2", categoryIds: ["39539"] },
		{ id: "7729", name: "氛围", panel: "effects2", categoryIds: ["7729"] },
		{ id: "7733", name: "分屏", panel: "effects2", categoryIds: ["7733"] },
		{ id: "7734", name: "自然", panel: "effects2", categoryIds: ["7734"] },
		{ id: "38510", name: "潮酷", panel: "effects2", categoryIds: ["38510"] },
		{ id: "39547", name: "光", panel: "effects2", categoryIds: ["39547"] },

		{ id: "7728", name: "基础", panel: "effects2", categoryIds: ["7728"] },
		{ id: "39246", name: "电影", panel: "effects2", categoryIds: ["39246"] },
		{ id: "7732", name: "漫画", panel: "effects2", categoryIds: ["7732"] },
		{ id: "7735", name: "边框", panel: "effects2", categoryIds: ["7735"] },
		{ id: "7730", name: "动感", panel: "effects2", categoryIds: ["7730"] },
		{ id: "27966", name: "综艺", panel: "effects2", categoryIds: ["27966"] },
		{
			id: "5913775",
			name: "纹理",
			panel: "effects2",
			categoryIds: ["5913775"],
		},
		{ id: "7731", name: "复古", panel: "effects2", categoryIds: ["7731"] },
		{ id: "15502", name: "Bling", panel: "effects2", categoryIds: ["15502"] },
		{ id: "21924", name: "爱心", panel: "effects2", categoryIds: ["21924"] },
		{ id: "39241", name: "金粉", panel: "effects2", categoryIds: ["39241"] },
		{
			id: "5913750",
			name: "其他",
			panel: "effects2",
			categoryIds: ["5913750"],
		},
		{ id: "40390", name: "其他", panel: "effects2", categoryIds: ["40390"] },
	];
	const effects = profiles.map((profile): JianyingEffectDefinition => {
		const { name, effectId, resourceId, packageHash, category, kind } = profile;
		const ready =
			profile.family === "face-prop" || profile.family === "portrait-effect"
				? vision.has(effectId)
				: profile.family === "template"
					? templates.has(effectId)
					: profile.family === "lumi" ||
							profile.family === "magnifier" ||
							profile.family === "seek"
						? lumi.has(effectId)
						: profile.family === "sequence"
							? sequences.has(kind)
							: profile.family === "plate"
								? plates.has(kind)
								: kind === "vignette"
									? vignetteInstalled
									: profile.family !== "color" ||
										kind === "chromatic-offset" ||
										ramps.has(kind);
		return {
			id: `jy-effect-${effectId}`,
			name,
			effectId,
			resourceId,
			packageHash,
			panel: categories.find(({ id }) => id === category)?.panel ?? "effects2",
			packagePath: "",
			categoryIds: [category],
			defaultDurationMs:
				profile.family === "base"
					? 3000
					: "defaultDurationMs" in profile
						? (profile.defaultDurationMs ?? 3000)
						: 3000,
			adjustParameters: effectControls({ profile }),
			access:
				profile.family === "plate" || ("vip" in profile && profile.vip)
					? "vip"
					: "free",
			supported: ready,
			...(ready
				? {}
				: {
						unsupportedReason:
							profile.family === "face-prop" ||
							profile.family === "portrait-effect"
								? "Requires the macOS GPU helper, matching effect material and local vision models in Model Manager."
								: profile.family === "template" ||
										profile.family === "lumi" ||
										profile.family === "magnifier" ||
										profile.family === "seek"
									? "Requires the QCut macOS GPU helper and matching local effect material."
									: profile.family === "sequence"
										? "Install the matching image sequence in the QCut effect cache."
										: profile.family === "plate"
											? "Install the matching video texture in the QCut effect cache."
											: kind === "vignette"
												? "Install the matching vignette mask in the QCut effect cache."
												: "Install the matching color ramp in the QCut effect cache.",
					}),
			requiresAlgorithm: false,
			installed: ready,
			downloadable: false,
		};
	});
	return { effects, categories };
}

export function independentEffectProfile({
	effectId,
	packageHash,
}: Pick<JianyingEffectDefinition, "effectId" | "packageHash">) {
	const profile = profilesById.get(effectId);
	if (!profile || profile.packageHash !== packageHash)
		throw new Error(`Unsupported independent effect version: ${effectId}`);
	return profile;
}
