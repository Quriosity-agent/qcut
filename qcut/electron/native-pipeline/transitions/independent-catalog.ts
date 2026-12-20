import { MEDIA_VERSIONS } from "./ae-media-catalog.js";
import { JIANYING_TRANSITIONS } from "../../jianying-transition/jianying-transition-catalog.js";

// Only enable the independent renderer for a tested version of each recipe.
// The label and default duration still belong to the editor catalog.
const versions = [
	[
		"star-zoom",
		"jianying-local-7452559875839627786",
		"7eeeca7c07e67b54519995ebdf71d6fc",
	],
	[
		"glow-zoom",
		"jianying-local-7402999668767986191",
		"c4b852f5360cb6c6f416e675f6ea9122",
	],
	[
		"square-blur-ii",
		"jianying-local-7384005295770440201",
		"3778debf2bfdfbd1fcc7adbdbb99c794",
	],
	[
		"vertical-stretch",
		"jianying-local-7384005384349946418",
		"19434ed10418a31223b02099f9c4aae9",
	],
	[
		"book-unfold",
		"jianying-local-7545797328058338586",
		"37c2536e273cbee31d3ae5c232201278",
	],
	[
		"card-push",
		"jianying-local-7600696473860263210",
		"273f17e8808ebd165289a09641a3d88e",
	],
	[
		"square-tumble",
		"jianying-local-7577335517218344218",
		"ef8c44d754984246355e2aced57a9164",
	],
	[
		"box-open",
		"jianying-local-7589597618422959401",
		"cffe1c9f6e5808300e862daa1894a655",
	],
	[
		"thriller-flash",
		"jianying-local-7425528298395931187",
		"849080a883cca57368a536958cc04b0a",
	],
	[
		"horizontal-blur",
		"jianying-local-7450031573958660645",
		"38f584c24f4383e9d10037ad4ce6fa00",
	],
	[
		"band-slide",
		"jianying-local-7433711910727455242",
		"a457b8b49b301708be9a263bfe6852ef",
	],
	[
		"circle-split",
		"jianying-local-7317206886053319194",
		"81b6b0e95e0f86fabf06e786302789ff",
	],
	["smoke", "jianying-local-smoke", "67dc647cf7b1c45ada91d32bebc2bde7"],
	["overlay", "jianying-local-overlay", "e663d3eadda5e233b48be9e128d1738a"],
	[
		"dissolve",
		"jianying-local-6724845717472416269",
		"33d3a1ad16e89a4e2c9b6d45e3ec7aa1",
	],
	[
		"luma-wipe",
		"jianying-local-6919369138800431629",
		"f908803f3a9e5ff8e745b71076bdfa89",
	],
	[
		"color-dissolve",
		"jianying-local-6724846004274729480",
		"becf45fadb9beec3c72e995cd2e5642b",
	],
	[
		"color-morph",
		"jianying-local-6724866927933526542",
		"fd6886e70b58917cb45dea7c920a7f11",
	],
	[
		"color-displace",
		"jianying-local-6724867032312975875",
		"5aecc5179026619d6e2cb43670672d4e",
	],
	[
		"tile-split",
		"jianying-local-7127901205820346917",
		"5db6d01a9d3b43bf88491a8f1d2bf7a0",
	],
	[
		"glitch",
		"jianying-local-6725771847444468236",
		"7db47d922e6f0ba603978ae6484d8ee7",
	],
	[
		"horizontal-lines",
		"jianying-local-6724845810892149251",
		"fa05d5db67148c6f33a5142b62e539cb",
	],
	[
		"strobe",
		"jianying-local-7083767957662208549",
		"21f5504fbae31708663d939769c9daec",
	],
	[
		"vertical-lines",
		"jianying-local-6724846536041173511",
		"5145fd371e3d7d71fb691741850dccee",
	],
	[
		"bloom",
		"jianying-local-6914112263645303303",
		"0e989947965e7ab984a36dd9d009536d",
	],
	[
		"mosaic",
		"jianying-local-6724866519022440967",
		"eed93b26d9cd6296b10d2f5065ee396e",
	],
	[
		"blur",
		"jianying-local-6911569618171597320",
		"71e1c09c0746659ba25526535ccf602e",
	],
	[
		"square-blur",
		"jianying-local-7122721406210544164",
		"afde05a32ba814d6ea9788e8846d7c65",
	],
	[
		"highlight-blur",
		"jianying-local-7123135366504124936",
		"8201fabdd755f236590816e8871084ae",
	],
	[
		"bar-blur",
		"jianying-local-7122387202725646862",
		"2ff590a0a984932393363ed34f69dd6b",
	],
	[
		"spin-focus",
		"jianying-local-7215424325036282428",
		"a9ef4949e5b67ddc7589e5e1fbc22bd5",
	],
	[
		"swirl",
		"jianying-local-6851810799510360583",
		"76cde1cc07f6044fb1b496a992046460",
	],
	[
		"memory-wave",
		"jianying-local-6748220149284737550",
		"6dbf8b5b5231990390037bda59eb1404",
	],
	["heart-mask", "jianying-local-heart", "dc112fea855be02c22c4e7f542fd8985"],
	[
		"window-pane",
		"jianying-local-window-grid",
		"4c9bedfe2f757bac18893935806c4d0e",
	],
	["bounce-drop", "jianying-local-bounce", "cc56bf3edc364c10f78b89ea0a45ce3f"],
	[
		"reflection-swap",
		"jianying-local-reflection",
		"117d1db8f04a9e0e5fc3cc78c7dbd729",
	],
	["card-flip", "jianying-local-page-turn", "e0a1857d0e3757209caa3a75141df8d2"],
	["pinwheel", "jianying-local-pinwheel", "f17a5fe38057e4238deac4c59e91f109"],
	[
		"horizontal-curtain",
		"jianying-local-6724492948144132621",
		"2ee3d832fc6a359ffc2cb423c7b9bc79",
	],
	[
		"album-slide",
		"jianying-local-6757982416649851399",
		"a34f0a60ae519076c7b7f5b9de319e53",
	],
	[
		"mirror-flip",
		"jianying-local-6848792278710882824",
		"73f2aa65085e368a800c61f60f60d693",
	],
	[
		"stage-open",
		"jianying-local-6750893890712113677",
		"3834de130d4bf8d317fd8fc3dc59dc5f",
	],
	[
		"cube-swap",
		"jianying-local-7426974716004519183",
		"8990e34ad1f593076037b38ba20f58d1",
	],
	[
		"move-up",
		"jianying-local-6724846395116753416",
		"6905b6cf21c67fcf9cee6880d222b49e",
	],
	[
		"vertical-curtain",
		"jianying-local-6726711903684399619",
		"bd1a6304f4fd679d941dc7e836682981",
	],
	[
		"kaleidoscope",
		"jianying-local-6748220601061609996",
		"2a2062911d068e383941523c933dfffb",
	],
	[
		"move-down",
		"jianying-local-6724849276100284942",
		"2f1ca1b1e224bcb5abbffe837ad64845",
	],
	[
		"wipe-up",
		"jianying-local-6724849456891564557",
		"0e59dba337f50d2166251cf0e9747add",
	],
	[
		"wipe-down",
		"jianying-local-6724849752921346573",
		"e9ca8580d0ca9c32f258e3414f73722e",
	],
	[
		"wipe-right",
		"jianying-local-6724849898857959950",
		"1a82500ac3215a87d25845748d2f160c",
	],
	[
		"wipe-left",
		"jianying-local-6724849999336706573",
		"e57a1073d4430dafa1ee56e300d1131f",
	],
	[
		"star-mask",
		"jianying-local-6751564373317128708",
		"e4040e410acdbd1147932a56a0ef1796",
	],
	[
		"move-right",
		"jianying-local-6726711296063967748",
		"2e46c4b5b3e23b5e1ea5561646a08f31",
	],
	[
		"radial-scan",
		"jianying-local-6851775006418932238",
		"929e405292041f552180d47147e03ff7",
	],
	[
		"circle-mask",
		"jianying-local-6725767129519362573",
		"a7eb1d47f97049b17f49669622d07f3d",
	],
	[
		"circle-mask-in",
		"jianying-local-6724850215364334083",
		"6e20b15ffab8612a316a844a4cbe216a",
	],
	["ring-space", "jianying-local-3d-space", "aaecc038f6543411f601608fc5539f0b"],
	["radial-zoom", "jianying-local-radial", "06cc8d49c558d57e21207f68a6a7dbc0"],
	[
		"spin-ccw",
		"jianying-local-6724226603372515853",
		"b50a075faf1bd684d97c1591a62c1d91",
	],
	[
		"spin-cw",
		"jianying-local-6724226684721041932",
		"7f8f7b361356188923ce20545e2856ae",
	],
	[
		"zoom-forward",
		"jianying-local-6724226861666144779",
		"0d5c6e143e5d5bdce8b4728511dd81ed",
	],
	[
		"sweep-up",
		"jianying-local-6724227090872275463",
		"f941809bfd23e7c058db37ae8596408a",
	],
	[
		"sweep-down",
		"jianying-local-6724227330190873100",
		"e97c825f858a19d46365f0baa6a1a617",
	],
	[
		"sweep-right",
		"jianying-local-6724227599616184836",
		"3b51cd7d0fd2f5e6938bec0f0a77c4ef",
	],
	[
		"sweep-up-right",
		"jianying-local-6724227870559834635",
		"21b08aee325a9f9eac95f2adba50ed35",
	],
	[
		"sweep-down-right",
		"jianying-local-6724228621742903815",
		"6eb50d77fd573a8b99674d1cd0477569",
	],
	[
		"sweep-left",
		"jianying-local-6724227717195108867",
		"6a42e759eaf373242b4a28421b3c0f54",
	],
	[
		"sweep-up-left",
		"jianying-local-6724230442679013902",
		"611aaba8ff4ee3b26d61cbaeadb4011f",
	],
	[
		"sweep-down-left",
		"jianying-local-6724230577211314695",
		"fdf95a6935ba4eb43e226bce70720923",
	],
	[
		"shake",
		"jianying-local-7198100561235808825",
		"a64a0a29373a550f1a85b5d9ca6cf78a",
	],
] as const;

const catalog = new Map(JIANYING_TRANSITIONS.map((entry) => [entry.id, entry]));

function matchVersions({
	entries,
}: {
	entries: readonly (readonly [string, string, string])[];
}) {
	return entries.flatMap(([id, nativeId, packageHash]) => {
		const entry = catalog.get(nativeId);
		if (
			!entry ||
			entry.metadataMd5 !== packageHash ||
			entry.runtimeKind !== "transition-segment"
		)
			return [];
		const { localizedName, defaultDuration } = entry;
		const name = id
			.split("-")
			.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
			.join(" ");
		return [
			{ id, name, localizedName, defaultDuration, nativeId, packageHash },
		];
	});
}
export const INDEPENDENT_CATALOG = matchVersions({ entries: versions });
export const METAL_CATALOG = matchVersions({
	entries: [
		[
			"particle-field",
			"jianying-local-6855565313715474952",
			"a80681afcefe271a2147a54b13175fa7",
		],
	],
});
export const MEDIA_CATALOG = matchVersions({ entries: MEDIA_VERSIONS });
