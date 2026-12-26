import {
	animatedHierarchy,
	rigAncestor,
	type AnimatedHierarchy,
} from "./rig-binding.js";
import { animatedVertex, rigBatch, type DrawPart } from "./rig-batch.js";
import {
	paletteValues,
	paintSource,
	directionalLight,
	type Paint,
} from "./rig-paint.js";
import { fragment } from "./seek-graph.js";
import { sceneFxaa } from "./scene-fxaa.js";
import { seekFaceTime } from "./seek-face.js";
import type { HeadProfile, headAssets } from "./head-rig.js";
import { layerShader, layerGraph } from "./layer-composition.js";
import { openFrameWorker } from "./lumi-session.js";
import type { FacePropSample } from "./face-prop-transform.js";
import type { avatarTexture } from "./avatar-material.js";

type Assets = NonNullable<Awaited<ReturnType<typeof headAssets>>>;
import {
	staggeredSettings,
	staggeredArrangement,
	arrangementCamera,
} from "./rig-arrangement.js";
import type { openTextureSequences } from "./seek-stream.js";
interface Ensemble {
	streams?: Awaited<ReturnType<typeof openTextureSequences>>;
	profile: HeadProfile;
	width: number;
	height: number;
	file: string;
	frameRate: number;
	values: readonly (number | undefined)[];
	assets: Assets;
	images: Awaited<ReturnType<typeof avatarTexture>>[];
	faceAbsent?: () => boolean;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
	signal: AbortSignal;
}

function need<T>(value: T | undefined): T {
	if (value === undefined)
		throw new Error("Missing animated accessory component.");
	return value;
}

export function ensembleSettings({
	profile,
	values,
}: {
	profile: HeadProfile;
	values: Ensemble["values"];
}) {
	if (profile.layout === "thumbs") return staggeredSettings({ values });
	const tears = profile.layout === "laugh";
	const [
		amount = 0.5,
		x = 0.5,
		y = 0.5,
		size = 0,
		filter = tears ? 0.25 : 0.5,
		speed = tears ? 0.3 : 0.5,
	] = tears ? [1, ...values] : values;
	return {
		amount: Math.floor(amount * (profile.layout === "temper" ? 8 : 12) + 0.001),
		x: tears ? x * 4 : x * 4 - 2,
		y: y * 4 - 2,
		size: 1 + size * (profile.layout === "temper" ? 0.5 : 1),
		filter,
		speed: 0.5 + speed * 2,
	};
}

function applySettings({
	hierarchy,
	settings,
	profile,
}: {
	hierarchy: AnimatedHierarchy;
	settings: ReturnType<typeof ensembleSettings>;
	profile: HeadProfile;
}) {
	const { nodes, names, controllers } = hierarchy;
	const hidden = new Set<number>();
	for (const { root } of controllers) {
		const group = need(nodes.get(root)?.parent);
		const index = Number(names.get(group));
		const target =
			profile.scaleTargets?.find((t) => t.from === group)?.to ?? group;
		const node = need(nodes.get(target));
		const axes = profile.layout === "hearts" ? 2 : 3;
		for (let k = 0; k < axes; k++) node.scale[k] *= settings.size;
		if (!Number.isFinite(index) || index > 12) continue;
		if (profile.layout === "laugh")
			node.position[0] += index < 3 ? settings.x : -settings.x;
		else if (index > settings.amount) hidden.add(group);
	}
	return hidden;
}

function ensembleAssets({
	profile,
	assets,
}: {
	profile: HeadProfile;
	assets: Assets;
}) {
	const byName = new Map(
		profile.materials.map(({ segments }, i) => [
			need(segments.at(-1)),
			assets.materials[i],
		])
	);
	const buffers = new Map(
		profile.meshes.map(({ segments }, i) => [
			need(segments.at(-1)),
			assets.meshes[i],
		])
	);
	const clips = new Map(
		[...byName].filter(([file]) => file.endsWith(".animaz"))
	);
	const hierarchy = animatedHierarchy({ scene: assets.scene, clips });
	const paints: Paint[] = [];
	const colors = new Map<string, number>();
	function color(name: string) {
		if (name.startsWith("headModel")) return -1;
		const cached = colors.get(name);
		if (cached !== undefined) return cached;
		const key = paints.length;
		const bytes = need(byName.get(name));
		const style = need(profile.paint?.find((p) => p.name === name));
		paints.push({ ...style, bytes });
		colors.set(name, key);
		return key;
	}
	function part({ node }: { node: number }): DrawPart {
		const { file, material } = need(hierarchy.meshes.get(node));
		return { node, bytes: need(buffers.get(file)), color: color(material) };
	}
	return { hierarchy, part, paints };
}

export function accessoryFrame({
	seconds,
	track,
}: {
	seconds: number;
	track: HeadProfile["streams"][number];
}) {
	return (
		Math.floor((seekFaceTime({ seconds }) + 0.2) * track.fps) %
		track.strips[0].frames
	);
}
export function openEnsemble({
	streams,
	profile,
	assets,
	images,
	width,
	height,
	frameRate,
	values,
	readFace,
	faceAbsent,
	file,
	signal,
}: Ensemble) {
	const { hierarchy, part, paints } = ensembleAssets({ profile, assets });
	const settings = ensembleSettings({ profile, values });
	const arrangement =
		profile.layout === "thumbs"
			? staggeredArrangement({ hierarchy, profile, settings, part })
			: undefined;
	const hidden = arrangement
		? new Set<number>()
		: applySettings({ hierarchy, settings, profile });
	const parts =
		arrangement?.parts ??
		profile.nodes
			.filter(
				(key) => !rigAncestor({ nodes: hierarchy.nodes, key, roots: hidden })
			)
			.map((node) => part({ node }));
	const [head, ...visible] = parts;
	const leading = profile.layout === "hearts" && visible[0]?.node === 10;
	const draws = leading
		? [visible.slice(0, 1), [{ ...visible[0], color: -1 }, ...visible.slice(1)]]
		: [visible];
	const batches = draws.map((group) =>
		rigBatch({
			parts: [head, ...group],
			hierarchy,
			anchor: arrangement?.anchor ?? profile.anchor,
		})
	);
	const palette = paletteValues({ paints });
	const graph = layerGraph({ width, height });
	const [grade, shader] = assets.materials;
	let base = 0;
	let gradeMix = settings.filter;
	let tracked = false;
	function gradeFrame() {
		return graph.stage({
			inputs: { u_FBOTexture: base, u_AlbedoTexture: -1 },
			uniforms: {},
			clock: () => [gradeMix],
			source: fragment({ bytes: grade, replace: { uniAlpha: "qClock.x" } }),
		});
	}
	if (!leading) base = gradeFrame();
	const sequence = paints.findIndex((p) => p.sequence);
	if ((streams?.textures.length ?? 0) !== (sequence < 0 ? 0 : 1))
		throw new Error("Unexpected accessory texture sequence.");
	const source = paintSource({
		shader,
		count: paints.length,
		sequence: sequence < 0 ? undefined : sequence,
	});
	for (const [index, batch] of batches.entries()) {
		const foreground = graph.during({
			visible: () => tracked,
			render: () =>
				graph.stage({
					geometry: batch.geometry,
					depthClear: "transparent-replace",
					vertex: animatedVertex({ rows: batch.rows }),
					source,
					uniforms: {
						lens: [32 / 9, ((32 / 9) * width) / height],
						...directionalLight,
					},
					inputs: {
						attributesImage: -1 - images.length - index,
						u_RadianceTexture: -2,
						u_IrradianceTexture: -3,
						paintImage: -4,
						...(streams
							? { sequenceMap: -1 - images.length - batches.length }
							: {}),
					},
					samples: [
						{
							name: "transforms",
							width: 4,
							count: batch.rows,
							sample: batch.sample,
						},
						{
							name: "paints",
							width: 4,
							count: palette.length / 4,
							sample: () => palette,
						},
					],
				}),
		});
		base =
			profile.layout === "laugh"
				? graph.stage({
						inputs: { background: base, foreground },
						uniforms: {},
						source: layerShader({
							body: `uniform sampler2D background,foreground;
 void main(){
 vec4 paint=texture(foreground,vUv);
 pixel=any(notEqual(paint,vec4(0.)))?paint:texture(background,vUv);
 }`,
						}),
					})
				: graph.blend({ background: base, foreground });
		if (leading && index === 0) base = gradeFrame();
	}
	// Resolve emissive pixels with zero alpha against the original after FXAA.
	if (!arrangement)
		sceneFxaa({
			graph,
			source: base,
			width,
			height,
			underlay: profile.layout === "laugh" ? 0 : undefined,
		});
	// The laugh scene enables FXAA on first acquisition. Later losses hide the grade but retain FXAA.
	let active = profile.layout !== "laugh";
	return openFrameWorker({
		bypass: () => !active && !!faceAbsent?.(),
		file,
		width,
		height,
		signal,
		material: {
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures: [
				...images.map((img) => img.texture),
				...batches.map((b) => b.texture),
				...(streams?.textures ?? []),
			],
		},
		pixels: [
			...images.map((img) => img.pixels),
			...batches.map((b) => b.pixels),
			...graph.geometry,
		],
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			tracked = !!sample?.camera;
			if (tracked) active = true;
			gradeMix =
				!sample?.camera && profile.layout === "laugh" ? 0 : settings.filter;
			const delta = seconds === 0 ? 0 : 1 / frameRate;
			const local = seekFaceTime({ seconds }) + (arrangement ? 0 : 0.2);
			hierarchy.advance({
				seconds: local,
				offsets: arrangement?.offsets,
				delta,
				speed: settings.speed,
			});
			let camera = sample?.camera?.slice();
			if (camera && arrangement)
				camera = arrangementCamera({ camera, ...settings });
			else if (camera) {
				if (profile.layout !== "laugh") camera[9] += settings.x;
				camera[10] += settings.y;
			}
			for (const batch of batches)
				batch.update({ camera, time: local * settings.speed });
			const timing = graph.timing({ seconds, duration, time: seconds });
			if (!streams) return [timing];
			const track = profile.streams[0];
			const frame = accessoryFrame({ seconds, track });
			return streams.prepare({ timing, seconds, indices: [frame] });
		},
	});
}
