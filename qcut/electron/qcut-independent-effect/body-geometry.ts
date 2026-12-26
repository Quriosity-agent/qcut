import { bodyFrameTime } from "./body-anchor-motion.js";
import { bodyFacePlane } from "./body-face-plane.js";
import { bodySprite } from "./body-sprite.js";
import { shoulderRig } from "./body-shoulders.js";
import type { BodyPose } from "./effect-pose.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { layerGraph } from "./layer-composition.js";
import { traceEdge, neonComposite } from "./neon-edge.js";
import type { BODY_GEOMETRY } from "./body-geometry-presets.js";

type Config = {
	profile: (typeof BODY_GEOMETRY)[number];
	values: readonly (number | undefined)[];
	frameRate: number;
	width: number;
	height: number;
};

type Timing = Pick<Config, "profile" | "frameRate" | "values">;

function geometryTimeline({ profile, frameRate, values }: Timing) {
	const speed = 0.5 + 1.5 * (values[0] ?? profile.defaultValue);
	const [arrow, triangle] = profile.streams;
	const arrowEnd = arrow.strips[0].frames / arrow.fps;
	const triangleStart = arrowEnd + 0.45 - 0.5;
	const triangleEnd = triangleStart + triangle.strips[0].frames / triangle.fps;
	const at = ({ seconds }: { seconds: number }) =>
		bodyFrameTime({ seconds, frameRate }) * speed;
	return { at, arrow, triangle, arrowEnd, triangleStart, triangleEnd };
}

export function geometryFinished(settings: Timing) {
	const { at, triangleEnd } = geometryTimeline(settings);
	return ({ seconds }: { seconds: number }) => at({ seconds }) >= triangleEnd;
}

export function geometryMotion({
	profile,
	values,
	frameRate,
	width,
	height,
}: Config) {
	const { at, arrow, triangle, arrowEnd, triangleStart, triangleEnd } =
		geometryTimeline({ profile, values, frameRate });
	const size = values[1] ?? profile.secondaryDefault;
	const hue = values[2] ?? profile.extraControls[0].defaultValue;
	const shoulders = shoulderRig({
		aspect: height / width,
		reference: 0.35200002789497,
		exponent: 3.65,
	});
	let time = 0,
		first = false,
		triangleOrigin = 0,
		triangleTime = 0;
	const active = () => time > 0 && time < arrowEnd;
	const visible = () => time > triangleStart && time < triangleEnd && size > 0;
	const outline = () => time > arrowEnd - 0.7 && time < triangleEnd - 0.7;
	return {
		hue,
		size,
		visible,
		update({ seconds, pose }: { seconds: number; pose: BodyPose | null }) {
			const previous = outline();
			const playing = visible();
			time = at({ seconds });
			first = !previous && outline();
			// The controller seeks the triangle just once. Playback then advances at the atlas rate.
			if (!playing && visible())
				triangleOrigin = seconds - (time - triangleStart);
			triangleTime = Math.max(0, seconds - triangleOrigin);
			shoulders.update({ pose, active: active() });
		},
		clock: () => {
			const elapsed = time - (arrowEnd - 0.7);
			const pulse =
				first || elapsed >= 0.5
					? 1
					: Math.floor(Math.max(0, elapsed) / 0.05) % 2;
			return [pulse, pulse * 2.5, 1, Number(outline())];
		},
		arrow({ left }: { left: boolean }) {
			return [
				...shoulders.transform({
					left,
					visible: active() && (left || time > 0.45),
				}),
				hue,
			];
		},
		indices: () => [
			active()
				? Math.min(
						arrow.strips[0].frames - 1,
						Math.floor(Math.fround(time) * arrow.fps)
					)
				: 0,
			visible()
				? Math.min(
						triangle.strips[0].frames - 1,
						Math.floor(Math.fround(triangleTime) * triangle.fps)
					)
				: 0,
		],
	};
}

export function bodyGeometryGraph({
	profile,
	width,
	height,
	frameRate,
	values,
	readPose,
	readFace,
	shaders,
}: Config & {
	shaders: readonly Buffer[];
	readPose?: () => BodyPose | null;
	readFace?: () => FacePropSample | null;
}) {
	if (!readPose || !readFace)
		throw new Error("The shoulder and face captures are both required.");
	const graph = layerGraph({ width, height });
	const motion = geometryMotion({ profile, width, height, values, frameRate });
	const edge = traceEdge({
		graph,
		width,
		height,
		shaders,
		tint: () => [0.5, motion.hue],
	});
	let light = bodyFacePlane({
		graph,
		width,
		height,
		bytes: shaders[7],
		readFace,
		visible: motion.visible,
		texture: -4,
		behind: true,
		hue: motion.hue,
		placement: {
			offset: [0.142934, 1, 1],
			scale: [22 * motion.size, 18.92 * motion.size],
		},
	});
	for (const left of [false, true]) {
		light = bodySprite({
			graph,
			width,
			height,
			bytes: shaders[6],
			texture: -3,
			previous: light,
			mask: "none",
			basis: left ? undefined : [-1, 0, 0, -1],
			clock: () => motion.arrow({ left }),
		});
	}
	neonComposite({
		graph,
		bytes: shaders[5],
		inputs: { inputImageTexture: 0, _MainTex: light, ...edge },
		clock: motion.clock,
	});
	return {
		...graph,
		indices: motion.indices,
		update: ({ seconds }: { seconds: number }) =>
			motion.update({ seconds, pose: readPose() }),
	};
}
