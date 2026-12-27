import { numbers, readAnimationLiteral } from "./animation-literal.js";
import { cameraClock } from "./camera-flash-motion.js";
import { layerGraph } from "./layer-composition.js";
import { trackValue } from "./layer-keys.js";
import { portraitProgress, screenParams } from "./portrait-pass.js";
import { shardMesh } from "./portrait-shard-mesh.js";
import { fragment } from "./seek-graph.js";

interface Shards {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	mesh?: Buffer;
	poses?: readonly Buffer[];
	controller?: Buffer;
}
type Stamp = { seconds: number; duration: number };

function interpolate({
	position,
	curve,
}: {
	position: number;
	curve: readonly [number, number, number, number];
}) {
	return trackValue({
		keys: [{ start: 0, end: 1, from: 0, to: 1, curve }],
		subdivisions: 14,
		time: Math.max(0, Math.min(1 - Number.EPSILON, position)),
	});
}

export function shardPose({
	seconds,
	duration,
	values,
}: { values: Shards["values"] } & Stamp) {
	const [range = 1, , speed = 1] = values;
	if (
		!Number.isFinite(seconds) ||
		seconds < 0 ||
		!Number.isFinite(duration) ||
		duration <= 0 ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1))
	)
		throw new RangeError("Invalid shard motion.");
	const progress = Math.min(
		1,
		portraitProgress({ seconds, duration }) * (1 + speed)
	);
	const expanding = progress < 0.7;
	const travel = expanding
		? interpolate({ position: progress / 0.7, curve: [0.45, 1, 1, 0.73] })
		: 1 -
			interpolate({
				position: (progress - 0.7) / 0.3,
				curve: [0.54, 0.1, 0.45, 0.99],
			});
	const rise =
		progress < 0.5
			? 0.25 *
				interpolate({
					position: progress / 0.1,
					curve: [0.51, 0.09, 0.84, 0.51],
				})
			: 0.5 * (1 - progress);
	const blur =
		progress < 0.1
			? 20 * progress
			: progress < 0.15
				? 40 * (0.15 - progress)
				: Math.max(0.25, 0.5 * Math.sin(((progress - 0.1) * Math.PI) / 0.3));
	const phase = Math.max(
		0,
		Math.min(1, (progress - (progress < 0.5 ? 0.125 : 0.81)) / 0.1)
	);
	return {
		frame: Math.floor(Math.fround(1 + 119 * travel)) - 1,
		scale: 1 - 0.6 * range * travel,
		opacity: Math.min(1, progress * 20, 10 * (1 - progress)),
		rise,
		blur,
		angles:
			progress >= 0.15
				? [45, 45]
				: [Math.min(90, 1800 * (0.15 - progress)), 90],
		shiftIndex: Math.floor(phase * 30) % 30,
		shiftWeight: progress < 0.5 ? 0.9 : 0.3,
	};
}

const offsets = [
	"frameShiftDis",
	"frameShiftDisLeft1",
	"frameShiftDisLeft2",
	"frameShiftDisRight1",
	"frameShiftDisRight2",
	"frameShiftDisRight3",
];
function shiftTracks({ controller }: Pick<Shards, "controller">) {
	if (!controller) throw new Error("Missing shard camera.");
	const text = controller.toString("utf8");
	return offsets.map((name) => {
		const samples = numbers(readAnimationLiteral({ text, name }));
		if (samples.length !== 30)
			throw new RangeError("Invalid shard camera track.");
		return samples;
	});
}

// Pose components are streamed in parallel strips. The rotation uses its
// third component for both the Z axis and the scalar part.
// Keep draw order at equal clip depth. The second surface writes the optical depth for the foreground test.
const shardVertex = `#version 410 core
layout(location=0) in vec2 local;
layout(location=1) in vec2 address;
uniform sampler2D poses;
uniform vec4 qClock;
out vec2 vUv;
out float curz;
float component(int k){
 int index=int(address.y)+k*3072;
 uvec4 b=uvec4(round(texelFetch(poses,ivec2(index%1024,index/1024),0)*255.));
 return uintBitsToFloat(b.x|(b.y<<8)|(b.z<<16)|(b.w<<24));
}
void main(){
 if(address.y<0.){ gl_Position=vec4(-2.,-2.,0.,1.); return; }
 vec3 centre=vec3(-component(0),component(1),component(2));
 if(centre.x < -90.){ gl_Position=vec4(-2.,-2.,0.,1.); return; }
 vec3 spin=vec3(component(3),component(4),component(5));
 vec3 arm=vec3(local,0.);
 vec3 point=centre+arm+2.*cross(spin,cross(spin,arm)+spin.z*arm);
 gl_Position=vec4(point.xy*qClock.xy+vec2(0.,qClock.z),0.,1.7320509-.1*point.z);
 curz=(point.z+2.4)/3.37;
 vUv=vec2(-address.x,component(6)+local.y)*.1+.5;
}`;

export function shardsGraph(options: Shards) {
	const { width, height, values, shaders } = options;
	if (shaders.length !== 5) throw new Error("Incomplete shard material.");
	const [color, depth, blur, blend, shift] = shaders;
	const [, intensity = 1] = values;
	const graph = layerGraph({ width, height });
	const tracks = shiftTracks(options);
	const surface = shardMesh(options);
	const motion = cameraClock({
		evaluate: ({ seconds, duration }) =>
			shardPose({ seconds, duration, values }),
	});
	const makeSurface = ({ depthOnly }: { depthOnly: boolean }) =>
		graph.stage({
			width: depthOnly ? Math.max(1, Math.floor(width / 2)) : width,
			height: depthOnly ? Math.max(1, Math.floor(height / 2)) : height,
			vertex: shardVertex,
			geometry: surface.geometry,
			depthClear: depthOnly
				? "transparent-replace"
				: "transparent-premultiplied",
			source: fragment({ bytes: depthOnly ? depth : color })
				.replace("varying vec4 o_col;", "")
				.replace("varying float curz;", "in float curz;"),
			inputs: { poses: -2, inputTex: 0, mattingTex: -1 },
			uniforms: {
				u_ScreenParams: screenParams({ width, height }),
				rotate_angle: 0,
			},
			clock: (f) => [
				Math.sqrt(3) * 0.2 * Math.max(1, height / width),
				Math.sqrt(3) * 0.2,
				Math.sqrt(3) * motion(f).rise,
			],
		});
	let layer = makeSurface({ depthOnly: false });
	const depthTex = makeSurface({ depthOnly: true });
	const soft = fragment({ bytes: blur }).replace(
		"uv1, angle, blurSize,",
		"uv1, qClock.x, qClock.y,"
	);
	for (const axis of [0, 1]) {
		layer = graph.stage({
			source: soft,
			inputs: { inputTexture: layer },
			uniforms: { u_ScreenParams: [width, height] },
			clock: (f) => [motion(f).angles[axis], motion(f).blur],
		});
	}
	const subject = graph.stage({
		source: fragment({
			bytes: blend,
			replace: { i_scale: "qClock.x", extra_alpha: "qClock.y" },
		}),
		inputs: { oriTex: 0, inputTex: layer, depthTex, mattingTex: -1 },
		uniforms: { explosion_alpha: intensity },
		clock: (f) => [motion(f).scale, motion(f).opacity],
	});
	const channels = [
		"qClock.x",
		"qClock.y",
		"qClock.z",
		"qClock.w",
		"qExtra.x",
		"qExtra.y",
	];
	graph.stage({
		source: fragment({
			bytes: shift,
			replace: Object.fromEntries(
				offsets.map((name, i) => [name, channels[i]])
			),
		}).replace(
			"#define textureCoordinate vUv",
			"#define textureCoordinate ((vUv-.5)*qExtra.z+.5)"
		),
		inputs: { inputImageTexture: subject },
		uniforms: { mixPercentLeft: 0.1, mixPercentRight: 0.2 },
		clock: (f) => {
			const { shiftIndex, shiftWeight } = motion(f);
			return [
				...tracks.map((samples) => samples[shiftIndex] * shiftWeight),
				shiftIndex < 16 ? 1 / 1.05 : 1,
			];
		},
	});
	return {
		...graph,
		data: surface.data,
		update({ seconds, duration }: Stamp) {
			surface.update(motion({ seconds, duration, time: seconds }));
		},
	};
}
