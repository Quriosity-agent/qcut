import type { BodyPose } from "./effect-pose.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

export function cloneAnchor({ pose }: { pose: BodyPose | null }) {
	if (!pose) return;
	for (const joints of [[10, 13], [9, 12], [8, 11], [1]]) {
		let x = 0,
			y = 0,
			n = 0;
		for (const i of joints) {
			const p = pose.points[i];
			if (!p.valid || p.x <= 0 || p.x >= 1 || p.y <= 0 || p.y >= 1) continue;
			x += p.x;
			y += p.y;
			n++;
		}
		if (n) return { x: x / n, y: y / n };
	}
}

export function cloneMotion({
	values,
}: {
	values: readonly (number | undefined)[];
}) {
	const [shape = 0.2, speed = 0.5, count = 1, alpha = 1, angle = 0] = values;
	const ramp = 1 / (0.5 + speed * 7.5);
	const distance = 0.05 + 0.45 * shape;
	const dx = Math.cos(angle * 2 * Math.PI) * distance;
	const dy = Math.sin(angle * 2 * Math.PI) * distance;
	return {
		count: Math.floor(3 + 2.99 * count),
		alpha,
		transform({
			pose,
			seconds,
			duration,
		}: {
			pose: BodyPose | null;
			seconds: number;
			duration: number;
		}) {
			const point = cloneAnchor({ pose });
			if (!point) return [-1, -1, 0, 0];
			const phase =
				duration < 2 * ramp
					? 1
					: Math.max(
							0,
							Math.min(1, seconds / ramp, (duration - seconds) / ramp)
						);
			return [point.x, point.y, phase * dx, phase * dy];
		},
	};
}

export function bodyCloneGraph({
	values,
	width,
	height,
	shaders,
	readPose,
}: {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	readPose?: () => BodyPose | null;
}) {
	if (!readPose) throw new Error("Missing skeleton worker.");
	const graph = layerGraph({ width, height });
	const motion = cloneMotion({ values });
	const cutout = graph.stage({
		source: fragment({ bytes: shaders[0] }),
		inputs: { u_base: 0, u_mask: -1 },
		uniforms: {},
	});
	let transform = [-1, -1, 0, 0];
	graph.stage({
		source: layerShader({
			body: `
 uniform sampler2D image,subject;
 uniform int count;
 uniform float opacity;
 void main(){
  vec4 c=texture(image,vUv);
  if(qClock.x>0.){
   const float offset[5]=float[5](0.,-1.,1.,-2.,2.);
   for(int i=count-1;i>=0;--i){
    float n=offset[i];
    float scale=pow(.98,abs(n));
    vec2 start=qClock.xy*(1.-scale)+qClock.zw*n;
    // Metal snaps coverage to an eight-bit subpixel grid and includes the top and left edges.
    vec2 units=vec2(textureSize(subject,0))*256.;
    vec2 lo=roundEven(start*units),hi=roundEven((start+scale)*units);
    vec2 xy=gl_FragCoord.xy*256.;
    if(xy.x<lo.x||xy.x>=hi.x||xy.y<=lo.y||xy.y>hi.y)continue;
    vec2 p=qClock.xy+(vUv-qClock.xy-qClock.zw*n)/scale;
    vec4 fg=texture(subject,clamp(p,vec2(0.),vec2(1.)))*(i==0?1.:opacity);
    c=roundEven((c*(1.-fg.a)+fg)*255.)/255.;
   }
  }
  pixel=c;
 }`,
		}),
		inputs: { image: 0, subject: cutout },
		uniforms: { count: motion.count, opacity: motion.alpha },
		clock: () => transform,
	});
	return {
		...graph,
		indices: () => [],
		update({ seconds, duration }: { seconds: number; duration: number }) {
			transform = motion.transform({ pose: readPose(), seconds, duration });
		},
	};
}
