import { bodyAverage } from "./body-pair-motion.js";
import type { BODY_SHOULDERS } from "./body-shoulder-presets.js";
import type { BodyPose } from "./effect-pose.js";
import { layerGraph, layerShader, type Pose } from "./layer-composition.js";
import { sequenceFrameIndex } from "./sequence.js";

type Shoulder = (typeof BODY_SHOULDERS)[number];
interface Settings {
	profile: Shoulder;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}
const focal = Math.fround(Math.sqrt(3));

export function visibleShoulders({ pose }: { pose: BodyPose | null }): boolean {
	return !!pose && pose.points[1].score >= 0.75;
}

export function shoulderMotion({ profile, width, height, values }: Settings) {
	const aspect = width / height;
	const single = profile.layout === "shock";
	const scale =
		(1 + (values[0] ?? profile.defaultValue)) * (single ? 0.4 : 0.25);
	const shift = Math.fround(
		(values[1] ?? profile.secondaryDefault) - (single ? 0.42 : 0.38)
	);
	const distance = bodyAverage();
	const angle = bodyAverage();
	let rotation = Math.atan2(0.100563072, 0.685483098);
	return ({ pose }: { pose: BodyPose | null }): Pose[] => {
		if (!pose || !visibleShoulders({ pose }))
			return profile.streams.map(() => ({ scale: 0 }));
		const { rect, points } = pose;
		const size =
			rect.width * rect.height * Math.max(2.1 * aspect, 1 / (2.1 * aspect));
		const left = points[8],
			right = points[11];
		const range =
			distance({ value: Math.sqrt(1 / size) }) /
			(left.score === -1 || right.score === -1 ? 1.3 : 1);
		const valid = Math.min(left.score, right.score) >= 0.75;
		// Both scripts use hip X for the second axis and single-argument atan.
		const tilt = valid ? Math.atan(2 * points[1].y - left.x - right.x) : 0;
		if (!single) rotation = angle({ value: tilt });
		else if (valid) rotation = tilt;

		const depth = 40 - Math.fround(40 - Math.sqrt(3) * range);
		const sy = (focal * scale) / depth;
		const sx = sy / aspect;
		const c = Math.cos(rotation),
			s = Math.sin(rotation);
		return profile.anchors.map(({ joint, x, y, pivotX, pivotY }, index) => {
			const strip = profile.streams[index].strips[0];
			const pt = points[joint];
			const tx =
				(focal / aspect) *
				Math.fround(
					Math.fround((pt.x * 2 - 1) * range * aspect) + Math.fround(x)
				);
			const ty =
				focal *
				Math.fround(Math.fround((pt.y * 2 - 1) * range) + Math.fround(y));
			const a = pivotX / range,
				b = pivotY / range;
			return {
				x: 0.5 + 0.5 * (tx / depth + (a - a * c + b * s) * sx),
				y: 0.5 + 0.5 * ((ty + shift) / depth + (b - a * s - b * c) * sy),
				scaleX: (sx * strip.width) / strip.height,
				scaleY: sy,
				angle: (-rotation * 180) / Math.PI,
			};
		});
	};
}

export function bodyShoulderGraph({
	profile,
	width,
	height,
	values,
	readPose,
}: Settings & { readPose?: () => BodyPose | null }) {
	if (!readPose) throw new Error("Missing skeleton worker.");
	const graph = layerGraph({ width, height });
	const project = shoulderMotion({ profile, width, height, values });
	let poses = project({ pose: null });
	let seconds = 0;
	// The first draw uses source alpha on all four channels before compositing over the camera.
	const planes = profile.streams.map((_, index) =>
		graph.place({ layer: -1 - index, pose: () => poses[index] })
	);
	const [left, right] = planes;
	graph.stage({
		source: layerShader({
			body: `
 uniform sampler2D original,first,second;
 vec4 draw(vec4 base,vec4 top){
 return roundEven((base*(1.-top.a)+vec4(top.rgb,top.a*top.a))*255.)/255.;
 }
 void main(){
  vec4 fx=draw(vec4(0.),texture(first,vUv));
  ${right ? "fx=draw(fx,texture(second,vUv));" : ""}
  pixel=fx+texture(original,vUv)*(1.-fx.a);
 }`,
		}),
		inputs: { original: 0, first: left, ...(right ? { second: right } : {}) },
		uniforms: {},
	});
	return {
		...graph,
		indices: () =>
			profile.streams.map(({ fps, strips }) =>
				sequenceFrameIndex({
					seconds,
					profile: { fps, frames: strips[0].frames },
				})
			),
		update(stamp: { seconds: number }) {
			seconds = stamp.seconds;
			poses = project({ pose: readPose() });
		},
	};
}
