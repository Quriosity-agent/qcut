import {
	layerShader,
	type LayerGraph,
	type FrameTime,
} from "./layer-composition.js";
import {
	readChannel,
	sampleThree,
	type ThreeScene,
	poseChannels,
} from "./multi-three-data.js";
import type { Size } from "./multi-three-projection.js";
interface Calendar {
	graph: LayerGraph;
	canvas: Size;
	scene: ThreeScene;
	layers: number[];
	frameAt: (f: FrameTime) => number;
}
// The radial pass uses an adaptive ray length and a mirrored texture border.
const streak = layerShader({
	body: `
 uniform sampler2D image;
 void main(){
 vec2 ray=(vUv-.5)*qClock.x;
 vec4 sum=texture(image,vUv);
 float count=min(128.,21.+144.*length(ray));
 if(abs(qClock.x)<1.e-6){pixel=sum;return;}
 vec2 noise=fract(vec2(vUv.x,1.-vUv.y)*13.517);
 noise+=dot(noise,noise.yx+22.541);
 float jitter=fract((noise.x+noise.y)*noise.y)-.5;
 for(int j=1;j<=int(count);j++){
 vec2 p=vUv-ray*((float(j)-jitter)/count);
 sum+=texture(image,1.-abs(mod(p,2.)-1.));
 }
 pixel=sum/(floor(count)+1.);
 }`,
});
const pages = layerShader({
	body: `
 uniform sampler2D behind,sheet;
 uniform vec2 anchor;
 uniform float radius;
 bool inside(vec2 uv){return all(greaterThanEqual(uv,vec2(0)))&&all(lessThanEqual(uv,vec2(1)));}
 void main(){
 pixel=texture(behind,vUv);
 vec2 p=(vUv-anchor)/qClock.w;
 if(!inside(p))return;
 vec2 corner=vec2(qClock.z);
 vec2 dir=1.-2.*corner;
 vec2 ray=max(dir*(qClock.xy-corner),vec2(.001))*dir;
 vec2 normal=normalize(ray);
 float reach=length(ray);
 float arc=1.570796327*radius;
 float edge=min(reach,reach*.5+arc);
 float distance=edge-dot(p-(qClock.xy-ray),normal);
 if(distance>radius)return;
 // Unroll the visible arc and reflect the lifted sheet across the fold.
 float bend=radius*asin(clamp(distance/radius,0.,1.));
 vec2 back=p+normal*(max(0.,distance)-bend);
 vec2 front=back+normal*(2.*(min(0.,distance)+bend-arc));
 if(inside(front))pixel=texture(sheet,front);
 else if(inside(back))pixel=texture(sheet,back);
 }`,
});
export function calendarPanels({
	graph,
	canvas,
	scene,
	layers,
	frameAt,
}: Calendar) {
	const main = scene.layers.find((l) => l.ty === 0 && l.ddd === 1);
	const amount = readChannel({
		value: main?.ef?.[0].ef.find((x) => x.nm === "amount")?.v,
	});
	const position = poseChannels({ value: main?.ks }).p;
	if ("s" in position) throw new Error("Unsupported calendar position.");
	const focal = scene.layers.find((l) => l.ty === 13)?.pe?.k;
	if (!focal) throw new Error("Missing calendar camera.");
	const blurred = graph.stage({
		...canvas,
		inputs: { image: layers[0] },
		uniforms: {},
		source: streak,
		clock: (f) => [sampleThree({ property: amount, frame: frameAt(f) }) / 200],
	});
	let bottom = graph.stage({
		...canvas,
		inputs: { image: blurred },
		uniforms: {},
		clock: (f) => [
			1 +
				sampleThree({ property: position, axis: 2, frame: frameAt(f) }) / focal,
		],
		source: layerShader({
			body: `
 uniform sampler2D image;
 void main(){pixel=texture(image,(vUv-.5)*qClock.x+.5);}
 `,
		}),
	});
	for (const slot of [2, 1]) {
		const comp = scene.assets.find((a) =>
			a.layers?.some((l) => l.refId === scene.slots[slot].asset_id)
		);
		if (!comp) throw new Error("Missing page input.");
		const layer = scene.assets.find((a) =>
			a.layers?.some((l) => l.refId === comp.id)
		)?.layers?.[0];
		const channel = readChannel({
			value: layer?.ef?.[0].ef.find((p) => p.nm === "inFoldPosition")?.v,
		});
		const corner = slot === 2 ? 0 : 1;
		const scale = 0.8;
		const anchor = [scene.w / canvas.width, scene.h / canvas.height].map(
			(r) => (1 - scale) * (0.5 + r * (0.5 - corner))
		);
		bottom = graph.stage({
			...canvas,
			inputs: { behind: bottom, sheet: layers[slot] },
			uniforms: { anchor, radius: 0.1 },
			source: pages,
			clock: (f) => {
				const frame = frameAt(f);
				return [
					sampleThree({ property: channel, frame }) / scene.w,
					sampleThree({ property: channel, frame, axis: 1 }) / scene.h,
					corner,
					scale,
				];
			},
		});
	}
	return bottom;
}
