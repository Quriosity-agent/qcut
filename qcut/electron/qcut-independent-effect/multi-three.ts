import { calendarPanels } from "./multi-three-calendar.js";
import { cardBackground, softenRotation } from "./multi-three-finish.js";
import { parseThree, poseChannels, sampleThree } from "./multi-three-data.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import {
	threeProjection,
	compositionSize,
	type Size,
} from "./multi-three-projection.js";

interface Settings extends Size {
	data: unknown;
	speed: number;
	effectId: string;
	textures: readonly Size[];
}
const sphereId = "7548426771805343003";
const roundedId = "7637092312371187006";
const pagesId = "7629238590526147865";
const cardsId = "7545695536360246579";
const suspendedId = "7647033239089024280";
const rotationId = "7589179163861339455";
const calendarId = "7589171366734138660";
const supported = new Set([
	sphereId,
	roundedId,
	pagesId,
	cardsId,
	calendarId,
	rotationId,
	suspendedId,
]);
function mesh({ count }: { count: number }) {
	const points = Buffer.alloc(count * 4 * 16),
		indices = Buffer.alloc(count * 6 * 2);
	for (let panel = 0; panel < count; panel++) {
		for (let j = 0; j < 4; j++) {
			const offset = 16 * (panel * 4 + j);
			points.writeFloatLE(j % 2, offset);
			points.writeFloatLE(j >> 1, offset + 4);
		}
		for (const [j, id] of [0, 1, 2, 2, 1, 3].entries())
			indices.writeUInt16LE(panel * 4 + id, 2 * (panel * 6 + j));
	}
	return { points, indices };
}
function panelShaders({ count, slots }: { count: number; slots: number }) {
	const map = Array.from({ length: slots }, (_, j) => "panel" + j);
	const vertex = `#version 410 core
 layout(location=0) in vec2 uv;
 uniform vec4 poses[${count * 3}];
 uniform vec2 focalScale;
 out vec2 coord;
 flat out int id;
 flat out float radius;
 void main(){
 int k=(gl_VertexID/4)*3;
 vec4 offset=poses[k];
 vec3 pos=offset.xyz+poses[k+1].xyz*uv.x+poses[k+2].xyz*uv.y;
 gl_Position=vec4(pos.xy*focalScale,0.,pos.z);
 coord=uv;
 id=int(offset.w);
 radius=poses[k+1].w;
 }`;
	const source = `#version 410 core
 uniform sampler2D ${map.join(",")};
 in vec2 coord;
 flat in int id;
 flat in float radius;
 out vec4 pixel;
 uniform vec2 size;
 void main(){
 if(radius>0.){
 vec2 corner=max(abs(coord-.5)*size-size*.5+radius,vec2(0));
 if(dot(corner,corner)>radius*radius)discard;
 }
 ${map.map((name, j) => `if(id==${j})pixel=texture(${name},coord);`).join("else ")}
 else discard;
 if(pixel.a<=0.)discard;
 }`;
	return { vertex, source };
}
const fit = layerShader({
	body: `
uniform sampler2D image;
uniform vec2 span;
void main(){
vec2 uv=(vUv-.5)/span+.5;
pixel=any(lessThan(uv,vec2(0)))||any(greaterThanEqual(uv,vec2(1)))?vec4(0):texture(image,uv);
}`,
});
function validSize({ width, height }: Size) {
	return (
		Number.isInteger(width) &&
		Number.isInteger(height) &&
		Math.min(width, height) > 0 &&
		Math.max(width, height) <= 4096
	);
}
export function multiThreeGraph({
	width,
	height,
	textures,
	data,
	speed,
	effectId,
}: Settings) {
	if (!supported.has(effectId)) throw new Error("Unknown 3D composition.");
	if (
		!validSize({ width, height }) ||
		!textures.every(validSize) ||
		!Number.isFinite(speed) ||
		speed < 0.25 ||
		speed > 4
	)
		throw new RangeError("Invalid 3D composition parameters.");
	const scene = parseThree({ data });
	if (textures.length !== scene.slots.length)
		throw new Error("Invalid composition texture count.");
	const canvas = compositionSize({ scene, width, height });
	const floating = effectId === suspendedId;
	const sphere = effectId === sphereId,
		cards = effectId === cardsId,
		calendar = effectId === calendarId;
	const graph = layerGraph({ width, height });
	const { count, sample, dimensions, origin, focal } = threeProjection({
		scene,
		canvas,
		sphere,
		cards,
	});
	const frameAt = ({ seconds }: { seconds: number }) => {
		// Some templates hold the final tick even while the input videos advance.
		const elapsed = (Math.round(seconds * 1e6) / 1e6) * speed * scene.fr;
		if (!Number.isFinite(elapsed) || elapsed < 0)
			throw new RangeError("Invalid composition clock.");
		const span = scene.op - scene.ip - 1;
		return (
			scene.ip +
			(scene.timeAdaptMode === "loop"
				? elapsed % span
				: Math.min(elapsed, span))
		);
	};
	const layers = textures.map(({ width: w, height: h }, i) => {
		const box = dimensions[i];
		const scale = calendar
			? Math.max(box.width / w, box.height / h)
			: Math.min(box.width / w, box.height / h);
		const fitted = graph.stage({
			...box,
			source: fit,
			inputs: { image: -1 - i },
			uniforms: { span: [(scale * w) / box.width, (scale * h) / box.height] },
		});
		if (!floating) return fitted;
		return graph.stage({
			...box,
			source: layerShader({
				body: `
 uniform sampler2D image;
 uniform vec2 panelSize;
 void main(){
 vec2 uv=(vUv-.5)/.94815+.5;
 vec4 color=texture(image,uv);
 vec2 inset=(.5-abs(uv-.5))*panelSize;
 if(min(inset.x,inset.y)<0.){pixel=vec4(0);return;}
 vec2 slopes=(1.-smoothstep(vec2(4.),vec2(22.),inset))*sign(.5-uv);
 float intensity=dot(slopes,vec2(.533,.82))/max(1.,length(slopes));
 color.rgb=mix(color.rgb,vec3(color.a),.25*max(intensity,0.));
 color.rgb*=1.+.92*min(intensity,0.);
 pixel=color;
 }`,
			}),
			inputs: { image: fitted },
			uniforms: {
				panelSize: [canvas.width * 0.94815, canvas.height * 0.94815],
			},
		});
	});
	let overlay = calendar
		? calendarPanels({ graph, canvas, scene, layers, frameAt })
		: graph.stage({
				...canvas,
				...panelShaders({ count, slots: layers.length }),
				inputs: Object.fromEntries(
					layers.map((value, i) => ["panel" + i, value])
				),
				geometry: mesh({ count }),
				depthClear: "transparent-replace",
				uniforms: {
					size: [canvas.width, canvas.height],
					focalScale: [(2 * focal) / canvas.width, (2 * focal) / canvas.height],
				},
				samples: [
					{
						name: "poses",
						width: 4,
						count: count * 3,
						sample: (f) => {
							const poses = sample({ frame: frameAt(f) });
							// Inactive panels stay degenerate in the fixed-size vertex batch.
							const packet = new Float32Array(count * 12);
							for (const [
								j,
								{ slot, top, u, v, rounding },
							] of poses.entries()) {
								packet.set(
									[
										top[0] - origin[0],
										top[1] - origin[1],
										top[2] - origin[2],
										slot,
										...u,
										rounding,
										...v,
										0,
									],
									12 * j
								);
							}
							return packet;
						},
					},
				],
			});
	if (effectId === rotationId)
		overlay = softenRotation({ graph, layer: overlay, canvas });
	if (cards) {
		const blurred = cardBackground({ graph, layer: layers[0], canvas });
		overlay = graph.stage({
			...canvas,
			inputs: { blurred, layer: overlay },
			uniforms: {},
			source: layerShader({
				body: `
 uniform sampler2D blurred,layer;
 void main(){
 vec4 fg=texture(layer,vUv);
 pixel=fg+texture(blurred,vUv)*(1.-fg.a);
 }`,
			}),
		});
	}
	if (floating) {
		const shadow = poseChannels({
			value: scene.layers.find((l) => l.ty === 1)?.ks,
		}).o;
		if (!shadow) throw new Error("Missing shadow opacity.");
		overlay = graph.stage({
			...canvas,
			inputs: { layer: overlay },
			uniforms: { size: [canvas.width, canvas.height] },
			clock: (f) => [
				sampleThree({ property: shadow, frame: frameAt(f) }) / 100,
			],
			source: layerShader({
				body: `
 uniform sampler2D layer;
 uniform vec2 size;
 void main(){
 vec2 q=(vUv-.5)*size/1422.222;
 float y=(q.y*1056.222-313.776)/(.1258+q.y*.50456);
 float x=(q.x*(1056.222-y*.50456)-17.255)/.52;
 vec2 local=vec2(x,y)+.5*size-512.;
 float expansion=169.23*qClock.x-145.08;
 vec2 sigma=vec2(171.,108.)+vec2(.45,.21)*(expansion+74.);
 vec2 delta=local/sigma;
 float alpha=exp(-.42*dot(delta,delta)-.029*dot(delta,delta)*dot(delta,delta))*(.558+.61*qClock.x);
 vec4 fg=texture(layer,vUv);
 pixel=fg+vec4(0,0,0,qClock.x*alpha)*(1.-fg.a);
 }`,
			}),
		});
	}
	// The final resolve preserves the fitted axis including the fractional aspect rounding.
	const ratio = (canvas.width * height) / (width * canvas.height);
	const span = canvas.height === scene.h ? [ratio, 1] : [1, 1 / ratio];
	graph.stage({
		source: layerShader({
			body: `
 uniform sampler2D overlay,base;
 uniform vec2 span;
 void main(){
 vec2 uv=(vec2(vUv.x,1.-vUv.y)-.5)/span+.5;
 vec4 fg=texture(overlay,uv);
 pixel=fg+texture(base,vUv)*(1.-fg.a);
 }`,
		}),
		inputs: { overlay, base: 0 },
		uniforms: { span },
	});
	return graph;
}
