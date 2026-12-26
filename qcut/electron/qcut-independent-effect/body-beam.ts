import type { BODY_BEAMS } from "./body-beam-presets.js";
import type { BodyPose } from "./effect-pose.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { landmarkRectangle } from "./face-rectangle.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { materialGlsl } from "./seek-graph.js";

interface Settings {
	profile: (typeof BODY_BEAMS)[number];
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}
interface Inputs extends Settings {
	shaders: readonly Buffer[];
	readFace?: () => FacePropSample | null;
	readPose?: () => BodyPose | null;
}
function beamAnchor({
	face,
	body,
	width,
	height,
}: {
	face?: FacePropSample | null;
	body?: BodyPose | null;
	width: number;
	height: number;
}) {
	if (face) {
		const rect = landmarkRectangle({
			sample: face,
			width,
			height,
			compact: false,
		});
		return {
			left: rect.x,
			right: rect.x + rect.width,
			y: rect.y - rect.height,
		};
	}
	if (!body) return;
	const { points } = body;
	if (![2, 3, 5, 6].every((i) => points[i]?.valid && points[i].score > 0.5))
		return;
	const span = points[5].x - points[2].x;
	return {
		left: points[2].x + span / 4,
		right: points[2].x + span * 0.75,
		y: 0.65 * (points[3].y + points[2].y),
	};
}

export function bodyBeamGraph({
	profile,
	width,
	height,
	values,
	readFace,
	readPose,
	shaders,
}: Inputs) {
	if (!readFace || !readPose) throw new Error("Missing ray trackers.");
	if (
		shaders.length !== 1 ||
		![width, height].every((v) => Number.isSafeInteger(v) && v > 0) ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1))
	)
		throw new RangeError("Invalid ray inputs.");
	const [
		x = profile.defaultValue,
		y = profile.secondaryDefault,
		size = profile.extraControls[0].defaultValue,
	] = values;
	const image = profile.images[0];
	const ratio = image.width / image.height,
		aspect = width / height / ratio;
	const graph = layerGraph({ width, height });
	let positions: number[] = [];
	// The two active columns use the same slot order as the detector, with faces taking priority over shoulders.
	const update = () => {
		const face = readFace();
		const body = readPose();
		positions = [
			beamAnchor({ face, body, width, height }),
			beamAnchor({
				face: face?.secondary,
				body: body?.secondary,
				width,
				height,
			}),
		].flatMap((anchor) => {
			if (!anchor) return [0, -8, 0, -8];
			const v = 1 - anchor.y + (y - 0.5);
			return [
				(0.5 - anchor.left) * aspect - (x - 0.5),
				v,
				(0.5 - anchor.right) * aspect + (x - 0.5),
				v,
			];
		});
	};
	const material = materialGlsl({
		bytes: shaders[0],
		replace: {
			u_bonePosArr: "mat4(qClock,qExtra,vec4(0.),vec4(0.))",
			u_enabled: "vec4(step(-4.,qClock.y),step(-4.,qExtra.y),0.,0.)",
		},
	}).replace(/varying\s+vec2\s+uv\s*;/, "");
	// The attachment uses source-alpha blending on already premultiplied sprite texels.
	graph.stage({
		source: layerShader({
			body: `
uniform sampler2D scene;
vec4 sprite(sampler2D tex,vec2 at){return texture(tex,vec2(at.x,1.-at.y));}
#define texture2D sprite
#define uv vUv
#define main beam
${material}
#undef main
void main(){
 beam();
 vec4 src=texture(scene,vUv);
 float coverage=pixel.a*pixel.a;
 pixel=vec4(src.rgb*(1.-coverage)+pixel.rgb*pixel.a,coverage+src.a*(1.-coverage));
}
`,
		}),
		inputs: { u_MainTex: -1, scene: 0 },
		uniforms: {
			u_MainTexAspect: ratio,
			u_Scale: (1 - size) * 1.5 + 0.5,
			u_ScreenParams: [width, height],
			u_Angle: 0.223,
		},
		clock: () => positions,
	});

	return { ...graph, update, indices: () => [] };
}
