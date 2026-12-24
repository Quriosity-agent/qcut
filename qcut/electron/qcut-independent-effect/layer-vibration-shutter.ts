import { layerShader, type FrameTime } from "./layer-composition.js";
import type { vibrationClock } from "./layer-vibration-clock.js";

const samples = 32;
const f = Math.fround;
// biome-ignore lint/suspicious/noApproximativeNumericConstant: The pinned shutter rounds one float below Math.PI.
const shaderPi = f(3.1415926);

export function shutterPoses({
	clock,
	width,
	height,
}: {
	clock: Pick<ReturnType<typeof vibrationClock>, "cameraFrame" | "offsets">;
	width: number;
	height: number;
}) {
	const aspect = f(height / width),
		inverse = f(width / height);
	return (frame: FrameTime) => {
		const current = clock.cameraFrame(frame).map(f),
			path = clock.offsets(frame).map(f);
		const poses = new Float32Array(samples * 6);
		// Each pixel shares the same shutter curve. Solve each affine transform just once per frame.
		for (let i = 0; i < samples; i++) {
			const k = f(current[3] * f(f(i / (samples - 1)) - 1));
			const phase = f(f(k + 2) * 4),
				left = Math.floor(phase),
				weight = phase - left;
			const index = 2 * left;
			const lerp = (j: number) =>
				f(current[j] + f(f(current[j + 4] - current[j]) * k));
			const theta = f(f(lerp(0) * shaderPi) / 180);
			const cos = f(Math.cos(theta)),
				sin = f(Math.sin(theta));
			const sx = lerp(1),
				sy = lerp(2);
			const offset = 6 * i;
			poses[offset] = path[index] + (path[index + 2] - path[index]) * weight;
			poses[offset + 1] =
				path[index + 1] + (path[index + 3] - path[index + 1]) * weight;
			poses[offset + 2] = cos / sx;
			poses[offset + 3] = f(sin * inverse) / sy;
			poses[offset + 4] = -f(sin * aspect) / sx;
			poses[offset + 5] = cos / sy;
		}
		return poses;
	};
}

export function pathShutter(params: Parameters<typeof shutterPoses>[0]) {
	return {
		source: layerShader({
			body: `
uniform sampler2D inputImageTexture;
uniform vec3 qPoses[${2 * samples}];
void main(){
  vec4 sum=vec4(0.);
  for(int i=0;i<${2 * samples};i+=2){
    vec3 pose=qPoses[i];
    vec2 p=mat2(pose.z,qPoses[i+1])*((vUv-pose.xy)-.5)+.5;
    sum+=texture(inputImageTexture,abs(mod(p-1.,2.)-1.));
  }
  pixel=sum/${samples}.;
}`,
		}),
		inputs: { inputImageTexture: 0 },
		uniforms: {},
		samples: [
			{
				name: "qPoses",
				width: 3 as const,
				count: 2 * samples,
				sample: shutterPoses(params),
			},
		],
	};
}
