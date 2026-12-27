import { hostTimestamp } from "./effect-clock.js";
import { layerAnimation } from "./layer-animation.js";
import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import { contrastUniforms } from "./layer-contrast.js";
import { jitterMotion } from "./layer-handheld.js";
import { layerElapsed, layerSpeed } from "./layer-session.js";
import type { CollageOptions } from "./portrait-collage.js";
import { portraitCutout } from "./portrait-cutout.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function spiritGraph({
	width,
	height,
	script,
	shaders,
	values = [],
}: CollageOptions) {
	const speed = layerSpeed({ speed: values[0] });
	if (!(speed >= 0.5 && speed <= 2))
		throw new RangeError("Invalid spirit speed.");
	const graph = layerGraph({ width, height });
	const read = layerAnimation({ animation: script });
	const motion = ({ seconds }: FrameTime) => ({
		time: layerElapsed({ seconds, speed }) % 3,
	});
	const amplitude = read({ name: "LumiSShake_33-effect4#ampRatio#number" });
	const frequency = read({ name: "LumiSShake_33-effect4#frqRatio#number" });
	const position = [0, 1].map((axis) =>
		read({
			name: "LumiAnimSeqLoadAndCrop_30-effect0#position_1_1#vector",
			axis,
		})
	);
	const person = portraitCutout({ graph, width, height, bytes: shaders[0] });
	const monochrome = graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: { u_inputTexture: person },
		uniforms: { u_intensity: 0 },
	});
	const offset = graph.stage({
		source: fragment({ bytes: shaders[2] }),
		inputs: { u_inputTexture: monochrome },
		uniforms: { u_offsetX: 0.00759493670886, u_offsetY: -0.010970464135022 },
	});
	const contrast = graph.stage({
		source: fragment({ bytes: shaders[3] }),
		inputs: { u_inputTexture: offset },
		uniforms: contrastUniforms({ intensity: 1.5, pivot: 0.43 }),
	});
	const ratio = 1080 / Math.min(width, height);
	const moved = graph.stage({
		source: layerShader({
			body: `
 uniform sampler2D image;
 void main(){pixel=texture(image,abs(mod(vUv+qClock.xy+1.,2.)-1.));}
 `,
		}),
		inputs: { image: contrast },
		uniforms: {},
		clock: (frame) => {
			const t = motion(frame);
			return jitterMotion({
				seconds: hostTimestamp(frame),
				width: width * ratio,
				height: height * ratio,
				amplitude: 192 * amplitude(t),
				frequency: frequency(t),
			});
		},
	});
	const grade = graph.stage({
		source: fragment({ bytes: shaders[4] }),
		inputs: {
			inputImageTexture: moved,
			inputImageTexture2: -2,
			inputImageTexture3: -3,
		},
		uniforms: { intensity: 0.3 },
	});
	const wipe = graph.stage({
		source: fragment({ bytes: shaders[5] }),
		inputs: { u_inputTexture: grade },
		uniforms: { u_progress: 0.1, u_rotation: 0, u_feather: 0.05 },
	});
	const ghost = graph.stage({
		source: fragment({
			bytes: shaders[6],
			replace: { u_position: "qClock.xy" },
		}),
		inputs: { u_seqTexture: wipe },
		uniforms: {
			u_yFlip: 0,
			u_convertAlpha: 0,
			u_ScreenParams: screenParams({ width, height }),
			u_scale: [1, 1],
			u_rotation: 0,
			u_pivot: [0, 0],
			u_seqTexSize: [width, height],
			u_cropType: 1,
			u_edgeType: 3,
			u_opacity: 1,
		},
		clock: (frame) =>
			position.map((track) => Math.fround(track(motion(frame))) - 0.5),
	});
	const blend = graph.blend({ background: 0, foreground: ghost, opacity: 0.5 });
	graph.blend({ background: blend, foreground: person });
	return graph;
}
