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
const profiles = [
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

export function independentEffectLibrary({
	vignetteInstalled = false,
}: {
	vignetteInstalled?: boolean;
} = {}): {
	effects: JianyingEffectDefinition[];
	categories: JianyingEffectCategory[];
} {
	const categories: JianyingEffectCategory[] = [
		{ id: "7728", name: "基础", panel: "effects2", categoryIds: ["7728"] },
		{ id: "39246", name: "电影", panel: "effects2", categoryIds: ["39246"] },
	];
	const effects = profiles.map(
		({
			name,
			effectId,
			resourceId,
			packageHash,
			slider,
			category,
			kind,
		}): JianyingEffectDefinition => {
			const ready = kind !== "vignette" || vignetteInstalled;
			return {
				id: `jy-effect-${effectId}`,
				name,
				effectId,
				resourceId,
				packageHash,
				panel: "effects2",
				packagePath: "",
				categoryIds: [category],
				defaultDurationMs: 3000,
				adjustParameters: slider
					? [
							{
								key: slider,
								defaultValue:
									kind === "vignette"
										? 1
										: slider === "effects_adjust_speed"
											? 0.33
											: 0.5,
								minimum: 0,
								maximum: 1,
							},
						]
					: [],
				access: "free",
				supported: ready,
				...(ready
					? {}
					: {
							unsupportedReason:
								"Install the matching vignette mask in the QCut effect cache.",
						}),
				requiresAlgorithm: false,
				installed: ready,
				downloadable: false,
			};
		}
	);
	return { effects, categories };
}

export function independentEffectProfile({
	effectId,
	packageHash,
}: Pick<JianyingEffectDefinition, "effectId" | "packageHash">) {
	const profile = profiles.find(
		(candidate) =>
			candidate.effectId === effectId && candidate.packageHash === packageHash
	);
	if (!profile)
		throw new Error(`Unsupported independent effect version: ${effectId}`);
	return profile;
}
