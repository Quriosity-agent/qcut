import type { panelAssets, openPanel } from "./face-panel.js";
import { MULTICAM } from "./face-multicam-preset.js";
import {
	faceCrop,
	multiCameraCurve,
	multiCameraTime,
	multiCameraTracks,
} from "./face-multicam-tracks.js";
import { decodeViewfinder } from "./face-viewfinder.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { openLayerClips } from "./layer-video.js";
import { openFrameWorker } from "./lumi-session.js";
import type { openTextureSequences } from "./seek-stream.js";

type Options = Pick<
	Parameters<typeof openPanel>[0],
	"width" | "height" | "signal" | "values" | "readFace"
> & {
	file: string;
	assets: NonNullable<Awaited<ReturnType<typeof panelAssets>>>;
	streams: NonNullable<Awaited<ReturnType<typeof openTextureSequences>>>;
};

// Each display uses the two authored triangles. A rectangular crop drifts at the corners.
function multiCameraShader({ ids }: { ids: number[] }) {
	const calls = ids.map((id, index) => {
		const texture = ["hand0", "hand1", "hand2", "hand3", "video5"][id];
		const alternate = ["hand0", "video2", "hand2b", "hand3b", "video5"][id];
		const cut = [
			"false",
			"qClock.y>1.9",
			"qClock.x>=12.",
			"qClock.x>=25.",
			"false",
		][id];
		return `handset(${6 * index},${texture},${alternate},${cut},${id});`;
	});
	const rear = calls.filter((_, i) => ids[i] !== 1 && ids[i] !== 2).join("\n");
	const front = calls.filter((_, i) => ids[i] === 1 || ids[i] === 2).join("\n");
	return layerShader({
		body: `
 uniform sampler2D sourceFrame, interfaceMap, cutout, curve;
 uniform sampler2D hand0,hand1,hand2,hand2b,hand3,hand3b,video2,video5;
 uniform vec4 plane[${6 * ids.length}];
 float cross2(vec2 u,vec2 v){return u.x*v.y-u.y*v.x;}
 vec2 coordinates(vec2 p,vec2 a,vec2 b,vec2 c){
   float area=cross2(b-a,c-a);
   if(abs(area)<.000001)return vec2(-1.);
   return vec2(cross2(p-a,c-a),cross2(b-a,p-a))/area;
 }
 bool inside(vec2 a){return min(a.x,a.y)>=0. && a.x+a.y<=1.;}
 vec2 screenCoord(vec2 p,vec4 ab,vec4 cd){
   vec2 uv=coordinates(p,ab.xy,ab.zw,cd.xy);
   if(inside(uv))return vec2(uv.x+uv.y,uv.y);
   uv=coordinates(p,ab.xy,cd.xy,cd.zw);
   return inside(uv)?vec2(uv.x,uv.x+uv.y):vec2(-1.);
 }
 void handset(int i,sampler2D first,sampler2D second,bool swapImage,int id){
   vec4 bounds=plane[i],anchor=plane[i+1],setting=plane[i+4],clip=plane[i+5];
   vec2 d=2.*vUv-1.-bounds.xy;
   float c=anchor.x,s=anchor.y;
   d.x*=qClock.z;
   d=mat2(c,s,-s,c)*d;
   d.x/=qClock.z;
   vec2 p=.5+.5*d/bounds.zw;
   if(any(notEqual(clamp(p,0.,1.),p)))return;
   vec2 uv=screenCoord(p,plane[i+2],plane[i+3]);
   if(uv.x>=clip.z && uv.x<=clip.w){
    float ratio=(249./474.)/qClock.z;
    vec2 shift=(uv-.5)*vec2(min(1.,ratio),min(1.,1./ratio)/setting.w)/setting.x;
    vec2 pos=anchor.zw+shift*vec2(id==0?1.:-1.,-1.);
    vec4 photo=texture(sourceFrame,pos);
    if(any(notEqual(clamp(pos,0.,1.),pos)))photo=vec4(0.);
    photo.rgb*=setting.y;
    float mask=texture(cutout,vec2(uv.x,(uv.y-.5)/(clip.y*setting.w)+.5)).a;
    vec4 ui=texture(interfaceMap,vec2(uv.x,(uv.y-.5)/(clip.x*setting.w)+.5));
    vec4 display=mix(photo,ui,ui.a)*mask;
    pixel=mix(pixel,display,display.a);
   }
   vec2 st=vec2(p.x,1.-p.y);
   vec4 hand=swapImage?texture(second,st):texture(first,st);
   if(id!=1&&id!=2)hand.rgb=clamp(hand.rgb/max(hand.a,.0001),0.,1.);
   pixel=mix(pixel,hand,hand.a);
 }
 void main(){
   pixel=texture(sourceFrame,vUv);
   ${rear}
   if(qClock.w>0.){
    float y=dot(pixel.rgb,vec3(.2126,.7152,.0722));
    vec2 sampleY=texture(curve,vec2(y,.5)).rg;
    pixel.rgb+=(sampleY.x+sampleY.y/255.-y)*qClock.w;
   }
   ${front}
   pixel.a=1.;
 }`,
	});
}

export async function openMultiCamera({
	width,
	height,
	signal,
	values,
	readFace,
	streams,
	assets,
	file,
}: Options) {
	if (
		streams.textures.length !== 6 ||
		assets.images.length !== 2 ||
		assets.shaders.length !== 2
	)
		throw new Error("Incomplete multi-camera assets.");
	const [brightness = 0, size = 0.5, range = 0, number = 1] = values;
	const [keys, rectangles] = assets.shaders;
	const ratio = width / height;
	const { phones, flash } = multiCameraTracks({
		ratio,
		animation: assets.animation,
		keys,
		rectangles,
		size,
		range,
		number,
	});
	const graph = layerGraph({ width, height });
	let now = multiCameraTime({ seconds: 0, duration: 3 });
	let pendingFlash = 0,
		visibleFlash = 0;
	let locked: { x: number; y: number } | undefined;
	const textures = MULTICAM.images.map(({ width, height }) => ({
		width,
		height,
	}));
	const pixels = await Promise.all(
		assets.images.map((png, i) =>
			decodeViewfinder({ png, ...textures[i], signal })
		)
	);
	textures.push({ width: 1024, height: 1 });
	pixels.push(multiCameraCurve());
	if (!phones.length)
		return {
			draw: async ({ input }: { input: Uint8Array }) => Buffer.from(input),
			close: async () => {},
		};
	graph.stage({
		source: multiCameraShader({ ids: phones.map((p) => p.id) }),
		inputs: {
			sourceFrame: 0,
			interfaceMap: -1,
			cutout: -2,
			curve: -3,
			hand0: -4,
			hand1: -5,
			hand2: -6,
			hand2b: -7,
			hand3: -8,
			hand3b: -9,
			video2: -10,
			video5: -11,
		},
		uniforms: {},
		clock: () => [now.png, now.local, ratio, visibleFlash],
		samples: [
			{
				name: "plane",
				width: 4,
				count: 6 * phones.length,
				sample: () =>
					phones.flatMap(({ id, center, box, angle, zoom, light, screens }) => {
						const [x, y] = faceCrop({
							id,
							ratio,
							...(locked ?? { x: 0.5, y: 0.5 }),
						});
						const screen = screens[now.frame];
						const offset = [0.017, 0.05, 0.01, 0.013, 0][id],
							slide = id === 4 ? 0.015 : 0;
						return [
							...center,
							...box,
							Math.cos(angle),
							Math.sin(angle),
							x,
							y,
							...screen.corners,
							zoom,
							light(now),
							0,
							screen.ratio,
							id === 0 ? 1.15 : 1,
							[1.07, 0.9, 0.9, 0.93, 0.96][id],
							offset - slide,
							1 - offset - slide,
						];
					}),
			},
		],
	});
	const clips = await openLayerClips({
		profile: MULTICAM,
		clips: MULTICAM.clips,
		signal,
	});
	try {
		const worker = openFrameWorker({
			file,
			width,
			height,
			signal: clips.signal,
			pixels,
			material: {
				passes: graph.passes,
				extendedClock: true,
				clockSlots: graph.clockSlots,
				textures: [...textures, ...streams.textures, ...clips.textures],
			},
			prepare: async ({ input, seconds, duration }) => {
				if (!locked) {
					const sample = await readFace({ input, seconds });
					const point = sample?.points[44];
					if (point) locked = { x: point.x / width, y: 1 - point.y / height };
				}
				signal.throwIfAborted();
				now = multiCameraTime({ seconds, duration });
				// The curve pass reads the previous update. The five screen opacity tracks are current.
				visibleFlash = seconds === 0 ? 0 : pendingFlash;
				pendingFlash = 2 * brightness * flash(now);
				const timing = graph.timing({ time: now.local, seconds, duration });
				const images = await streams.prepare({
					seconds,
					indices: now.strips,
					timing,
				});
				const footage = await clips.prepare({
					indices: [now.local <= 1.9 ? 0 : now.frame, now.frame],
				});
				footage.commit();
				return [...images, ...footage.packets];
			},
		});
		return {
			draw: worker.draw,
			async close() {
				try {
					await worker.close();
				} finally {
					await clips.close();
				}
			},
		};
	} catch (error) {
		await clips.close();
		throw error;
	}
}
