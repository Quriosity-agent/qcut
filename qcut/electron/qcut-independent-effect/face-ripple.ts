import { rollBasis } from "./face-rotation.js";
import {
	storedFaceCamera,
	type FacePropSample,
} from "./face-prop-transform.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import { seekFaceTime } from "./seek-face.js";
import { materialGlsl } from "./seek-graph.js";

interface Canvas {
	width: number;
	height: number;
}
export function ripplePose({
	width,
	height,
	sample,
}: Canvas & { sample: FacePropSample | null }) {
	if (!sample?.camera) return [0, 0, 0, 0, 1, 0];
	const camera = storedFaceCamera({ matrix: sample.camera });
	const [[c, s]] = rollBasis(camera);
	const [x, y, z] = camera.origin;
	const scale = Math.hypot(c, s);
	if (scale < 1e-7 || z >= -0.0001) return [0, 0, 0, 0, 1, 0];
	const fx = 16 / 9 / (-z - 0.0001),
		fy = (fx * width) / height;
	return [
		(x - s * 0.5) * fx,
		(y + c * 0.5) * fy,
		3 * scale * fx,
		0.8 * scale * fy,
		c / scale,
		s / scale,
	];
}
const coordinates = `
uniform vec2 aspect;
vec2 rotateUV(vec2 d, float signY){
 vec2 axis=vec2(qExtra.x,signY*qExtra.y);
 return (mat2(axis,vec2(-axis.y,axis.x))*(d*vec2(1.,aspect.x)))*vec2(1.,aspect.y);
}
`;
export function rippleMaterial({
	graph,
	width,
	height,
	controls,
	shaders,
}: Canvas & {
	graph: LayerGraph;
	controls: number[];
	shaders: Buffer[];
}) {
	const [intensity, speed] = controls;
	const aspect = [height / width, width / height];
	const source = materialGlsl({
		bytes: shaders[0],
		replace: { u_time: "qExtra.z" },
	})
		.replace(/varying\s+vec2\s+uv[01]\s*;/g, "")
		.replace("void main()", "void distort()");
	let pose = ripplePose({ width, height, sample: null });
	const warp = graph.stage({
		clock: ({ seconds }) => [...pose, seekFaceTime({ seconds }) * speed * 8],
		inputs: { u_In: 0 },
		uniforms: {
			aspect,
			u_Angle: 0,
			u_Line: 4,
			u_Line1: 64,
			u_Strength: 1,
			u_Strength1: 1,
			u_Offset: 1,
			u_Offset1: 11.2,
			u_Intensity: intensity,
		},
		source: layerShader({
			body: `

 #define texture2D texture
 #define gl_FragColor pixel
 vec2 uv0,uv1;
 ${source}
 ${coordinates}
 void main(){
  vec2 p=vUv-.5;
  if(any(greaterThanEqual(abs(p),qClock.zw))){pixel=vec4(0.);return;}
  uv0=rotateUV(p,1.)+qClock.xy+.5;
  uv1=p/(2.*qClock.zw)+.5;
  distort();
 }
 `,
		}),
	});
	graph.stage({
		inputs: { base: 0, ripple: warp },
		uniforms: { aspect },
		clock: () => pose,
		source: layerShader({
			body: `
 uniform sampler2D base,ripple;
 ${coordinates}
 void main(){
  vec2 p=rotateUV(vUv-.5-qClock.xy,-1.);
  vec2 fade=1.-smoothstep(vec2(.48),vec2(.5),abs(p));
  vec4 art=texture(ripple,p+.5)*fade.x*fade.y;
  pixel=art+texture(base,vUv)*(1.-art.a);
 }
 `,
		}),
	});
	return ({ sample }: { sample: FacePropSample | null }) => {
		pose = ripplePose({ width, height, sample });
		return [];
	};
}
