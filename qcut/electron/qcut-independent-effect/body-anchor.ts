import type { BodyAnchor } from "./body-anchor-presets.js";
import { createBodyMotion } from "./body-anchor-motion.js";
import { addStars } from "./body-stars.js";
import type { BodyPose } from "./effect-pose.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

interface Options {
	profile: BodyAnchor;
	width: number;
	height: number;
	frameRate: number;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	readPose?: () => BodyPose | null;
	readFace?: () => FacePropSample | null;
}

const screen =
	"pixel=1.-(1.-base)*(1.-roundEven(255.*clamp(pixel,0.,1.))/255.);";
function sprite({
	bytes,
	over,
	isolated,
}: {
	bytes: Buffer;
	over: boolean;
	isolated: boolean;
}) {
	const gl = fragment({
		bytes,
		replace: {
			mattingValue: "qExtra.x",
			_h: "qExtra.y",
			_col: "qExtra.y",
			hue: "qExtra.y",
		},
	})
		.replace("#define uv0 vUv", "vec2 uv0;")
		.replace("void main", "void shade");
	const base = isolated
		? "vec4(0.)"
		: over
			? "texture(oriTex,vUv)"
			: "texture(video,vUv)";
	const blend = isolated
		? ""
		: over
			? "pixel=pixel+base*(1.-pixel.a);"
			: screen;
	return (
		gl +
		`
 ${over || isolated ? "" : "uniform sampler2D video;"}
 void main() {
  vec4 base=${base};
  if(qClock.z<=0.){pixel=base;return;}
  uv0=(vUv-qClock.xy)/qClock.zw+.5;
  uv0.y=1.-uv0.y;
  if(any(lessThan(uv0,vec2(0.)))||any(greaterThan(uv0,vec2(1.)))){pixel=base;return;}
  shade();
  ${blend}
 }`
	);
}

function rayOverlay({ bytes }: { bytes: Buffer }) {
	const shine = fragment({ bytes, replace: { _h: "qClock.y" } }).replace(
		"void main",
		"void composite"
	);
	return (
		shine +
		`
 uniform sampler2D video;
 void main(){
  vec4 base=texture(video,vUv);
  if(qClock.x>0.)composite();else pixel=texture(u_shineTex,vUv);
  ${screen}
 }`
	);
}

export function bodyAnchorGraph({
	profile,
	width,
	height,
	frameRate,
	shaders,
	values,
	readPose,
	readFace,
}: Options) {
	if (!readPose) throw new Error("Missing skeleton worker.");
	const graph = layerGraph({ width, height });
	const motion = createBodyMotion({
		profile,
		frameRate,
		width,
		height,
		values,
	});
	const over = shaders.length === 1;
	const totem = profile.layout === "totem";
	let indices: number[] = [];
	let clock: number[] = [];
	let overlay = false;
	const inputs: Record<string, number> = {
		_MainTex: profile.requiresMatte ? -2 : -1,
	};
	if (profile.requiresMatte)
		inputs[profile.layout === "halo" ? "u_Matting" : "mattingTex"] = -1;
	if (!totem) inputs[over ? "oriTex" : "video"] = 0;
	const layer = graph.stage({
		source: sprite({ bytes: shaders[0], over, isolated: totem }),
		inputs,
		uniforms: { _alpha: 1, _Atlas_InnerTex_ST: [1, 1, 0, 0] },
		// The rays replace the ring instead of sampling its previous contents.
		clock: () => (totem && overlay ? [] : clock),
	});
	if (totem) {
		graph.stage({
			source: rayOverlay({ bytes: shaders[2] }),
			inputs: { video: 0, u_shineTex: layer, _MainTex: -3 },
			uniforms: {
				alphaFactor: 1,
				fullBlendTexSize: [720, 1280],
				u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			},
			clock: () => [Number(overlay), clock[5]],
		});
	}
	if (profile.layout === "heart") {
		if (!readFace) throw new Error("Missing star camera.");
		addStars({
			layer,
			graph,
			width,
			height,
			bytes: shaders[2],
			readFace,
			visible: () => overlay,
		});
	}
	return {
		...graph,
		indices: () => indices,
		update({ seconds }: { seconds: number }) {
			({ indices, clock, overlay } = motion({ seconds, pose: readPose() }));
		},
	};
}
