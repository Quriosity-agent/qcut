import { seekFaceTime } from "./seek-face.js";
import { streamIndex } from "./seek-stream.js";
import { luaRandom } from "./lua-random.js";
import { pairedPlanes } from "./eye-planes.js";
import { irisMask, eyeGlow } from "./eye-glow.js";
import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import {
	projectFacePlane,
	storedFaceCamera,
	type FacePropSample,
} from "./face-prop-transform.js";
import type { faceGeometry } from "./tint-surface.js";
interface Canvas {
	width: number;
	height: number;
}

function opening({
	sample,
	width,
	height,
	right,
}: Canvas & { sample: FacePropSample; right: boolean }) {
	const offset = right ? 87 : 0;
	function mean({ start, count }: { start: number; count: number }) {
		let x = 0,
			y = 0;
		for (let i = start; i < start + count; i++) {
			const point = sample.points[i + offset];
			x += point.x;
			y += point.y;
		}
		// Strip the eyelid bias applied when building the material's eye mesh.
		return {
			x: x / count / width,
			y: y / count / height / (right ? 0.999 : 1.0015),
		};
	}
	const a = mean({ start: 4, count: 4 }),
		b = mean({ start: 16, count: 3 });
	return 100 * Math.hypot(a.x - b.x, a.y - b.y);
}

export function flashMotion({ width, height }: Canvas) {
	const initialDepth = -34.35430908203125;
	let depth = initialDepth,
		previous = -1,
		tick = -1,
		amount = 1,
		random = luaRandom();
	return ({
		seconds,
		sample,
	}: {
		seconds: number;
		sample: FacePropSample | null;
	}) => {
		if (seconds < previous) {
			depth = initialDepth;
			tick = -1;
			random = luaRandom();
		}
		const time = seekFaceTime({ seconds });
		const bucket = Math.floor(time * 10);
		if (bucket !== tick) {
			tick = bucket;
			amount = random() < 0.5 ? 0.5 : 1;
		}
		previous = seconds;
		const alpha = time > 2.5 ? 1 : amount;
		if (!sample) {
			return {
				planes: Array<number>(18).fill(0),
				left: false,
				right: false,
				alpha,
			};
		}
		if (!sample.camera || sample.points.length < 174)
			throw new Error("Missing eye flash pose.");
		const camera = storedFaceCamera({ matrix: sample.camera });
		// The script samples the previous transform before the scene advances its pose.
		const threshold = 0.3 + 1.7 * Math.min(1, Math.max(0, (depth + 50) / 20));
		// Face-local depth excludes the camera's ten-unit stand-off and survives detection gaps.
		depth = camera.origin[2] + 10;
		const left = opening({ sample, width, height, right: false }) < threshold;
		const right = opening({ sample, width, height, right: true }) < threshold;
		const planes = [false, true].flatMap(
			(isRight) =>
				projectFacePlane({
					width,
					height,
					camera,
					verticalFov: true,
					strip: { width: 350, height: 350 },
					placement: {
						offset: isRight ? [right ? 0.2 : -0.2, 0.8, 3] : [-0.8, 0.6, 3],
						scale: [16, 16],
					},
				}).rows
		);
		return { planes, left, right, alpha };
	};
}

function flashShader({ bytes }: { bytes: Buffer }) {
	const source = fragment({ bytes })
		.replace(/varying\s+vec4\s+ucolor\s*;/, "#define ucolor vec4(1.)\n")
		.replace(/void\s+main\s*\(void\)/, "vec4 shade(vec4 sprite)")
		.replace(/vec4 c\s*=\s*getcolor\([^;]+;/, "vec4 c=sprite*min(1.,_alpha);")
		.replace("gl_FragColor = vec4(c.rgb", "return vec4(c.rgb");
	return (
		source +
		`
 uniform sampler2D baseImage,openLeft,openRight,shutLeft,shutRight;
 ${pairedPlanes}
 void paint(vec4 art){
  vec4 layer=shade(art);
  pixel=roundEven(255.*clamp(layer+pixel*(1.-layer),0.,1.))/255.;
 }
 void main(){
  pixel=texture(baseImage,vUv);
  vec4 first=qClock.x>0.?projectedImage(shutLeft,0):projectedImage(openLeft,0);
  vec4 second=qClock.y>0.?projectedImage(shutRight,3):projectedImage(openRight,3);
  if(qClock.x>0.&&qClock.y==0.){ paint(second);paint(first); }
  else {paint(first);paint(second);}
 }`
	);
}
export function flashMaterial({
	width,
	height,
	graph,
	shaders,
	geometry,
	controls,
}: Canvas & {
	graph: LayerGraph;
	shaders: Buffer[];
	geometry?: ReturnType<typeof faceGeometry>;
	controls: number[];
}) {
	if (!geometry || shaders.length !== 6 || controls.length !== 5)
		throw new Error("Incomplete eye flash material.");
	const [color, light, filter, intensity, range] = controls;
	let state = {
		planes: Array<number>(18).fill(0),
		left: false,
		right: false,
		alpha: 1,
	};
	const motion = flashMotion({ width, height });
	const target = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	const original = graph.stage({
		source: fragment({ bytes: shaders[3] }),
		inputs: { inputImageTexture: 0, inputImageTexture2: -4 },
		uniforms: { uniAlpha: filter },
	});
	const mask = irisMask({
		graph,
		geometry,
		canvas: { width, height },
		target,
		source: shaders[2],
		texture: -2,
	});
	const { inner, outer } = eyeGlow({
		graph,
		shader: shaders[4],
		target,
		mask,
		range,
	});
	const glow = graph.stage({
		source: fragment({ bytes: shaders[1], replace: { eyealpha: "qClock.x" } }),
		inputs: {
			u_SrcTex: original,
			u_EyeInputTex: mask,
			u_Albedo: inner,
			u_EyePart: outer,
			u_ColTex: -3,
		},
		uniforms: { u_Offset: color, u_AllStrength: intensity },
		clock: () => [intensity * state.alpha],
	});
	const bolts = graph.stage({
		source: flashShader({ bytes: shaders[5] }),
		inputs: {
			baseImage: glow,
			u_ColTexsucai: -3,
			openLeft: -5,
			openRight: -6,
			shutLeft: -7,
			shutRight: -8,
		},
		samples: [
			{ name: "planes", width: 3, count: 6, sample: () => state.planes },
		],
		clock: () => [Number(state.left), Number(state.right)],
		uniforms: { light, u_Offsetsucai: color, _alpha: intensity },
	});
	const output = graph.stage({
		source: fragment({ bytes: shaders[0] }),
		inputs: { u_InputTex: 0, u_OutputTex: bolts },
		uniforms: {},
	});
	return {
		output,
		update({
			sample,
			seconds,
		}: {
			sample: FacePropSample | null;
			seconds: number;
		}) {
			state = motion({ seconds, sample });
			const index = streamIndex({ seconds, fps: 18, frames: 48 });
			return [!state.left, !state.right, state.left, state.right].map(
				(active) => (sample && active ? index : 0)
			);
		},
	};
}
