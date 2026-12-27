import { readCurveSet } from "./animation-curves.js";
import { seekSeconds } from "./effect-clock.js";
import type { LayerSession } from "./layer-session.js";
import {
	fragment,
	materialGlsl,
	materialStages,
	openGraphSession,
} from "./seek-graph.js";

const depth = 2.2;
export function curtainTimer({ elapsed }: { elapsed: number }) {
	const frame = elapsed * 30;
	return frame < 23
		? 0.1 + (0.5 * Math.max(0, frame)) / 23
		: 0.6 + 0.44 * Math.min(1, (frame - 23) / 20);
}
export function curtainClock({ text, rate }: { text: string; rate: number }) {
	const curves = { text, iterations: 17, lastProbe: true } as const;
	const [size, rotate] = readCurveSet({
		...curves,
		name: "main",
		tracks: ["ADBE Scale", "ADBE Rotate X"],
	});
	const [bottom, top] = ["msk0", "msk1"].map(
		(name) => readCurveSet({ ...curves, name, tracks: ["ADBE Position"] })[0]
	);
	return ({ seconds }: { seconds: number }) => {
		const elapsed = seekSeconds({ seconds }) * (0.8 + rate * 1.2);
		const stamp = { seconds: elapsed };
		const [x, y] = size(stamp);
		const angle = (rotate(stamp)[0] * Math.PI) / 180;
		return [
			curtainTimer({ elapsed }),
			x / 100,
			(y * Math.cos(angle)) / 100,
			(-y * Math.sin(angle)) / 100,
			2 - bottom(stamp)[1] / 600,
			-top(stamp)[1] / 600,
		];
	};
}

function screenCurtain({ image, bars }: { image: Buffer; bars: Buffer }) {
	const frame = fragment({ bytes: image })
		.replace("void main()", "void drawFrame(vec2 coord)")
		.replace("#define v_uv vUv", "#define v_uv coord");
	const shutter = materialGlsl({ bytes: bars }).replace(
		"void main()",
		"void drawCurtain()"
	);
	return (
		frame +
		shutter +
		`
 uniform sampler2D original;
 void main(){
  vec2 ndc=2.*vUv-1.;
  if(ndc.y<=qExtra.x||ndc.y>=qExtra.y){drawCurtain();return;}
  const float depth=${depth};
  float y=ndc.y*depth/(depth*qClock.z-ndc.y*qClock.w);
  float x=ndc.x*(depth+qClock.w*y)/(depth*qClock.y);
  if(max(abs(x),abs(y))>1.){pixel=texture(original,vUv);return;}
  drawFrame(vec2(x,y)*.5+.5);
 }`
	);
}

export function openFlipCurtain(session: LayerSession) {
	const { width, height, values, data } = session;
	if (!data.animation) throw new Error("Missing curtain timeline.");
	const [rate = 1 / 3, scale = 0, filter = 0, color = 0] = values;
	const [blur, grade, image, bars] = materialStages(session);
	const edge = Math.min(width, height) / 720;
	const source = fragment({
		bytes: blur,
		replace: { timer: "qClock.x" },
	}).replace("#define uRenderSize vUv", "uniform vec2 uRenderSize;");
	const transform = fragment({ bytes: grade }).replace(
		"#define v_uv vUv",
		"uniform float zoom;\n#define v_uv ((vUv-.5)/zoom+.5)"
	);
	return openGraphSession({
		...session,
		extendedClock: true,
		clock: curtainClock({ text: data.animation.toString(), rate }),
		passes: [
			{
				source,
				inputs: { inputImageTexture: 0 },
				uniforms: {
					uRenderSize: [Math.floor(width / edge), Math.floor(height / edge)],
					fRadius: 25,
					blurSize: 5,
				},
			},
			{
				source: transform,
				inputs: { u_src: 1, u_lut: -1 },
				uniforms: { u_intensity: filter, zoom: 1 + scale * 0.5 },
			},
			{
				source: screenCurtain({ image, bars }),
				inputs: { original: 0, _MainTex: 2, u_pattern: -2 },
				uniforms: { u_color: color, u_opacity: 1 },
			},
		],
	});
}
