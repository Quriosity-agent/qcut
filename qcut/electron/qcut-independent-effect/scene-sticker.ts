import {
	layerGraph,
	layerShader,
	type LayerGraph,
} from "./layer-composition.js";
import { readMaterial, decodeMaterialTextures } from "./screen-asset.js";
import { fragment } from "./seek-graph.js";
import { openTextureSequences } from "./seek-stream.js";
import { openFrameWorker } from "./lumi-session.js";
import { lumiBinary } from "./lumi-host.js";
import type { FacePropSample } from "./face-prop-transform.js";
import {
	sceneStickerFrames,
	sceneStickerLayout,
	type SceneStickerProfile,
} from "./scene-sticker-layout.js";

function foreground({
	profile,
	width,
	height,
}: {
	profile: SceneStickerProfile;
	width: number;
	height: number;
}) {
	if (profile.layout === "bunny" || profile.layout === "stars") return "";
	const sweet = profile.layout === "sweet";
	const rotate = sweet && width > height;
	const aspect = width / height;
	const ratio = sweet && !rotate ? 0.75 : 4 / 3;
	const fitHeight = aspect < (sweet ? 0.75 : 4 / 3);
	return `
 vec2 p=(vec2(vUv.x,1.-vUv.y)-.5)*vec2(${fitHeight ? aspect / ratio : 1},${fitHeight ? 1 : ratio / aspect});
 ${rotate ? "p=vec2(p.y,-p.x);" : ""}
 if(all(lessThan(abs(p),vec2(.5)))){
   vec4 fg=texture(art3,p+.5)*qClock.y;
   ${sweet ? "pixel.rgb+=(1.-pixel.rgb)*fg.rgb*fg.a;" : "pixel.rgb*=1.-fg.a+fg.rgb;"}
 }`;
}

export function scenePlanes({
	graph,
	count,
	images,
	original = 0,
	start = 0,
	after = "",
	opacity = 1,
	amount = 1,
	affected = [],
	secondary = [],
}: {
	graph: LayerGraph;
	count: number;
	images: number;
	original?: number | null;
	start?: number;
	after?: string;
	opacity?: number;
	amount?: number;
	affected?: readonly number[];
	secondary?: readonly number[];
}) {
	const names = Array.from({ length: images }, (_, i) => "art" + i);
	const draw = names
		.slice(0, count)
		.map(
			(name, i) =>
				`paint(${name},${3 * i},${affected.includes(i) ? "qClock.x" : secondary.includes(i) ? "qClock.y" : "1."});`
		);
	let rows: number[] = [];
	const output = graph.stage({
		inputs: {
			...(original === null ? {} : { original }),
			...Object.fromEntries(names.map((s, i) => [s, -1 - i - start])),
		},
		uniforms: {},
		samples: [
			{ name: "planes", width: 3, count: count * 3, sample: () => rows },
		],
		clock: () => [opacity, amount],
		source: layerShader({
			body: `
 uniform sampler2D original,${names.join(",")};
 uniform vec3 planes[${3 * count}];
 void paint(sampler2D sprite,int row,float amount){
   vec3 screen=vec3(vUv*2.-1.,1.);
   float depth=dot(screen,planes[row+2]);
   if(depth<=0.||amount<=0.)return;
   vec2 pos=vec2(dot(planes[row],screen),dot(planes[row+1],screen))/depth;
   if(any(greaterThan(abs(pos),vec2(1.))))return;
   vec4 top=texture(sprite,.5+vec2(.5,-.5)*pos)*amount;
   pixel=roundEven(255.*(top+pixel*(1.-top.a)))/255.;
 }
 void main(){
   pixel=${original === null ? "vec4(0.)" : "texture(original,vUv)"};
   ${draw.join("\n")}
   ${after}
 }`,
		}),
	});
	return {
		output,
		update: ({ planes }: { planes: number[] }) => {
			if (planes.length !== count * 9 || !planes.every(Number.isFinite))
				throw new RangeError("Invalid scene sticker projection.");
			rows = planes;
		},
	};
}

export async function sceneColor({
	profile,
	signal,
}: {
	profile: SceneStickerProfile;
	signal?: AbortSignal;
}) {
	if (!profile.color) return;
	return readMaterial({
		profile: {
			effectId: profile.effectId,
			packageHash: profile.packageHash,
			...profile.color,
		},
		signal,
	});
}

export async function openSceneStickers({
	profile,
	width,
	height,
	signal,
	values,
	readFace,
}: {
	profile: SceneStickerProfile;
	width: number;
	height: number;
	signal: AbortSignal;
	values: readonly (number | undefined)[];
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}) {
	const layout = sceneStickerLayout({ profile, width, height, values });
	const [file, streams, color] = await Promise.all([
		lumiBinary(),
		openTextureSequences({ profile, width, height, signal }),
		sceneColor({ profile, signal }),
	]);
	if (!streams) throw new Error("Missing scene sticker textures.");
	const graph = layerGraph({ width, height });
	const bunny = profile.layout === "bunny";
	const stars = profile.layout === "stars";
	if (stars && (!color || !profile.color))
		throw new Error("Missing rating color material.");
	const decoded =
		color && profile.color
			? await decodeMaterialTextures({
					profile: { ...profile, ...profile.color },
					data: color,
					signal,
				})
			: undefined;
	const original = color
		? graph.stage({
				source: fragment({ bytes: color.fragment }),
				inputs: { u_src: 0, u_lut: -1 },
				uniforms: { u_intensity: values[4] ?? 1 },
			})
		: 0;
	const pass = scenePlanes({
		graph,
		count: layout.count,
		original,
		start: decoded?.textures.length,
		images: streams.textures.length,
		after: foreground({ profile, width, height }),
		secondary: stars ? [1] : [],
		affected:
			bunny || stars ? [0] : profile.layout === "sweet" ? [1, 2] : [0, 1],
		opacity: values[bunny || stars ? 0 : 3] ?? 1,
		amount: values[stars ? 3 : 4] ?? 1,
	});
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		pixels: [...(decoded?.pixels ?? []), ...graph.geometry],
		material: {
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures: [...(decoded?.textures ?? []), ...streams.textures],
		},
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			pass.update({ planes: layout.project({ sample }) });
			return streams.prepare({
				seconds,
				timing: graph.timing({ seconds, duration, time: seconds }),
				indices: sceneStickerFrames({ profile, seconds }),
			});
		},
	});
}
