import type { layerAnimation } from "./layer-animation.js";
import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { orbitLens, orbitTransform } from "./layer-orbit.js";
import { fragment } from "./seek-graph.js";

interface Sample {
	time: number;
	release: number;
}
interface ZoomPlan {
	read: ReturnType<typeof layerAnimation>;
	width: number;
	height: number;
	strength: number;
	at: (frame: FrameTime) => Sample;
}

function zoomLens({ width, height }: Pick<ZoomPlan, "width" | "height">) {
	return orbitLens({ width, height, fovX: Math.fround(39.6) });
}

export function zoomView({ read, width, height, strength, at }: ZoomPlan) {
	const { aspect, depth } = zoomLens({ width, height });
	const round = Math.fround;
	const ratio = round(aspect);
	const get = ({ key }: { key: string }) =>
		read({ name: "lumi_motion_blur_3d_62-effect0#" + key + "#number" });
	const shutter = get({ key: "vIntensity" });
	function pair({ name }: { name: string }) {
		const start = get({ key: "ae_pre_" + name });
		const end = get({ key: name });
		return (t: Sample) => {
			const a = Math.fround(start(t));
			const b = Math.fround(end(t));
			// The native vector operations round each scaled endpoint before summing.
			return (w: number) =>
				round(round(a * round(1 - w)) + round(b * round(w)));
		};
	}
	const left = pair({ name: "position_x" });
	const top = pair({ name: "position_y" });
	const size = pair({ name: "scale_x" });
	const pan = pair({ name: "rotation_y" });
	const tilt = pair({ name: "rotation_z" });
	return (frame: FrameTime) => {
		const t = at(frame);
		const intensity = strength * t.release;
		const x = left(t),
			y = top(t),
			scale = size(t),
			yaw = pan(t),
			roll = tilt(t),
			amount = shutter(t);
		const views = new Float32Array(96);
		// The six poses span the shutter, extrapolating past the current keyframe.
		for (let i = 0; i <= 5; i++) {
			const w = 0.75 + (amount * i) / 5;
			const k = round(1 + intensity * (scale(w) - 1));
			const [, , ca, sa] = orbitTransform({ angle: yaw(w), scale: 100 });
			const [, , cb, sb] = orbitTransform({ angle: roll(w), scale: 100 });
			// The aspect ratio belongs to the child transform, after the parent's scale.
			const xColumn = (v: number) => round(round(v) * k) * ratio;
			const tx = ((x(w) - 540) * intensity * aspect) / 540;
			const ty = ((540 - y(w)) * intensity) / 540;
			views.set(
				[
					xColumn(ca * cb),
					xColumn(sb),
					xColumn(-sa * cb),
					0,
					round(-ca * sb) * k,
					cb * k,
					round(sa * sb) * k,
					0,
					sa,
					0,
					ca,
					0,
					tx,
					ty,
					-depth,
					1,
				],
				i * 16
			);
		}
		return views;
	};
}

export function zoomCamera({
	bytes,
	graph,
	layer,
	...lens
}: ZoomPlan & { bytes: Buffer; graph: LayerGraph; layer: number }) {
	const { rayScale } = zoomLens(lens);
	// Metal combines the signed columns before scaling, then normalizes the ray with fused products.
	// Rounding either step differently exposes the shared diagonal at the end of the zoom.
	const source = fragment({ bytes })
		.replaceAll(
			/mvM \* vec4\((-?10\.0),(-?10\.0),0\.0,1\.0\)/g,
			"((mvM[0]*sign($1)+mvM[1]*sign($2))*10.+mvM[3])"
		)
		.replace(
			"normalize(dir)",
			"dir*inversesqrt(fma(dir.z,dir.z,fma(dir.y,dir.y,dir.x*dir.x)))"
		)
		.replace(/uniform mat4 mvMat([0-5]);/g, "\n#define mvMat$1 viewAt($1)\n")
		.replace(/uniform mat4 pMat([0-5]);/g, "\n#define pMat$1 projection\n")
		.replace(
			"#define mvMat0",
			`uniform vec3 rayScale;
 uniform vec4 qViews[24];
 mat4 viewAt(int i){int n=i*4;return mat4(qViews[n],qViews[n+1],qViews[n+2],qViews[n+3]);}
 #define projection mat4(rayScale.x,0.,0.,0.,0.,rayScale.y,0.,0.,0.,0.,0.,0.,0.,0.,-1.,rayScale.z)
 #define mvMat0`
		);
	if (
		!source.includes("mvMat5 viewAt(5)") ||
		!source.includes("pMat5 projection") ||
		!source.includes("uniform vec4 qViews[24]")
	) {
		throw new Error("Invalid zoom projection material.");
	}
	return graph.stage({
		source,
		inputs: { inputTex: layer },
		uniforms: { rayScale, alpha: 1, mirrorEdge: 1, samples: 33 },
		samples: [{ name: "qViews", width: 4, count: 24, sample: zoomView(lens) }],
	});
}
