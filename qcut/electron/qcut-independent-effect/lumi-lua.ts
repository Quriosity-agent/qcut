import { LUMI_LUA_PRESETS, type LumiLuaKind } from "./lumi-lua-presets.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type GraphSession,
	type Stage,
} from "./seek-graph.js";

export function isLumiLua(kind: string): kind is LumiLuaKind {
	return LUMI_LUA_PRESETS.some((p) => p.kind === kind);
}

interface Settings {
	kind: LumiLuaKind;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}

const aspects = [
	{
		ratio: 9 / 16,
		scale: 0.5,
		changes: [10, 21, 32, 44, 55, 67, 78],
		second: true,
	},
	{
		ratio: 3 / 4,
		scale: 0.6,
		changes: [11, 23, 34, 46, 57, 69, 79],
		second: false,
	},
	{
		ratio: 1,
		scale: 0.8,
		changes: [11, 21, 33, 44, 56, 67, 79],
		second: false,
	},
	{
		ratio: 4 / 3,
		scale: 0.5,
		changes: [11, 22, 34, 45, 55, 67, 78],
		second: true,
	},
	{
		ratio: 16 / 9,
		scale: 0.45,
		changes: [11, 22, 33, 44, 56, 68, 79],
		second: false,
	},
] as const;

function layout({ width, height }: Pick<Settings, "width" | "height">) {
	const r = width / height;
	return aspects.reduce((a, b) =>
		Math.abs(a.ratio - r) <= Math.abs(b.ratio - r) ? a : b
	);
}

function cubic({ t, a, b }: { t: number; a: number; b: number }) {
	return 3 * t * (1 - t) * ((1 - t) * a + t * b) + t ** 3;
}

// The exported handles are rounded. Exact thirds can pick the adjacent sample.
function tween({
	progress,
	spatial = false,
	square = false,
	linear = false,
}: {
	progress: number;
	spatial?: boolean;
	square?: boolean;
	linear?: boolean;
}) {
	if (progress <= 0) return 0;
	if (progress >= 1) return 1;
	const a = linear ? 0.16666667 : spatial ? 0.333333 : 0.33333333;
	let lo = 0,
		hi = 1;
	for (let i = 0; i < 10; i++) {
		const t = (lo + hi) / 2;
		if (cubic({ t, a: square ? 0.2846 : a, b: 1 - a }) > progress) hi = t;
		else lo = t;
	}
	return cubic({ t: (lo + hi) / 2, a: linear ? a : 0, b: linear ? 1 - a : 1 });
}

function countdown({
	time,
	scale,
	wide,
	size,
}: {
	time: number;
	scale: number;
	wide: boolean;
	size: number;
}) {
	const digit = time < 1.4 ? 0 : time < 2.2 ? 1 : 2;
	const start = [0.5, 1.3, 2.1][digit];
	const dip =
		tween({ progress: (time - start) / 0.4 }) -
		tween({
			progress: (time - (start + 0.4)) / (digit === 2 ? 0.133333 : 0.1),
		});
	const tail =
		wide && digit === 0 ? tween({ progress: (time - 1) / 1.933333 }) : 0;
	const y =
		(wide ? -0.96913580246944 : -0.85555555555556) *
		(1 - tween({ progress: time / 0.6, spatial: true, square: scale === 0.8 }));
	const layer = [(scale - 0.1 * dip - 0.05 * tail) * size, y, digit];
	// The outgoing layer remains visible on the first shared boundary.
	if (time === 1.4)
		layer.push(
			(scale - (wide ? 0.05 * tween({ progress: 0.4 / 1.933333 }) : 0)) * size
		);
	return layer;
}

export function lumiLuaClock({
	kind,
	width,
	height,
	values,
	seconds,
}: Settings & { seconds: number }) {
	const [first, second] = values;
	if (kind === "lumi-negative") return [first ?? 1, second ?? 1];
	const rate = first === undefined ? 1 : 0.5 + 1.5 * Math.fround(first);
	const time = ((Math.round(seconds * 1e6) / 1e6) * rate) % 3;
	if (kind === "lumi-torch") {
		const progress =
			0.15 * tween({ progress: time / 0.2, linear: true }) +
			0.85 * tween({ progress: (time - 2.4) / 0.52, linear: true });
		const rotation =
			194 -
			118 * tween({ progress: (time - 0.32) / 0.8, linear: true }) +
			254 * tween({ progress: (time - 1.36) / 0.84, linear: true });
		return [progress, -rotation];
	}
	const shape = layout({ width, height });
	const size = 2 * (second ?? 0.5);
	if (kind === "lumi-countdown")
		return countdown({
			time,
			scale: shape.scale,
			wide: shape.ratio === 16 / 9,
			size,
		});
	const changes = shape.changes.filter((n) => time >= n / 30).length;
	// At a shared in/out point the layer graph accepts both inputs.
	const shared = shape.changes.some((n) => time === n / 30);
	const index = (Number(shape.second) + changes) % 2;
	if (!shared) return [size, index];
	const upper = shape.ratio === 4 / 3 && time === 1.5 ? index : 1 - index;
	return [size, upper, 1];
}

function stage({
	body,
	inputs,
	uniforms = {},
}: {
	body: string;
	inputs: Stage["inputs"];
	uniforms?: Stage["uniforms"];
}): Stage {
	return { source: fragment({ bytes: Buffer.from(body) }), inputs, uniforms };
}

// Project the 500 fractional feather samples onto the texels they interpolate.
// A pair of neighboring texels then needs only one weighted bilinear fetch.
export function featherKernel({ spacing }: { spacing: number }) {
	const steps = 500;
	const bins = new Float64Array(Math.ceil((steps - 1) * spacing) + 2);
	let norm = 0;
	for (let i = 0; i < steps; i++) {
		const weight = Math.exp((-0.5 * (i / steps) ** 2) / 0.09);
		const x = i * spacing;
		const bin = Math.floor(x);
		const fraction = x - bin;
		bins[bin] += weight * (1 - fraction);
		bins[bin + 1] += weight * fraction;
		norm += weight;
	}
	const taps = [];
	for (let j = 1; j + 1 < bins.length; j += 2) {
		const combined = bins[j] + bins[j + 1];
		if (combined > 0)
			taps.push({
				offset: j + bins[j + 1] / combined,
				weight: (0.5 * combined) / norm,
			});
	}
	return { center: bins[0] / norm, taps };
}

function torch({
	width,
	height,
	mask,
}: {
	width: number;
	height: number;
	mask: Buffer;
}): Stage[] {
	const half = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	function gaussian({
		index,
		horizontal,
	}: {
		index: number;
		horizontal: boolean;
	}): Stage {
		const pixels = horizontal ? half.width : half.height;
		const original = horizontal ? width : height;
		const spacing =
			(((0.36 * Math.min(width, height)) / 720) * pixels) / original;
		const { center, taps } = featherKernel({ spacing });
		const samples = taps
			.map(
				({ offset, weight }) =>
					`vec2(${offset.toFixed(9)},${weight.toFixed(12)})`
			)
			.join(",");
		return {
			...half,
			...stage({
				inputs: { sourceMask: index },
				uniforms: { stepUv: horizontal ? [1 / pixels, 0] : [0, 1 / pixels] },
				body: `
uniform sampler2D sourceMask;
uniform vec2 stepUv;
const vec2 taps[]=vec2[](${samples});
void main(){
 float total=texture(sourceMask,vUv).r*${center.toFixed(12)};
 for(int i=0;i<${taps.length};i++){
  vec2 delta=stepUv*taps[i].x;
  total+=(texture(sourceMask,vUv+delta).r+texture(sourceMask,vUv-delta).r)*taps[i].y;
 }
 pixel=vec4(vec3(total),1.);
}`,
			}),
		};
	}
	return [
		{
			...half,
			inputs: {},
			uniforms: { u_wipeMode: 2, u_wipeCenter: [0.5, 0.5] },
			source: fragment({
				bytes: mask,
				replace: { u_progress: "qClock.x", u_rotation: "qClock.y" },
			}).replaceAll("gl_FragData[0]", "pixel"),
		},
		gaussian({ index: 1, horizontal: true }),
		gaussian({ index: 2, horizontal: false }),
		stage({
			inputs: { base: 0, mask: 3 },
			body: `
uniform sampler2D base,mask;
void main(){
 pixel=texture(base,vUv);
 pixel.rgb*=1.-.9*texture(mask,vUv).r;
}`,
		}),
	];
}

function negative(): Stage[] {
	return [
		stage({
			inputs: { base: 0 },
			body: `
uniform sampler2D base;
void main(){
 pixel=texture(base,vUv);
 pixel.rgb=mix(pixel.rgb,min(pixel.rgb*(255./125.),vec3(1.)),qClock.y);
}`,
		}),
		stage({
			inputs: { base: 1 },
			body: `
uniform sampler2D base;
void main(){
 pixel=texture(base,vUv);
 pixel.rgb=1.-mix(pixel.rgb,vec3(dot(pixel.rgb,vec3(.299,.587,.114))),qClock.x);
}`,
		}),
	];
}

const spriteUv = `
vec2 cropUv(vec2 offset,vec2 fit){
 vec2 uv=(vUv-.5-offset)/max(.0001,qClock.x)*fit+.5;
 return uv;
}
bool visible(vec2 uv){
 return qClock.x>=.0001 && all(lessThanEqual(abs(uv-.5),vec2(.5)));
}`;

function sprites({
	horse,
	width,
	height,
	textureRatio,
}: {
	horse: boolean;
	width: number;
	height: number;
	textureRatio: number;
}): Stage[] {
	const ratio = width / height / textureRatio;
	const uniforms = { crop: [Math.min(1, ratio), Math.min(1, 1 / ratio)] };
	const passes = horse
		? [
				stage({
					inputs: { first: -2, second: -3 },
					uniforms: {
						sy: layout({ width, height }).ratio === 16 / 9 ? 1082 / 1080 : 1,
					},
					body: `
uniform sampler2D first,second;
uniform float sy;
void main(){
 vec2 uv=vec2(vUv.x,.5-(vUv.y-.5)*sy);
 if(uv.y<0.||uv.y>1.){pixel=vec4(0.);return;}
 pixel=qClock.y<.5?texture(first,uv):texture(second,uv);
 if(qClock.z>.5)pixel+=(qClock.y<.5?texture(second,uv):texture(first,uv))*(1.-pixel.a);
}`,
				}),
				stage({
					inputs: { frame: -1 },
					uniforms,
					body: `
uniform sampler2D frame;
uniform vec2 crop;
${spriteUv}
void main(){
 vec2 uv=cropUv(vec2(0.),crop);
 pixel=visible(uv)?texture(frame,vec2(uv.x,1.-uv.y)):vec4(0.);
}`,
				}),
				stage({
					inputs: { sprite: 1 },
					body: `
uniform sampler2D sprite;
${spriteUv}
void main(){
 vec2 uv=cropUv(vec2(0.),vec2(1.));
 pixel=visible(uv)?texture(sprite,uv):vec4(0.);
}`,
				}),
			]
		: [
				stage({
					inputs: { three: -1, two: -2, one: -3 },
					uniforms,
					body: `
uniform sampler2D three,two,one;
uniform vec2 crop;
${spriteUv}
void main(){
 vec2 uv=cropUv(vec2(0.,qClock.y),crop);
 uv.y=1.-uv.y;
 pixel=!visible(uv)?vec4(0.):qClock.z<.5?texture(three,uv):qClock.z<1.5?texture(two,uv):texture(one,uv);
 if(qClock.w>.0001){
 vec2 under=(vUv-.5)*vec2(1,-1)*crop/qClock.w+.5;
 if(visible(under))pixel+=texture(three,under)*(1.-pixel.a);
 }
}`,
				}),
			];
	// The 101% transform resamples an already quantized layer.
	passes.push(
		stage({
			inputs: horse ? { base: 0, layer: 2, top: 3 } : { base: 0, layer: 1 },
			body: `
uniform sampler2D base,layer,top;
void main(){
 pixel=texture(base,qClock.w>0.?(vUv-.5)/1.01+.5:vUv);
 vec4 s=texture(layer,(vUv-.5)/1.01+.5);
 pixel.rgb=pixel.rgb*(1.-s.a)+s.rgb;
 ${horse ? "s=texture(top,vUv);pixel.rgb=pixel.rgb*(1.-s.a)+s.rgb;" : ""}
}`,
		})
	);
	return passes;
}

export async function openLumiLua({
	profile,
	data,
	width,
	height,
	signal,
	kind,
	values,
}: GraphSession & Settings) {
	const stages = materialStages({ data });
	const horse = kind === "lumi-horse";
	const offset = horse ? 3 * aspects.indexOf(layout({ width, height })) : 0;
	const textures = profile.textures.slice(offset, offset + 3);
	const settings = { kind, width, height, values };
	let passes: Stage[];
	if (kind === "lumi-torch") {
		if (stages.length !== 2) throw new Error("Invalid radial mask stages.");
		passes = torch({ width, height, mask: stages[0] });
	} else if (kind === "lumi-negative") {
		passes = negative();
	} else {
		if (textures.length !== 3) throw new Error("Invalid animation textures.");
		passes = sprites({
			horse,
			width,
			height,
			textureRatio: textures[0].width / textures[0].height,
		});
	}
	return openGraphSession({
		profile: { ...profile, textures },
		data: { ...data, textures: data.textures.slice(offset, offset + 3) },
		width,
		height,
		signal,
		passes,
		premultiply: "*",
		clock: ({ seconds }) => lumiLuaClock({ ...settings, seconds }),
	});
}
