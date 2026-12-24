import type { CardPlan } from "./layer-cards.js";
import { fragment, materialGlsl } from "./seek-graph.js";

export function mirrorRotation({ rotate }: { rotate: number }) {
	for (const [low, high, angle] of [
		[0.12, 0.13, 0.125],
		[0.24, 0.25, 0.25],
		[0.37, 0.38, 0.375],
		[0.49, 0.5, 0.5],
		[0.62, 0.63, 0.625],
		[0.74, 0.75, 0.75],
		[0.87, 0.88, 0.875],
	]) {
		if (rotate >= low && rotate <= high) return (1 - angle) * 360;
	}
	return (1 - rotate) * 360;
}

export function mirrorTarget({
	width,
	height,
	range,
}: {
	width: number;
	height: number;
	range: number;
}) {
	const ratio = width / height;
	const lineOffset =
		(range - 0.5) * 1.415 * (width <= height ? (1 + ratio) / 2 : 2 - 1 / ratio);
	return {
		width: Math.floor((width * 23) / 10),
		height: Math.floor((height * 23) / 10),
		lineOffset,
	};
}

// Reconstruct linear taps in the enlarged RGBA8 target instead of allocating up to 88 million pixels.
function virtualMirror({
	extract,
	combine,
}: {
	extract: Buffer;
	combine: Buffer;
}) {
	const first = materialGlsl({
		bytes: extract,
		replace: { u_ScreenParams: "target", baseRotate: "-baseRotate" },
	})
		.replace(/varying\s+vec2\s+v_uv\s*;/, "")
		.replace(/uniform\s+float\s+lineOffset\s*;/, "")
		.replace(/\b_f(\d+)\b/g, "mirrorFn$1")
		.replace("void main()", "vec4 readPixel(vec2 v_uv)")
		.replace("pixel =", "return ");
	if (!first.includes("vec4 readPixel") || !/return\s+vec4\(/.test(first))
		throw new Error("Invalid mirror extract material.");
	const virtual = `
 uniform vec4 target;
 ${first}
 #undef baseRotate
 #undef u_ScreenParams
 vec4 sampleByte(vec2 p){
  vec2 uv=(clamp(p,vec2(0.),target.xy-1.)+.5)/target.xy;
  return roundEven(readPixel(uv)*255.)/255.;
 }
 vec4 mirrorSample(vec2 uv){
  vec2 point=uv*target.xy-.5;
  vec2 p=floor(point);
  vec2 delta=fract(point);
  vec4 a=mix(sampleByte(p),sampleByte(p+vec2(1.,0.)),delta.x);
  vec4 b=mix(sampleByte(p+vec2(0.,1.)),sampleByte(p+vec2(1.)),delta.x);
  return mix(a,b,delta.y);
 }
 `;
	const last = fragment({ bytes: combine });
	if (
		!last.includes("texture2D(u_inputTexture, ") ||
		!last.includes("void main()")
	)
		throw new Error("Invalid mirror combination material.");
	return last
		.replace(/texture2D\(u_inputTexture, /g, "mirrorSample(")
		.replace("void main()", virtual + "\nvoid main()");
}

export function mirrorPlane({
	graph,
	session,
	screen,
	stages: [a, b],
}: CardPlan) {
	const [rotate = 0, range = 0.5, blur = 0.1, opacity = 0.5, x = 0.5, y = 0.5] =
		session.values;
	const { width, height, lineOffset } = mirrorTarget({ ...session, range });
	const baseRotate = mirrorRotation({ rotate });
	const target = [width, height, 1 + 1 / width, 1 + 1 / height];
	const offsets = { offsetx: 0.5 - x, offsety: 0.5 - y };
	const reflect = {
		u_ScreenParams: screen,
		mirroy: 0.5,
		lineOffset,
		baseRotate: -baseRotate,
		blendwd: blur / 50,
		op: 1 - opacity,
	};
	if (width > 16384 || height > 16384 || width * height > 4096 ** 2) {
		graph.stage({
			source: virtualMirror({ extract: a, combine: b }),
			inputs: { u_InputTexture: 0 },
			uniforms: { ...reflect, ...offsets, target },
		});
	} else {
		const first = graph.stage({
			width,
			height,
			source: fragment({ bytes: a }),
			inputs: { u_InputTexture: 0 },
			uniforms: { ...offsets, u_ScreenParams: target, lineOffset, baseRotate },
		});
		graph.stage({
			source: fragment({ bytes: b }),
			inputs: { u_inputTexture: first },
			uniforms: reflect,
		});
	}
	return {};
}
