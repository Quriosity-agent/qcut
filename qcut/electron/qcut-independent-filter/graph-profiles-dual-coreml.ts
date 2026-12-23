import type { IndependentGraphProfile } from "./graph-profiles.js";

const entries = [
	{
		"resourceId": "7242215081663008056",
		"version": "ce111150bd6019fa3023e15cf3feed06",
		"title": "森山",
		"controlHash":
			"686c611b64ca6c91fba561b809b29e27a78dc6f95c78ad3053a5650df4f7ab81",
		"assetHash":
			"192a881ce370b78045d87a96f798b6cadf9c9f5af67886a939bf3273a869194f",
		"grain": true,
	},
	{
		"resourceId": "7127655008715230495",
		"version": "c564f1a4b48819aa9eeca3f1c9449d61",
		"title": "亮肤",
		"controlHash":
			"13d9e846d7cf27d98b2a733f1e8ac08d0cfcef965d84e7dee57e136be3ac5723",
		"assetHash":
			"88235c2bc5a59b60baae40d6f6aeee66bb7a92fdde08e88995680760020767b6",
	},
	{
		"resourceId": "7127675183246200072",
		"version": "d800448cebe914cb75b457051c63e779",
		"title": "烘培",
		"controlHash":
			"b4e6836ff3ca3ac52d5af372b9e15e5dd70212086bb767c6ad4e8e57037df7da",
		"assetHash":
			"4139fd16d61cf7d981d1edcfb3d6591e21c1d48ca8c38068d6ab414c80695873",
	},
	{
		"resourceId": "7226991425160858937",
		"version": "e58c1b8d3539cb1e89c37dc56b934369",
		"title": "去灰II",
		"controlHash":
			"a3650b6f88f99e40c39d8ffd95587e92cf8663150c7fcd79a4565fc6f0efa383",
		"assetHash":
			"a4184788e5a7bc48085b091d2fdfc571fd1a250929c30f1422d3fd7a1f44b428",
	},
	{
		"resourceId": "7195889899738909990",
		"version": "a7aa574f9ed4b2cb473bf3516e2d339e",
		"title": "怦然心动",
		"controlHash":
			"ecc1f35ed2316114599b76c2b60b41cc0bff583faaa40e216f97060eddf62bad",
		"assetHash":
			"8212fe2a8270b4092dd1450f4f9162d629f35acb5e32e8c3e054823465a3bc1b",
		"softLight": "half",
	},
	{
		"resourceId": "7322665314980859177",
		"version": "3a26773d1b217e2b55880b6908b686de",
		"title": "繁花如梦",
		"controlHash":
			"18d76eaa96c04bb9a4a21737b8bcbdea1884abffce3ef8789d2e37051cc437bf",
		"assetHash":
			"6f342664688f06fa9fb4234ad4b371ee207172fc8bd204aecedea25b1ec20425",
		"softLight": "half",
	},
	{
		"resourceId": "7242208887883992381",
		"version": "06c18270da49f9a7148205c01ca169d7",
		"title": "布兰卡",
		"controlHash":
			"0f47fce62ec30abc429c4500d8273583bb257249d455ba7ed4d2bfe824236fca",
		"assetHash":
			"fc93cb08d4acf92605577636cc2355bf4232c119855ff7ea0bc3c289da53b2a4",
		"softLight": "half",
	},
	{
		"resourceId": "7213573482850880827",
		"version": "6f371ec046c6b046a3b86a0731343ccf",
		"title": "羽梦",
		"controlHash":
			"f1d2e31fc8b819b4f25f25636466f1df62af67be6979e731110b44157001f16b",
		"assetHash":
			"1c21cc0dd9623a52c9b9987c6f887c37941a35833e1ec91992e7a345aa9e3089",
		"softLight": "short-720",
	},
	{
		"resourceId": "7377370067798985993",
		"version": "5d5586a5a2b498c9e1257f9f04fd41b3",
		"title": "梦幻夏",
		"controlHash":
			"73d8a3d82149ccfb1761c29a8066a3dee5a026a6d05f7a45f106579624787be8",
		"assetHash":
			"7e47abd58db6e1c7f9da38010480cc5c8872985c423a41d7392b26ed2c4f724f",
		"softLight": "short-720",
	},
] as const;

export const COREML_DUAL_PROFILES: readonly IndependentGraphProfile[] =
	entries.map((entry) => {
		const softLight = "softLight" in entry ? entry.softLight : undefined;
		const { resourceId, version, title, assetHash, controlHash } = entry;
		return {
			resourceId,
			version,
			title,
			assetHash,
			controlHash,
			kind: "skin-dual-lut",
			alphaWeighted: true,
			corner: 0.5,
			featureDirectory: softLight ? "AmazingFeature_filter" : "AmazingFeature",
			dualLut: {
				format: softLight ? "tiled-floor" : "vf",
				backgroundPath: softLight
					? "image/filter_bg.png"
					: "texture/filter_bg.3dl.vf",
				skinPath: softLight
					? "image/filter_skin.png"
					: "texture/filter_skin.3dl.vf",
				backgroundStrength: 1,
				skinStrength: 1,
				clampAlpha: false,
				...("grain" in entry ? { grain: entry.grain } : {}),
				softLight,
			},
		};
	});
