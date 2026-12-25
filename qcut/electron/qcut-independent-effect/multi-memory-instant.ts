import { memoryPlane } from "./multi-memory-plane.js";
import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import {
	aeTick,
	effectValue,
	numberValue,
	record,
	rows,
	type MemorySettings,
} from "./multi-memory-tracks.js";

// The 20.7 pixel Gaussian is sampled every third pixel up to 21 steps either side.
const soften = layerShader({
	body: `
uniform sampler2D backdrop;
uniform vec2 axis;
void main(){
 float w=0.;
 vec4 c=vec4(0.);
 for(int i=-21;i<=21;i++){
  float x=float(i);
  float k=exp(-.5*x*x/(6.9*6.9));
  c+=k*texture(backdrop,vUv+axis*x);
  w+=k;
 }
 pixel=c/w;
}`,
});
const compose = layerShader({
	body: `
uniform sampler2D backdrop;
uniform vec4 poses[7];
uniform vec2 canvas;
${Array.from({ length: 7 }, (_, i) => "uniform sampler2D photo" + i + ";").join("\n")}
vec4 place(sampler2D image,vec4 pose){
 if(pose.w<=0.)return vec4(0.);
 vec2 q=(vUv-pose.xy)*canvas;
 float c=cos(pose.z),s=sin(pose.z);
 vec2 p=(mat2(c,-s,s,c)*q)/(pose.w*canvas);
 if(any(greaterThan(abs(p),vec2(.5))))return vec4(0.);
 return texture(image,p+.5);
}
void main(){
 vec4 c=vec4(0.);
 ${Array.from({ length: 7 }, (_, i) => "if(c.a<1.)c+=place(photo" + i + ",poses[" + i + "])*(1.-c.a);").join("\n")}
 vec4 bg=texture(backdrop,vUv)*.9;
 pixel=c+(1.-c.a)*(bg+1.-bg.a);
}`,
});
function fit({ input, output }: { input: number; output: number }) {
	return [Math.min(1, output / input), Math.min(1, input / output)];
}
function albumTick({ seconds, speed }: { seconds: number; speed: number }) {
	return aeTick({ seconds, speed, period: 74 });
}
function photoWindow({ layer }: { layer: Record<string, unknown> }) {
	const start = numberValue(layer.ip),
		end = numberValue(layer.op);
	return (tick: number) => tick >= start && tick < end;
}
export function instantInputs({
	data,
	seconds,
	speed,
}: {
	data: unknown;
	seconds: number;
	speed: number;
}) {
	const layers = rows(record(data).layers);
	if (layers.length !== 18) return undefined;
	const tick = albumTick({ seconds, speed });
	const indices = layers
		.slice(2, 9)
		.flatMap((layer, i) => (photoWindow({ layer })(tick) ? [i] : []));
	// The eighth slot supplies the out-of-focus backdrop throughout.
	return [...indices, 7];
}
export function instantGraph({
	settings,
	suffix,
}: {
	settings: MemorySettings;
	suffix: string;
}) {
	const { data, textures, width, height, speed } = settings;
	const doc = record(data),
		layers = rows(doc.layers);
	if (layers.length !== 18 || (textures.length !== 9 && textures.length !== 10))
		throw new Error("Missing instant album material.");
	const graph = layerGraph(settings);
	const aspect = width / height;
	const w = Math.round(Math.min(1080, 1920 * aspect)),
		h = Math.round(Math.min(1920, 1080 / aspect));
	const full = { width: w, height: h },
		canvas = [w, h];
	const time = (f: FrameTime) => albumTick({ seconds: f.seconds, speed });
	const ratio = w / h,
		film = textures[8];
	const size = fit({ input: film.width / film.height, output: ratio });
	const trim = fit({ input: aspect, output: ratio });
	const target = fit({ input: ratio, output: aspect });
	let base = graph.stage({
		...full,
		source: layerShader({
			body: "uniform sampler2D original;uniform vec2 trim;void main(){pixel=texture(original,.5+(vUv-.5)*trim);}",
		}),
		inputs: { original: -8 },
		uniforms: { trim },
	});
	for (const axis of [
		[3 / w, 0],
		[0, 3 / h],
	])
		base = graph.stage({
			...full,
			source: soften,
			inputs: { backdrop: base },
			uniforms: { axis },
		});
	const poses = layers.slice(2, 9).map((layer) => {
		const position = effectValue({ layer, name: "position_" + suffix });
		const rotation = effectValue({ layer, name: "rotation_" + suffix });
		const scale = effectValue({ layer, name: "scale_" + suffix });
		const active = photoWindow({ layer });
		return (t: number) => {
			if (!active(t)) return [0, 0, 0, 0];
			const [x, y] = position(t);
			return [
				x / 1080,
				y / 1920,
				(rotation(t)[0] * Math.PI) / 180,
				scale(t)[0] / 100,
			];
		};
	});
	const photos = poses.map((pose, i) =>
		graph.during({
			visible: (f) => pose(time(f))[3] > 0,
			render: () =>
				graph.stage({
					...full,
					source: layerShader({
						body: `uniform sampler2D picture,border;
 uniform vec2 fit,trim,canvas;
${memoryPlane}

 void main(){
 vec4 paper=texture(border,.5+(vUv-.5)*fit);
 vec2 p=(vUv-.5)/.96;
 vec4 photo=plane(picture,p);
 if(any(greaterThan(abs(p),vec2(.5))))photo=vec4(0.);
 pixel=paper+(1.-paper.a)*photo;
 }`,
					}),
					inputs: { picture: -1 - i, border: -9 },
					uniforms: { fit: size, trim, canvas },
				}),
		})
	);
	let output = graph.stage({
		...full,
		source: compose,
		inputs: {
			backdrop: base,
			...Object.fromEntries(photos.map((n, i) => ["photo" + i, n])),
		},
		uniforms: { canvas },
		samples: [
			{
				name: "poses",
				width: 4,
				count: 7,
				sample: (f) => poses.flatMap((sample) => sample(time(f))),
			},
		],
	});
	if (textures.length === 10) {
		const clip = textures[9];
		output = graph.stage({
			...full,
			inputs: { base: output, lights: -10 },
			uniforms: {
				fit: fit({ input: clip.width / clip.height, output: ratio }),
			},
			source: layerShader({
				body: `
 uniform sampler2D base,lights;
 uniform vec2 fit;
 void main(){
 vec4 bg=texture(base,vUv);
 vec3 src=texture(lights,.5+(vUv-.5)*fit).rgb;
 pixel=vec4(bg.rgb+qClock.x*src*(1.-bg.rgb),bg.a);
 }`,
			}),
			clock: (f) => [Number(f.seconds < 2.5)],
		});
	}
	graph.stage({
		inputs: { image: output },
		uniforms: { fit: target },
		source: layerShader({
			body: "uniform sampler2D image;uniform vec2 fit;void main(){pixel=texture(image,(vec2(vUv.x,1.-vUv.y)-.5)*fit+.5);}",
		}),
	});
	return graph;
}
