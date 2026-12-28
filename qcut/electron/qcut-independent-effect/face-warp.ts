import { openWarpSkin, warpSkinTable } from "./warp-skin.js";
import { overlayAssets, addWarpOverlay, warpControls } from "./warp-overlay.js";
import { surfaceCoordinates } from "./surface-coordinates.js";
import type { FacePropSample } from "./face-prop-transform.js";
import {
	warpAssets,
	type WarpProfile,
	type WarpTemplate,
} from "./warp-asset.js";
import {
	acceptsWarpPose,
	createWarpMesh,
	MESH_WIDTH,
	warpSurface,
} from "./warp-grid.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import type { EffectSession } from "./session.js";

export async function hasWarpAssets({
	profile,
	signal,
}: {
	profile: WarpProfile;
	signal?: AbortSignal;
}) {
	const [template, overlay, skin] = await Promise.all([
		warpAssets({ profile, signal }),
		overlayAssets({ profile, signal }),
		warpSkinTable({ profile, signal }),
	]);
	return Boolean(
		template && (!profile.overlay || overlay) && (!profile.skin || skin)
	);
}

const vertex = `#version 410 core
${surfaceCoordinates}
uniform vec4 qClock;
out vec2 vUv;
void main(){
 int n=textureSize(surface,0).x/4;
 ivec2 id=ivec2(gl_VertexID%n,gl_VertexID/n);
 if(qClock.x==0.){vUv=vec2(id)/float(n-1);gl_Position=vec4(vUv*2.-1.,0.,1.);return;}
 ivec2 p=ivec2(id.x*4,id.y+n*int(qClock.y));
 gl_Position=vec4(unpackCoord(p),unpackCoord(p+ivec2(1,0)),0.,1.);
 vUv=vec2(unpackCoord(p+ivec2(2,0)),unpackCoord(p+ivec2(3,0)));
}`;

export function faceWarpLayer({
	width,
	height,
	template,
	compact = false,
	tracked = false,
	surfaceIndex = -1,
	skin,
}: {
	width: number;
	height: number;
	template: WarpTemplate;
	compact?: boolean;
	tracked?: boolean;
	surfaceIndex?: number;
	skin?: Awaited<ReturnType<typeof openWarpSkin>>;
}) {
	const graph = layerGraph({ width, height });
	const count = tracked ? 2 : 1;
	const active = Array<boolean>(count).fill(false);
	const blank = Buffer.alloc(MESH_WIDTH * MESH_WIDTH * 16);
	const geometry = warpSurface();
	let output = skin?.apply({ graph }) ?? 0;
	for (let slot = 0; slot < count; slot++) {
		output = graph.stage({
			vertex,
			geometry,
			source: layerShader({
				body: "uniform sampler2D original; void main(){pixel=texture(original,vUv);}",
			}),
			uniforms: {},
			inputs: { original: output, surface: surfaceIndex },
			clock: () => [Number(active[slot]), slot],
		});
	}
	const primary = createWarpMesh({ width, height, template, compact });
	const other = tracked
		? createWarpMesh({ width, height, template, compact, stabilized: false })
		: undefined;
	let selected: number | undefined;
	return {
		graph,
		output,
		texture: {
			width: MESH_WIDTH * 4,
			height: MESH_WIDTH * count,
			stream: true,
		},
		fading: primary.fading,
		next({
			sample,
			strength,
		}: {
			sample: FacePropSample | null;
			strength: number;
		}) {
			if (!other) {
				const data = primary.next({ sample, strength });
				active[0] = !!data;
				return data ?? blank;
			}
			if (
				sample &&
				(sample.trackId === undefined ||
					(sample.secondary &&
						(sample.secondary.trackId === undefined ||
							sample.secondary.trackId === sample.trackId)))
			)
				throw new Error("Invalid deformation subject.");
			// Only the previously selected face owns the background, regardless of detector order.
			const swap =
				sample?.secondary &&
				acceptsWarpPose({ sample: sample.secondary, compact }) &&
				(!acceptsWarpPose({ sample, compact }) ||
					sample.secondary.trackId === selected);
			const focus = (swap ? sample?.secondary : sample) ?? null;
			const rest = (swap ? sample : sample?.secondary) ?? null;
			if (focus && acceptsWarpPose({ sample: focus, compact }))
				selected = focus.trackId;
			const front = primary.next({ sample: focus, strength });
			const back = rest && other.next({ sample: rest, strength });
			const first = back ?? front,
				second = back ? front : null;
			active[0] = !!first;
			active[1] = !!second;
			return Buffer.concat([first ?? blank, second ?? blank]);
		},
	};
}

export async function openFaceWarp({
	profile,
	width,
	height,
	values,
	signal,
	faceAbsent,
	readFace,
}: {
	profile: WarpProfile;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	signal: AbortSignal;
	faceAbsent?: () => boolean;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}): Promise<EffectSession> {
	const [file, template, assets] = await Promise.all([
		lumiBinary(),
		warpAssets({ profile, signal }),
		overlayAssets({ profile, signal }),
	]);
	if (!template || (profile.overlay && !assets))
		throw new Error("Missing or invalid face warp assets.");
	const controls = warpControls({ profile, values });
	const { gain } = controls;
	if (!Number.isFinite(gain) || gain < 0)
		throw new RangeError("Invalid face warp gain.");
	function intensity({ seconds }: { seconds: number }) {
		const envelope = profile.compression
			? Math.max(0, Math.min(1, ((seconds % 3) - 1 / 3) / 0.3))
			: 1;
		return Math.min(1, gain * envelope);
	}
	const skin = await openWarpSkin({
		profile,
		width,
		height,
		signal,
		opacity: controls.opacity,
	});
	const { graph, texture, output, next, fading } = faceWarpLayer({
		skin,
		width,
		height,
		template,
		compact: profile.compression,
		surfaceIndex: assets?.mesh ? -2 : -1,
		tracked: !!profile.overlay,
	});
	const overlay = assets
		? await addWarpOverlay({
				assets,
				graph,
				width,
				height,
				base: output,
				controls,
				signal,
			})
		: undefined;
	const worker = openFrameWorker({
		file,
		width,
		height,
		signal,
		material: {
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures: overlay
				? [...overlay.surfaces, texture, overlay.texture]
				: [texture, ...(skin?.textures ?? [])],
		},
		pixels: overlay
			? [overlay.image, ...graph.geometry]
			: skin
				? [skin.pixels, ...graph.geometry]
				: graph.geometry,
		bypass: ({ seconds }) => {
			if (overlay) return false;
			return (
				intensity({ seconds }) === 0 ||
				(!skin && Boolean(faceAbsent?.()) && !fading())
			);
		},
		prepare: async ({ input, seconds, duration }) => {
			const face = readFace({ input, seconds });
			const [sample, mask] = skin
				? await Promise.all([face, skin.prepare({ input })])
				: [await face];
			signal.throwIfAborted();
			const strength = intensity({ seconds });
			const extra = overlay?.next({ sample }) ?? [];
			const packed = next({
				sample: sample?.landmarks
					? { ...sample, points: sample.landmarks }
					: sample,
				strength,
			});
			const timing = graph.timing({ seconds, duration, time: seconds });
			return [
				timing,
				...extra,
				Buffer.from([1]),
				packed,
				...(mask ? [Buffer.of(1), mask] : []),
			];
		},
	});
	if (!skin) return worker;
	let closing: Promise<void> | undefined;
	return {
		...worker,
		close() {
			closing ??= Promise.all([worker.close(), skin.close()]).then(() => {});
			return closing;
		},
	};
}
