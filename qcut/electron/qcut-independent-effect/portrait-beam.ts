import {
	layerGraph,
	type LayerGraph,
	type FrameTime,
} from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import {
	type PortraitPassOptions,
	portraitSeconds,
	screenParams,
} from "./portrait-pass.js";

export function beamClock({
	seconds,
	speed,
}: {
	seconds: number;
	speed: number;
}) {
	const t = portraitSeconds({ seconds });
	const duration = 1.5 - speed;
	const phase = (t % duration) / duration;
	return [phase, 3 * Math.max(0, 1 - Math.abs(phase - 0.58) / 0.34)];
}
function beamSource({ bytes, moving }: { bytes: Buffer; moving: boolean }) {
	// Two identical ray draws share the highlight input. Round the first
	// draw to RGBA8 before the second premultiplied source-over operation.
	const source = fragment({
		bytes,
		replace: {
			u_nowStrength: "qClock.y",
			...(moving ? { u_CenterPoint: "qClock.zw", u_Strength: "qExtra.x" } : {}),
		},
	})
		.replace("#define uv0 vUv", "#define uv0 (2.*vUv-1.)")
		.replace("void main", "void drawRays");
	return (
		source +
		`
void main(){
 drawRays();
 pixel=clamp(pixel,0.,1.);
 vec4 first=roundEven(pixel*255.)/255.;
 pixel+=first*(1.-pixel.a);
}
`
	);
}
export function beamRays({
	graph,
	width,
	height,
	highlight,
	ray,
	blur,
	base,
	matte,
	range,
	clock,
	length,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	highlight: Buffer;
	ray: Buffer;
	blur: Buffer;
	base: number;
	matte: number;
	range: number;
	clock: (frame: FrameTime) => readonly number[];
	length?: number;
}) {
	const offsets: Record<string, number[]> = {};
	for (let i = 0; i < 10; i++) {
		const angle = (i * Math.PI) / 5;
		offsets["u_ofs" + i] = [
			Math.sin(angle) * 0.1,
			(Math.cos(angle) * 0.1 * width) / height,
		];
	}
	const lights = graph.stage({
		width: Math.max(1, Math.floor(width / 4)),
		height: Math.max(1, Math.floor(height / 4)),
		source: fragment({
			bytes: highlight,
			replace: { u_nowStrength: "qClock.x" },
		}),
		inputs: { u_albedo: base, u_mattingTexture: matte },
		uniforms: {
			u_Threshold2: 0.86,
			u_Range: range * 0.3,
			u_Strength: 5,
			...offsets,
		},
		clock,
	});
	const moving = length === undefined;
	const rays = graph.stage({
		width,
		height,
		source: beamSource({ bytes: ray, moving }),
		inputs: { u_albedo: lights },
		uniforms: {
			...(moving
				? {}
				: { u_CenterPoint: [0.5, 0.5], u_Strength: 25 + 50 * length }),
			u_Partical: 0,
			u_ColorChange: moving ? [1, 1, 1] : [0.25, 0.5, 12],
			u_Delay: 1,
		},
		clock,
	});
	let output = rays;
	const blurSize = {
		width: Math.max(1, Math.floor(width * 0.75)),
		height: Math.max(1, Math.floor(height * 0.75)),
	};
	for (const dir of [
		[0, 1],
		[1, 0],
	]) {
		output = graph.stage({
			...blurSize,
			source: fragment({ bytes: blur }),
			inputs: { inputTex: output },
			uniforms: {
				sigma: 5,
				u_ScreenParams: screenParams(blurSize),
				blur_Num: 4,
				u_Dir: dir,
				u_blurSize: 1,
			},
		});
	}
	return output;
}
export function beamGraph({
	width,
	height,
	shaders,
	values,
}: PortraitPassOptions) {
	const graph = layerGraph({ width, height });
	const [intensity = 0.5806, range = 1, speed = 0.8, length = 0.3978] = values;
	const clock = ({ seconds }: { seconds: number }) =>
		beamClock({ seconds, speed });
	const output = beamRays({
		graph,
		width,
		height,
		highlight: shaders[3],
		ray: shaders[0],
		blur: shaders[2],
		base: 0,
		matte: -1,
		range,
		clock,
		length,
	});
	const blend = graph.stage({
		source: fragment({ bytes: shaders[4] }),
		inputs: { u_inputTexure: 0, u_blur1Texture: output },
		uniforms: {
			u_Mode: 1,
			u_Intensity: intensity,
			u_ScaleCenter: [0.5, 0],
			u_Scale: 1,
		},
	});
	graph.stage({
		source: fragment({ bytes: shaders[1], replace: { timer: "qClock.x" } }),
		inputs: { inputImageTexture: blend },
		uniforms: {
			fRadius: 25,
			u_ScreenParams: screenParams({ width, height }),
			blurSize: 5,
		},
		clock,
	});
	return graph;
}
