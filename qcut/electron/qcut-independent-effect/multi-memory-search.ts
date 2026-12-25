import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import {
	aeTick,
	effectValue,
	memoryTrack,
	record,
	rows,
	numberValue,
	type MemorySettings,
} from "./multi-memory-tracks.js";

const wash = layerShader({
	body: `
uniform sampler2D plate;
uniform vec2 stride;
void main(){
 vec3 c=pow(texture(plate,vUv).rgb,vec3(2.2));
 float weight=1.;
 for(int j=1;j<=70;j++){
  float u=float(j);
  float w=exp(-.5*u*u/(28.*28.));
  for(int k=-1;k<=1;k+=2){
   vec2 p=vUv+stride*(u*float(k));
   if(any(lessThan(p,vec2(0)))||any(greaterThan(p,vec2(1))))continue;
   c+=w*pow(texture(plate,p).rgb,vec3(2.2));
   weight+=w;
  }
 }
 pixel=vec4(pow(c/weight,vec3(1./2.2)),1.);
}`,
});
const cards = layerShader({
	body: `
uniform vec2 canvas,trim;
uniform vec4 pose[9];
uniform float focal;
${Array.from({ length: 9 }, (_, i) => "uniform sampler2D image" + i + ";").join("\n")}
float rounded(vec2 edge,float radius) {
 return smoothstep(-.1,0.,radius-length(max(edge+radius,vec2(0.))));
}
float coverage(vec2 edge,float r){
 if(any(lessThan(edge,vec2(-r))))return 1.;
 vec2 q=edge-.5,f=fract(q),p=floor(q)+.5;
 float a=rounded(p,r),b=rounded(p+vec2(1.,0.),r);
 float c=rounded(p+vec2(0.,1.),r),d=rounded(p+1.,r);
 return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
vec4 card(sampler2D surface,vec4 p){
 vec2 q=(vUv-.5)*canvas;
 float co=cos(p.z),si=sin(p.z);
 float y=(q.y*(focal+p.y)-focal*p.x)/(focal*co-q.y*si);
 float k=1.+(p.y+y*si)/focal;
 vec2 delta=vec2(k*q.x,y);
 vec2 edge=abs(delta)-.5*canvas;
 if(k<=.001||any(greaterThan(edge,vec2(0.))))return vec4(0.);
 float a=coverage(edge,p.w);
 vec4 color=texture(surface,.5+trim*delta/canvas);
 return a*color;
}
void main(){
 vec4 c=vec4(0.);
 ${Array.from({ length: 9 }, (_, i) => "if(c.a<1.)c+=card(image" + i + ",pose[" + i + "])*(1.-c.a);").join("\n")}
 pixel=c;
}`,
});
const rays = layerShader({
	body: `
uniform sampler2D stack;
float noise(vec2 uv){
 vec2 p=fract(uv*13.517);
 p+=dot(p,p.yx+22.541);
 return fract((p.x+p.y)*p.y);
}
void main(){
 vec4 c=texture(stack,vUv);
 vec2 ray=(vUv-vec2(.5,.666008))*qClock.x;
 float count=13.+72.*length(ray);
 float n=0.;
 vec2 delta=ray/count;
 vec2 start=vUv+delta*(noise(vec2(vUv.x,1.-vUv.y))-.5);
 for(int j=1;j<=17;j++){
  if(float(j)>count)break;
  vec2 p=start-delta*float(j);
  n++;
  if(all(greaterThanEqual(p,vec2(0)))&&all(lessThanEqual(p,vec2(1))))c+=texture(stack,p);
 }
 pixel=c/(n+1.);
}`,
});
const fringe = layerShader({
	body: `
uniform sampler2D stack,backdrop;
void main(){
 vec2 offset=vUv*(1.-vUv)*qClock.xy*vec2(1.,-1.);
 vec4 red=texture(stack,vUv+offset);
 vec4 green=texture(stack,vUv);
 vec4 blue=texture(stack,vUv-offset);
 float opacity=roundEven((red.a+green.a+blue.a)*85.)/255.;
 pixel=vec4(vec3(red.r,green.g,blue.b)+(1.-opacity)*texture(backdrop,vUv).rgb,1.);
}`,
});

function poseTrack(layer: Record<string, unknown>) {
	const ks = record(layer.ks);
	const position = memoryTrack({ property: ks.p });
	const angle = memoryTrack({ property: ks.or, angle: true });
	const radius = effectValue({ layer, name: "radius" });
	return ({ t, parent }: { t: number; parent: number[] }) => {
		const [, y, z] = position(t);
		return [
			y + parent[1] - 500,
			z + parent[2],
			(angle(t)[0] * Math.PI) / 180,
			(radius(t)[0] * 1000) / 512,
		];
	};
}
export function searchGraph(settings: MemorySettings) {
	const { width, height, speed, data, textures } = settings;
	const doc = record(data),
		assets = rows(doc.assets);
	const stack = rows(assets.find((v) => v.id === "comp_1")?.layers);
	const filter = rows(assets.find((v) => v.id === "comp_0")?.layers)[0];
	const blur = effectValue({ layer: filter, name: "amount" });
	const x = effectValue({ layer: filter, name: "offsetX", index: 1 });
	const y = effectValue({ layer: filter, name: "offsetY", index: 1 });
	const focal = numberValue(record(stack[0].pe).k);
	const parent = memoryTrack({ property: record(stack[1].ks).p });
	const poses = stack.slice(2).map(poseTrack);
	if (poses.length !== 9 || textures.length !== 9)
		throw new Error("Missing search pictures.");
	const size = (v: number) => Math.round((1000 * v) / Math.min(width, height));
	const w = size(width),
		h = size(height),
		canvas = [w, h];
	const graph = layerGraph(settings),
		full = { width: w, height: h },
		trim = [
			Math.max(1, w / h / (width / height)),
			Math.max(1, width / height / (w / h)),
		];
	const clock = (f: FrameTime) =>
		aeTick({ seconds: f.seconds, speed, period: 0 });
	const low = { width: Math.floor(w / 4), height: Math.floor(h / 4) };
	let plate = graph.stage({
		...low,
		inputs: { image: -1 },
		uniforms: { trim },
		source: layerShader({
			body: "uniform sampler2D image;uniform vec2 trim;void main(){pixel=texture(image,(vUv-.5)*trim+.5);}",
		}),
	});
	for (const stride of [
		[200 / 70 / w, 0],
		[0, 200 / 70 / h],
	])
		plate = graph.stage({
			...low,
			source: wash,
			inputs: { plate },
			uniforms: { stride },
		});
	const backdrop = graph.stage({
		...full,
		source: layerShader({
			body: "uniform sampler2D plate;void main(){pixel=vec4(roundEven(texture(plate,vUv).rgb*255.)/255.*exp2(-4.3/2.2),1.);}",
		}),
		inputs: { plate },
		uniforms: {},
	});
	const stackLayer = graph.stage({
		...full,
		source: cards,
		inputs: Object.fromEntries(poses.map((_, i) => ["image" + i, -i - 1])),
		uniforms: { canvas, focal, trim },
		samples: [
			{
				name: "pose",
				width: 4,
				count: 9,
				sample: (f) => {
					const t = clock(f),
						root = parent(t);
					return poses.flatMap((fn) => fn({ t, parent: root }));
				},
			},
		],
	});
	const radial = graph.stage({
		...full,
		source: rays,
		inputs: { stack: stackLayer },
		uniforms: {},
		clock: (f) => [blur(clock(f))[0] / 200],
	});
	const result = graph.stage({
		...full,
		source: fringe,
		inputs: { stack: radial, backdrop },
		uniforms: {},
		clock: (f) => [x(clock(f))[0] / 5, y(clock(f))[0] / 5],
	});
	graph.stage({
		source: layerShader({
			body: "uniform sampler2D image;uniform vec2 fit;void main(){pixel=texture(image,(vec2(vUv.x,1.-vUv.y)-.5)*fit+.5);}",
		}),
		inputs: { image: result },
		uniforms: {
			fit: [
				Math.max(1, width / height / (w / h)),
				Math.max(1, w / h / (width / height)),
			],
		},
	});
	return graph;
}
