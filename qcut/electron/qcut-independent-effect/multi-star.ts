import { z } from "zod";
import { starLight } from "./multi-star-light.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { type Options, resizeSlot } from "./multi-flat-stage.js";
import { flatTemplate, sample, option } from "./multi-flat-track.js";
const plan = flatTemplate
	.pick({ w: true, h: true, layers: true, slots: true, op: true, fr: true })
	.extend({
		assets: z.array(z.object({ id: z.string(), layers: z.unknown() })),
	});
function tunnel() {
	const vertices: number[] = [],
		indices: number[] = [];
	for (const [i, side] of [1, -1, -1, 1].entries()) {
		const index = i * 4;
		for (const y of [-1, 1])
			for (const x of [-1, 1]) {
				const u = (i === 0 || i === 2 ? -1 : 1) * x;
				vertices.push(i < 2 ? x : side, y, i < 2 ? side : x, u);
			}
		indices.push(index, index + 1, index + 2, index + 2, index + 1, index + 3);
	}
	return {
		points: Buffer.from(new Float32Array(vertices).buffer),
		indices: Buffer.from(new Uint16Array(indices).buffer),
	};
}

// The active faces surround the camera. Reverse clip depth to keep the interior when faces overlap.
const vertex = `#version 410 core
layout(location=0) in vec2 xy;
layout(location=1) in vec2 zu;
uniform vec4 qClock,qExtra;
uniform vec2 projection;
out vec2 vUv;
void main(){
 vec3 p=vec3(xy.x*500.,xy.y*2424.*1.2,zu.x*500.);
 p.xy=mat2(qClock.zw,-qClock.w,qClock.z)*p.xy;
 p.xz=mat2(qClock.xy,-qClock.y,qClock.x)*p.xz;
 p.yz=mat2(qExtra.xy,-qExtra.y,qExtra.x)*p.yz;
 float w=projection.y*1000.+2000.-p.z;
 gl_Position=vec4((p.x-18.)*projection.x,-(p.y-311.)*projection.y,20.002-w*1.0002,w);
 vUv=vec2(.5+.5*zu.y,.5+2.42399931*(-.5*xy.y+.250000954));
}`;
const tube = layerShader({
	body: `
 uniform sampler2D atlas,mask;
 void main(){
 vec2 uv=abs(mod(vUv+1.,2.)-1.);
 // The mask multiplies the source before the native alpha blend.
 float a=texture(mask,clamp(vUv,0.,1.)).a;
 pixel=vec4(texture(atlas,uv).rgb*a*a,a);
 }`,
});
export function multiStarGraph({
	data: raw,
	width,
	height,
	speed,
	textures,
	shaders = [],
	effectId,
}: Options) {
	const data = plan.parse(raw);
	if (
		effectId !== "7565817836887690559" ||
		data.slots.length !== 8 ||
		textures.length !== 10 ||
		shaders.length !== 6 ||
		!Number.isFinite(speed) ||
		speed <= 0
	)
		throw new RangeError("Invalid tunnel resources.");
	const graph = layerGraph({ width, height });
	const group = z
		.array(z.object({ ty: z.number() }).passthrough())
		.parse(data.assets.find((a) => a.id === "comp_0")?.layers);
	const rows = flatTemplate.shape.layers.parse(
		group.filter((layer) => layer.ty === 3)
	);
	if (rows.length !== 6) throw new Error("Missing tunnel motion.");

	const frame = ({ seconds }: { seconds: number }) =>
		Math.min(data.op - 1, (Math.round(seconds * 1e6) * speed * data.fr) / 1e6);
	if (
		![width, height, ...textures.flatMap((t) => [t.width, t.height])].every(
			(n) => Number.isSafeInteger(n) && n > 0
		)
	)
		throw new RangeError("Invalid tunnel size.");
	const rotate = option({ layer: data.layers[1], name: "rotateY" });
	const square = { width: 1000, height: 1000 };
	const tall = { width: 1000, height: 2000 };
	const half = { width: 500, height: 500 };
	const input = {
		...half,
		graph,
		data: { ...data, assets: [] },
		frame,
		shaders,
		textures,
	};
	const slots = Array.from({ length: 8 }, (_, i) =>
		resizeSlot({ scene: input, src: -1 - i })
	);
	const atlas = graph.stage({
		...tall,
		inputs: Object.fromEntries(slots.map((image, i) => ["s" + i, image])),
		uniforms: {},
		clock: (f) => {
			const t = frame(f);
			return rows
				.filter((r) => r.ip <= t && r.op > t)
				.map((r) => 2000 + sample({ value: r.ks.p, frame: t })[1]);
		},
		source: layerShader({
			body: `
 ${slots.map((_, i) => "uniform sampler2D s" + i + ";").join("\n")}
 void main(){
 // Snap only the raster coverage to the subpixel grid, preserving the original UVs.
 float offset=gl_FragCoord.y < roundEven(qClock.y*256.)/256.?qClock.x:qClock.y;
 float row=floor((gl_FragCoord.y-roundEven(offset*256.)/256.)/500.);
 float y=offset+row*500.;
 int n=int(row)*2+int(gl_FragCoord.x>=500.);
 vec2 p=vec2(mod(gl_FragCoord.x,500.),gl_FragCoord.y-y)/vec2(500.,470.);
 pixel=vec4(0.,0.,0.,1.);
 if(gl_FragCoord.y>=roundEven(y*256.)/256.+470.)return;
 ${slots.map((_, i) => "if(n==" + i + ")pixel=texture(s" + i + ",p);").join("\n")}
 }
 `,
		}),
	});
	const focal = 1 / Math.tan((50 * Math.PI) / 180);
	const shape = flatTemplate.shape.layers.parse(
		data.assets.find((a) => a.id === "comp_1")?.layers
	)[0];
	if (!shape) throw new Error("Missing tunnel light.");
	const illuminated = starLight({ graph, shaders, shape, frame, atlas });
	const surface = graph.stage({
		...tall,
		inputs: { atlas: illuminated, mask: -10 },
		geometry: tunnel(),
		vertex,
		source: tube,
		depthClear: "transparent-replace",
		uniforms: { projection: [2 * focal, focal] },
		clock: (f) => {
			const rad = Math.PI / 180;
			const y = sample({ value: rotate, frame: frame(f) })[0] * rad;
			return [
				Math.cos(y),
				Math.sin(y),
				Math.cos(rad),
				Math.sin(rad),
				Math.cos(75 * rad),
				Math.sin(75 * rad),
			];
		},
	});
	const scene = graph.stage({
		...square,
		inputs: { surface, shade: -9 },
		uniforms: {},
		source: layerShader({
			body: `
 uniform sampler2D surface,shade;
 void main(){
 vec3 c=texture(surface,vec2(vUv.x,.25+vUv.y*.5)).rgb;
 pixel=vec4(c*(1.-texture(shade,vUv).a*.75),1.);
 }
 `,
		}),
	});
	graph.stage({
		inputs: { scene },
		uniforms: {
			zoom: [width / Math.max(width, height), height / Math.max(width, height)],
		},
		source: layerShader({
			body: `
 uniform sampler2D scene;uniform vec2 zoom;
 void main(){pixel=texture(scene,(vec2(vUv.x,1.-vUv.y)-.5)*zoom+.5);}
 `,
		}),
	});
	return graph;
}
