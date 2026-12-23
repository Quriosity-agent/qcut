import { TIMED_SEQUENCES } from "./timed-sequences.js";
import { MATERIAL_SEQUENCES } from "./material-sequences.js";
import type { SequenceImage } from "./sequence-material.js";
import { SEEK_SEQUENCES } from "./seek-sequences.js";
import { MULTI_ASPECT_SEQUENCES } from "./multi-aspect-sequences.js";
import { ATLAS_SEQUENCES } from "./atlas-presets.js";
import { OVERLAY_SEQUENCES } from "./overlay-sequences.js";
import type { PresetControls } from "./animated-presets.js";
interface SequenceTexture {
	startIndex?: number;
	directory: string;
	prefix: string;
	textureWidth: number;
	textureHeight: number;
	size: number;
	sha256: string;
}
interface Sequence extends SequenceTexture {
	overlay?: SequenceTexture & {
		blend?: "normal" | "overlay";
		fps?: number;
		frames?: number;
		keyframes?: Sequence["keyframes"];
	};
	ripple?: boolean;
	poses?: readonly (readonly [
		aspect: number,
		scale: number,
		offsetY: number,
	])[];
	vip?: boolean;
	lut?: SequenceImage;
	underlay?: SequenceImage;
	inputScale?: number;
	variants?: readonly (SequenceTexture & { minimumAspect: number })[];
	screenLayer?: SequenceTexture & {
		frames: number;
		digits: number;
		fps: number;
	};
	shake?: boolean;
	advanceByDelta?: boolean;
	keyframes?: { period: number; duration: number; offset?: number };
	portrait?: SequenceTexture & { aspect: number };
	landscape?: { aspect: number; offsetY: number };
	kind: string;
	name: string;
	effectId: string;
	resourceId: string;
	packageHash: string;
	category: string;
	frames: number;
	fps: number;
	layoutWidth?: number;
	layoutHeight?: number;
	flipY?: boolean;
	rotate?: "portrait" | "landscape";
	counterClockwise?: boolean;
	stretchTexture?: boolean;
	alphaFirst?: boolean;
	anchor?: "landscapeTop" | "bottom" | "topLeft";
	opacitySquared?: boolean;

	blend: "normal" | "screen" | "add" | "lighten" | "multiply" | "overlay";
	initialSpeed?: number;
	integerFps?: boolean;
	digits?: number;
	hold?: boolean;
	stretch?: boolean;
	repeatAt?: number;
	defaultDurationMs?: number;
}
export interface SequencePreset extends Sequence, PresetControls {
	family: "sequence";
}
const sequences: readonly Sequence[] = [
	{
		"kind": "snow-shimmer",
		"name": "雪花细闪",
		"effectId": "7399491918981303552",
		"resourceId": "6770604155561054734",
		"packageHash": "8fbb3b073f2782c635d577fa46818fc2",
		"category": "7729",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 79,
		"fps": 25,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "normal",
		"size": 3100540,
		"sha256":
			"b3e7c69985e0fb6ad96e0c59c2fb6d661607de9dc134bb006be58850abec5075",
	},
	{
		"kind": "tiny-stars",
		"name": "繁星点点",
		"effectId": "7399491269627563279",
		"resourceId": "6839577027939406344",
		"packageHash": "4d7835cc91c2e6269ac7647db483be01",
		"category": "7729",
		"directory": "AmazingFeature/image",
		"prefix": "0a",
		"frames": 49,
		"fps": 16,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "add",
		"size": 1882054,
		"sha256":
			"f4605ca1568c8a7b6bedbdeeb89f52b35073ba1cfbab3b0cef54706ade7d039b",
	},
	{
		"kind": "rainbow-rays",
		"name": "彩虹射线",
		"effectId": "7399495142337449231",
		"resourceId": "6808837459728667144",
		"packageHash": "0255589925d9634cd4627a22b51aa451",
		"category": "7729",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 60,
		"fps": 15,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "screen",
		"size": 761766,
		"sha256":
			"6c33102f063a566047d014c0f881bb95376e4bc027335874f26cdb34a58788cb",
	},
	{
		"kind": "spark-burst",
		"name": "星火炸开",
		"effectId": "7399492319059119400",
		"resourceId": "6808838081420988942",
		"packageHash": "3e91874cbb34aa57014b9efb15774b10",
		"category": "7729",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 63,
		"fps": 18,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "add",
		"size": 1688358,
		"sha256":
			"a2700e0de8cfb884ff9e3b027bbedde5260c0856ba5fbbe34f0c6e8fa831f406",
	},
	{
		"kind": "falling-bokeh",
		"name": "光斑飘落",
		"effectId": "7399492531039309056",
		"resourceId": "6899747276718084622",
		"packageHash": "47b6c3af1d63fdf0143cad77adce2e28",
		"category": "7729",
		"directory": "AmazingFeature/seq/y",
		"prefix": "y",
		"frames": 64,
		"fps": 16,
		"textureWidth": 360,
		"textureHeight": 360,
		"blend": "add",
		"size": 4447310,
		"sha256":
			"edf6492102c5fb2aaf6c5dda433a2b71d83f15b69bb621275014379648e2ca9a",
	},
	{
		"kind": "blooming-stars",
		"name": "星光绽放",
		"effectId": "7399497183059283234",
		"resourceId": "6760243564598268420",
		"packageHash": "af1fc6a5b22f4357b4f86ad314510851",
		"category": "7729",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 46,
		"fps": 25,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "screen",
		"size": 1367635,
		"sha256":
			"90e70da560e675fa5cb43a0d5a13d7aab0a120a0003bca554a85a371dede19e3",
		"defaultDurationMs": 1800,
	},
	{
		"kind": "fluttering-fluorescence",
		"name": "萤光飞舞",
		"effectId": "7399496896391269647",
		"resourceId": "6877098783209951751",
		"packageHash": "8d2a26008b9026c5fe060cfafe07bdf2",
		"category": "7729",
		"directory": "AmazingFeature/image",
		"prefix": "a",
		"frames": 60,
		"fps": 16,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "add",
		"size": 1389762,
		"sha256":
			"5712146941150af023e8f0e3b59b80ccc195d7cf4756879da3f392129705041a",
	},
	{
		"kind": "romance-ii",
		"name": "浪漫氛围 II",
		"effectId": "7399494224116206882",
		"resourceId": "6814667933684339207",
		"packageHash": "29922109183bfdcbaf8ba2d073c355da",
		"category": "7729",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 60,
		"fps": 18,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "screen",
		"size": 4647992,
		"sha256":
			"66e0034b50ffebdddea537ec318e6940730f9d9a6f1eee6f222b80b74844a870",
	},
	{
		"kind": "snowfall",
		"name": "大雪",
		"effectId": "7399492162762689827",
		"resourceId": "6767148963503018503",
		"packageHash": "575545f55c6b2bbe39efa277ce16de86",
		"category": "7734",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 75,
		"fps": 25,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "screen",
		"size": 2592822,
		"sha256":
			"1c9a1a7c0b65bb847906c9da27a1e299756407b4d56ec21e83865db7b541bfce",
	},
	{
		"kind": "stars",
		"name": "星辰",
		"effectId": "7399492388223274240",
		"resourceId": "6761722814157296141",
		"packageHash": "53e94bf576b68b8015feb8126c99e9c8",
		"category": "15502",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 76,
		"fps": 25,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "screen",
		"size": 1605268,
		"sha256":
			"01c82ed58791ca31ef206ca6fb3d0cb6c58c6c6832abfd3c588d285bec09b035",
		"initialSpeed": 0.995,
		"repeatAt": 65,
	},
	{
		"kind": "heart-bubbles",
		"name": "爱心泡泡",
		"effectId": "7395458156052090112",
		"resourceId": "6886709503136371207",
		"packageHash": "4046d03585c176775657afdd03be9266",
		"category": "21924",
		"directory": "AmazingFeature/image",
		"prefix": "c",
		"frames": 78,
		"fps": 16,
		"textureWidth": 360,
		"textureHeight": 640,
		"blend": "normal",
		"size": 4448770,
		"sha256":
			"4c36b5b660ff17b8357f83df455907985d2c47586fbf5a954ada9fa727f8995a",
		"layoutWidth": 500.0,
		"layoutHeight": 889.0,
		"initialSpeed": 0.995,
	},
	{
		"kind": "ink-spread",
		"name": "水墨晕染",
		"effectId": "7399492826318261544",
		"resourceId": "6746486938137530884",
		"packageHash": "561b55373df7ee5e9e6f10d5cb235190",
		"category": "7734",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 95,
		"fps": 25,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "normal",
		"size": 12121209,
		"sha256":
			"41eb16216dc65914097cd06df0338252dfbebbdac4b1cc5e67cd6082d13e98e1",
	},
	{
		"kind": "gold-dust-ii",
		"name": "金粉 II",
		"effectId": "7395457633198542132",
		"resourceId": "6774672940651778573",
		"packageHash": "94647ac900c6236eff76c2b42263b10f",
		"category": "39241",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 78,
		"fps": 16,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "add",
		"size": 2319538,
		"sha256":
			"ca671c7e866f37adb557654d8c5a8a6c3a19197f02bffa6adb266611faf29db3",
	},
	{
		"kind": "leaves",
		"name": "落叶",
		"effectId": "7399497406615719168",
		"resourceId": "6740863535674298888",
		"packageHash": "5e8db93a52a15e7254dc7e1c115c145c",
		"category": "7734",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 80,
		"fps": 20,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "normal",
		"size": 584319,
		"sha256":
			"13dde8fc0fad3914f9cebac4099e2c56ba56b447b88ad3efc5b193cb9c7f4f66",
		"repeatAt": 65,
	},
	{
		"kind": "falling-stars",
		"name": "星星坠落",
		"effectId": "7399492805728537908",
		"resourceId": "6783598688624185867",
		"packageHash": "248c6e4a852f3bc160f28fc7c27b3bde",
		"category": "15502",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 80,
		"fps": 16,
		"textureWidth": 720,
		"textureHeight": 720,
		"blend": "screen",
		"size": 3654917,
		"sha256":
			"2595304b88ed8cfbce0a0d6cea8f11c3929b181c1a18ad159212e7c66fbb5d6f",
		"initialSpeed": 0.995,
	},
	{
		"kind": "blizzard",
		"name": "大雪纷飞",
		"effectId": "7399492917020134671",
		"resourceId": "6894517304487318024",
		"packageHash": "b897ac1e5f522ac52eeb533872e6d32c",
		"category": "7734",
		"directory": "AmazingFeature/image",
		"prefix": "b",
		"frames": 80,
		"fps": 22,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "normal",
		"size": 1793136,
		"sha256":
			"3446a28a4d1c4a83162c57c482b995bb8fdf1d8df4554b5a16868caacdd00f1f",
	},
	{
		"kind": "lanterns",
		"name": "孔明灯",
		"effectId": "7399494554891717928",
		"resourceId": "6734215575196668428",
		"packageHash": "093900dc26fa39165568342ea1b6de15",
		"category": "7734",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 60,
		"fps": 25,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "screen",
		"size": 2363952,
		"sha256":
			"8316a264952ff988bb11952a0fbd838b3cae9e6e89807e9c0481c3f38f45bf46",
	},
	{
		"kind": "rain",
		"name": "下雨",
		"effectId": "7399494409965817103",
		"resourceId": "6734619419890160131",
		"packageHash": "c65ab89001b74b34ed8afd0a331aede4",
		"category": "7734",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 60,
		"fps": 10,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "screen",
		"size": 1794290,
		"sha256":
			"dbfaf1c08e3fb5dca9abdde0717800a094010a55aaa5a6c5c00ad3db69699373",
		"initialSpeed": 0.33,
	},
	{
		"kind": "explosion",
		"name": "爆炸",
		"effectId": "7399493113321934114",
		"resourceId": "6740540228194275844",
		"packageHash": "574580abe8b7a0a9f5497b2a9bdc2a16",
		"category": "7734",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 72,
		"fps": 24,
		"textureWidth": 350,
		"textureHeight": 350,
		"blend": "normal",
		"size": 4886297,
		"sha256":
			"ca7c100e7f972d152c00e26876b74cca264c663a50a62e9af24604d71067a212",
		"repeatAt": 65,
	},
	{
		"kind": "bubbles",
		"name": "泡泡",
		"effectId": "7399493181051669775",
		"resourceId": "6806254230614053383",
		"packageHash": "21ee9e5f5589382a95cbf1b39702c79e",
		"category": "7729",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 79,
		"fps": 18,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "screen",
		"size": 1507086,
		"sha256":
			"e02ae8ec3b01cf25ccb624f0ef1868f958f17eeec2f3043d2acbf69c89aaf4a4",
	},
	{
		"kind": "party-ribbons",
		"name": "节日彩带",
		"effectId": "7399496318026108160",
		"resourceId": "6907438556793278983",
		"packageHash": "f5009850c53da808aca6c40fb38e9311",
		"category": "7729",
		"directory": "AmazingFeature/seq/a",
		"prefix": "a",
		"frames": 80,
		"fps": 16,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "normal",
		"size": 2398149,
		"sha256":
			"c8cc6857aefe3140a38878f3ba81433eedfb4d864b3f701552b74a79ab596dbd",
		"layoutWidth": 1280.0,
		"layoutHeight": 1280.0,
	},
	{
		"kind": "star-field",
		"name": "星空",
		"effectId": "7399492889983667496",
		"resourceId": "6734587005872640519",
		"packageHash": "0d43ec4e3a4236c103b367a8483f064f",
		"category": "7734",
		"directory": "amazingfeature/image",
		"prefix": "a",
		"frames": 20,
		"fps": 14,
		"textureWidth": 500,
		"textureHeight": 500,
		"blend": "lighten",
		"size": 2333382,
		"sha256":
			"e887fa4545d01a183a6a003ad0d8881dc0b4084ad1f16afa0a8ffbee64518159",
	},
];
const animatedSequences: readonly SequencePreset[] = sequences.map((item) => ({
	...item,
	family: "sequence",
	slider: "effects_adjust_speed",
	defaultValue: 0.33,
	secondarySlider: "effects_adjust_background_animation",
	secondaryDefault: 1,
}));
export const SEQUENCE_PRESETS: readonly SequencePreset[] = [
	...animatedSequences,
	...OVERLAY_SEQUENCES,
	...ATLAS_SEQUENCES,
	...MULTI_ASPECT_SEQUENCES,
	...SEEK_SEQUENCES,
	...MATERIAL_SEQUENCES,
	...TIMED_SEQUENCES,
];
