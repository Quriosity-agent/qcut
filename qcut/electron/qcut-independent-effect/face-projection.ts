import type { faceWarpLayer } from "./face-warp.js";
import { silhouetteBounds, trackedSilhouette } from "./portrait-bounds.js";
import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { seekSeconds } from "./effect-clock.js";
import { landmarkRectangle } from "./face-rectangle.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import type { FacePropSample } from "./face-prop-transform.js";
import type { FACE_PROJECTIONS } from "./face-projection-presets.js";

interface ProjectionOptions {
	deformation?: ReturnType<typeof faceWarpLayer>;
	profile: (typeof FACE_PROJECTIONS)[number];
	width: number;
	height: number;
	frameRate: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	readMask: () => SkinMaskFrame;
	readFace?: () => FacePropSample | null;
}

export function panoramaMotion({
	width,
	height,
	rotate,
	color,
	speed,
	intensity,
}: {
	width: number;
	height: number;
	rotate: number;
	color: number;
	speed: number;
	intensity: number;
}) {
	let x = 0.5,
		y = 0.5;
	const rate = 1.5 + speed * 0.5;
	return ({
		sample,
		seconds,
	}: {
		sample: FacePropSample | null;
		seconds: number;
	}) => {
		if (sample) {
			const r = landmarkRectangle({ sample, width, height, compact: true });
			x = x * 0.9 + (r.x + r.width * 0.5) * 0.1;
			y = y * 0.9 + (r.y + r.height * 0.5) * 0.1;
		}
		const u =
			Math.min(1, Math.max(0, (seekSeconds({ seconds }) * rate) / 1.5)) ** 0.9;
		const progress = u * u * (3 - 2 * u);
		const blend = Math.max(0, (progress - 0.2) / 0.8);
		const turn = blend * 2 * Math.PI;
		return [
			Math.max(0.01, progress),
			Math.PI * 1.5 + (rotate - x) * turn,
			Math.PI * 0.5 + (color - 0.5) * turn,
			y,
			blend * 0.8,
			progress,
			blend * intensity,
		];
	};
}

export function projectionGraph(options: ProjectionOptions) {
	const { profile, width, height, values, shaders, readFace } = options;
	if (profile.layout === "planet") {
		if (!options.deformation)
			throw new Error("Missing projection deformation.");
		const { graph, output } = options.deformation;
		const size = values[0] ?? profile.defaultValue;
		const rotation = values[1] ?? profile.secondaryDefault;
		const blur = values[2] ?? profile.extraControls[0].defaultValue;
		const follow = planetMotion({ width, height });
		let frame: number[] = [];
		graph.stage({
			source: fragment({
				bytes: shaders[0],
				replace: {
					faceYMid: "qClock.x",
					mattingRect_x: "qClock.y",
					mattingRect_width: "qClock.z",
					headSize: "qClock.w",
					mattingRect_y: "qExtra.x",
					mattingRect_height: "qExtra.y",
				},
			}),
			inputs: { inputImageTexture: output },
			uniforms: {
				u_angle: rotation - 0.5,
				u_smooth: 0.001 + 0.099 * blur,
				u_size: 0.7 + size * 3.3,
				u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			},
			clock: () => frame,
		});
		return {
			...graph,
			indices: () => [],
			update() {
				frame = follow({
					sample: readFace?.() ?? null,
					mask: options.readMask(),
				});
			},
		};
	}
	const rotate = values[0] ?? profile.defaultValue;
	const color = values[1] ?? profile.secondaryDefault;
	const speed = values[2] ?? profile.extraControls[0].defaultValue;
	const range = values[3] ?? profile.extraControls[1].defaultValue;
	const intensity = values[4] ?? profile.extraControls[2].defaultValue;
	const next = panoramaMotion({
		width,
		height,
		rotate,
		color,
		speed,
		intensity,
	});
	let frame: number[] = [];
	const graph = layerGraph({ width, height });
	const params = [width, height, 1 + 1 / width, 1 + 1 / height];
	const spherical = graph.stage({
		source: fragment({
			bytes: shaders[0],
			replace: {
				progress: "qClock.x",
				rotX: "qClock.y",
				rotZ: "qClock.z",
				FaceY: "qClock.w",
				defY: "qExtra.x",
				trueProgress: "qExtra.y",
			},
		}),
		inputs: { u_oriTex: 0 },
		uniforms: { range, zoom: 5, rotY: 0, u_ScreenParams: params },
		clock: () => frame,
	});
	const prism = graph.stage({
		source: fragment({ bytes: shaders[1], replace: { progress: "qClock.x" } }),
		inputs: { u_inputTexture: spherical },
		uniforms: {
			u_ScreenParams: params,
			u_center: [0.5, 0.5],
			u_scaleEnd: 0.98,
			u_scaleStart: 1.134,
			u_angleEnd: Math.PI / 900,
			u_angleStart: -Math.PI / 900,
			u_smoothness: 0.7,
			u_offsetStart: [0.5, 0.5],
			u_offsetEnd: [0.5, 0.5],
			u_colorStart: [1, 0, 0],
			u_colorMid: [0, 1, 0],
			u_colorEnd: [0, 0, 1],
			u_weight: 1,
			u_fallOff: 0,
		},
		clock: () => [frame[6]],
	});
	graph.blend({ background: 0, foreground: prism });
	return {
		...graph,
		indices: () => [],
		update({ seconds }: { seconds: number }) {
			frame = next({ sample: readFace?.() ?? null, seconds });
		},
	};
}

export function planetMotion({
	width,
	height,
}: Pick<ProjectionOptions, "width" | "height">) {
	const track = trackedSilhouette();
	let first = true,
		y = 0.5;
	return ({
		sample,
		mask,
	}: {
		sample: FacePropSample | null;
		mask: SkinMaskFrame;
	}) => {
		const rect = track({ rect: silhouetteBounds(mask) });
		if (sample) {
			const r = landmarkRectangle({ sample, width, height, compact: true });
			const v = r.y + r.height * 0.6;
			if (r.width > 0.001 && r.height > 0.001)
				y = first ? v : y * 0.9 + v * 0.1;
		}
		first = false;
		return rect
			? [y, rect.x, rect.width, 0.4, rect.y, rect.height]
			: [y, 0, 1, 1, 0, 0];
	};
}
