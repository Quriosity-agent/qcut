import type { IndependentGraphProfile } from "./graph-profiles.js";

// These packages either sample just the skin cube or cancel the mask with equal LUTs and weights.
export const INDEPENDENT_INVARIANT_PROFILES: readonly IndependentGraphProfile[] =
	[
		{
			"resourceId": "7213576268346838333",
			"version": "ed6cbf1b6f8552d89850b4c4b5c1f1ca",
			"title": "月辉",
			"controlHash":
				"4e4782989b0ace07f75f5d9089515741829ed8dd5b55d38932de4a4105f69471",
			"assetHash":
				"9de92afb66dd22ed05513951d813884a5cc7917b5d84533bb91f620551256736",
			"kind": "direct",
			"alphaWeighted": false,
			"maskInvariant": "skin-only-vf",
			"corner": 0.5,
		},
		{
			resourceId: "7127609569416711455",
			version: "f13edb0a953cb79f0fac124fdbfaf536",
			title: "侘寂灰",
			kind: "direct",
			alphaWeighted: true,
			maskInvariant: "vf",
			corner: 0.5,
			controlHash:
				"5c0bbff9375ec53061684cab6d79bf0804c8182f592c7ce180b1b003f050ac7e",
			assetHash:
				"f461a6f7b8c918e2688431b3bf05d124fcdb922c942c1b6056d16bcbf05a1a2b",
		},
		{
			resourceId: "7617811957558611206",
			version: "58507e2aa60fda125bb7c2ccaa50639e",
			title: "小麦肌",
			kind: "mask-invariant",
			alphaWeighted: false,
			maskInvariant: "tiled",
			corner: 0.5,
			controlHash:
				"54547b8c7885f38cb56e4274447ddead8d6208771355ae9b749abae3b1acd3cd",
			assetHash:
				"51a0a459b5ed8dfcb092cc7f0eccbfef9ae08216c5fd5da26f606249f4b593c8",
		},
		{
			resourceId: "7617811803829046591",
			version: "79e29affbb62231957a139cb648aa553",
			title: "蜜桃肌",
			kind: "mask-invariant",
			alphaWeighted: false,
			maskInvariant: "tiled",
			corner: 0.5,
			controlHash:
				"54547b8c7885f38cb56e4274447ddead8d6208771355ae9b749abae3b1acd3cd",
			assetHash:
				"779705edf34ade865b513b72f8c4ebc179eb609b789dedf385922e9b0110aedf",
		},
		{
			resourceId: "7356885346841349410",
			version: "dda45c5c737465fb7e29ae1a150170a8",
			title: "风铃II",
			kind: "mask-invariant-sharpen",
			alphaWeighted: false,
			maskInvariant: "tiled",
			corner: 0.5,
			controlHash:
				"afa9ec9a793bea61c560cb441623d18db227e3a23c0ccec80ea2d37af99c8596",
			assetHash:
				"7d566ad44e4cf95123f1a9acc723dd00f517fd12b29f4d61425eae0c5bdb9855",
		},
		{
			resourceId: "7239235794744003851",
			version: "00287143258a0513b431070bd20ac371",
			title: "俱乐部",
			kind: "paper-soft-light",
			alphaWeighted: false,
			maskInvariant: "tiled",
			corner: 0.5,
			controlHash:
				"bd1e3f231843b077ed54308073a9c462a54c9394e5c686aad6d53322c8ec4005",
			assetHash:
				"b3f8c6af84e4fb6d1a0b7bc7b9e2f5c693e81d886c9223caad51ad92ba26c03e",
		},
		{
			"title": "模糊氛围",
			"resourceId": "7398486193924623628",
			"version": "df065e58542151ae915f2276b51b1dd0",
			"assetHash":
				"bf924d7d5dbb6da69064f159782c36cda9da75f352383bfd80b540c3521c10b4",
			"controlHash":
				"521becd5a85856f0cc759bfc5ab09f0933d62cb53426571102b7b46856d952a2",
			"kind": "atmospheric-blur",
			"alphaWeighted": false,
			"corner": 0.5,
			"maskInvariant": "tiled",
		},
		{
			"title": "旧时代I",
			"resourceId": "7232218563270954300",
			"version": "cb23e56e1581ee5fcdbe170e849493a1",
			"assetHash":
				"b608c7a0695b07002e3ec7927fe5d65245b98c3c858a781076545424b496b0eb",
			"controlHash":
				"bf557f7a5a31f63aee88cb6aee1c2bb85c4fa139ab5f2c2a6d4d9e69c95ac75a",
			"kind": "vintage-detail",
			"maskInvariant": "tiled",
			"featureDirectory": "SkinFilter",
			"alphaWeighted": false,
			"corner": 0.5,
		},
	];
