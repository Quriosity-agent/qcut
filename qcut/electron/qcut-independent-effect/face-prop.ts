import { lookProjection } from "./face-look-profile.js";
import { needsMakeupStyles, makeupStyleRoot } from "./makeup-style-stream.js";
import { portraitAssets, openPortraitFlow } from "./portrait-transfer.js";
import { portraitFlowPaths } from "./portrait-transfer-stream.js";
import { blushPaths } from "./blush-stream.js";
import { openHeadBlush, blushAssets } from "./head-blush.js";
import { orbitPaths } from "./orbit-stream.js";
import { openHeadOrbit, orbitAssets } from "./head-orbit.js";
import { flyingFrames, frameAnimation } from "./face-frames.js";
import { headPaths } from "./effect-head.js";
import { enlargedHead } from "./head-layer.js";
import { eyeMakeupAssets, openEyeMakeup } from "./face-makeup.js";
import { eyeMakeupPaths } from "./face-makeup-stream.js";
import { skinPrintAssets, openSkinPrint } from "./face-skin-print.js";
import { lookAssets, openLook } from "./face-look.js";
import { festiveAssets, openFestive } from "./face-festive.js";
import { glossAssets, openGloss } from "./face-gloss.js";
import {
	expressionStickerAssets,
	openExpressionSticker,
} from "./face-expression-sticker.js";
import { expressionStickerPaths } from "./expression-sticker-stream.js";
import { expressionPaths } from "./expression-stream.js";
import { expressionAssets, openExpression } from "./face-expression.js";
import { fitCameraPaths } from "./face-fit-camera.js";
import { fittedLayersAssets, openFittedLayers } from "./face-fit-layers.js";
import { denseAssets, openDenseFace } from "./face-dense.js";
import { densePaths } from "./face-dense-stream.js";
import { fittedAssets, openFittedFace } from "./face-fit.js";
import { fittingPaths } from "./fitting-stream.js";
import { focusPaths } from "./focus-stream.js";
import { headAssets, openHeadRig } from "./head-rig.js";
import { maskAssets, openFaceMask } from "./face-mask.js";
import { openPanel, panelAssets } from "./face-panel.js";
import { eyeAssets, openEyeMaterial } from "./eye-material.js";
import { openTint, tintAssets } from "./face-tint.js";
import { drawMagnifier } from "./face-magnifier.js";
import { checkProfiles, type EffectSelection } from "./availability.js";
import { panelResources } from "./panel-packet.js";
import { liquifyAssets } from "./liquify-assets.js";
import { faceAlignment } from "./vision-capture.js";
import { hasSceneCamera, landmarkPaths } from "./effect-landmarks.js";
import { openSceneStickers, sceneColor } from "./scene-sticker.js";
import { openLiquify } from "./face-liquify.js";
import {
	spriteWarp,
	packedMatte,
	openSpriteStreams,
} from "./face-sprite-stream.js";
import { faceWarpLayer, hasWarpAssets, openFaceWarp } from "./face-warp.js";
import { openFaceCaption } from "./face-caption.js";
import { advancedSequenceTime } from "./sequence-motion.js";
import { openFaceEcho, hasEchoTracks } from "./face-echo.js";
import { secondaryFaceProfile } from "./multi-face.js";
import {
	heartFade,
	createFaceSide,
	seekFaceSpeed,
	seekFaceFrames,
} from "./seek-face.js";
import { facePropShader } from "./face-prop-shader.js";
import { hasLayerClips } from "./layer-video.js";
import { createFaceClock } from "./lumi-face-motion.js";
import { LUMI_FACE_PROFILES } from "./lumi-face-presets.js";
import { FACE_PROP_PROFILES } from "./face-prop-presets.js";
import {
	estimateFaceCamera,
	projectFaceProps,
	type FacePropSample,
} from "./face-prop-transform.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { hasTextureSequences } from "./seek-stream.js";
import type { EffectSession } from "./session.js";

export { FACE_PROP_PROFILES };
const props = [...FACE_PROP_PROFILES, ...LUMI_FACE_PROFILES];
export type { FacePropSample };

export async function availableFaceProps(selection: EffectSelection = {}) {
	let sceneReady: boolean | undefined;
	let alignmentReady: boolean | undefined;
	return checkProfiles({
		profiles: props,
		selection,
		check: async ({ profile }) => {
			if (needsMakeupStyles({ profile }) && !makeupStyleRoot()) return;
			if (profile.kind === "portrait-transfer") {
				if (
					!portraitFlowPaths(profile) ||
					!(await portraitAssets({ profile, signal: selection.signal }))
				)
					return;
				return profile.effectId;
			}
			if (profile.kind === "face-blush") {
				if (
					!blushPaths() ||
					!(await blushAssets({ profile, signal: selection.signal }))
				)
					return;
				return profile.effectId;
			}
			if (profile.kind === "face-orbit") {
				if (
					!orbitPaths() ||
					!(await orbitAssets({ profile, signal: selection.signal }))
				)
					return;
				return profile.effectId;
			}
			if (profile.kind === "lumi-face" && (profile.head || profile.frames)) {
				if (!headPaths()) return;
				if (
					profile.frames &&
					!(await frameAnimation({ profile, signal: selection.signal }))
				)
					return;
			}
			if (profile.kind === "face-eye-makeup") {
				if (
					!eyeMakeupPaths({ profile }) ||
					!(await eyeMakeupAssets({ profile, signal: selection.signal })) ||
					(profile.streams.length && !(await hasTextureSequences({ profile })))
				)
					return;
				return profile.effectId;
			}
			if (profile.kind === "face-skin-print") {
				if (
					!fitCameraPaths() ||
					!(await skinPrintAssets({ profile, signal: selection.signal }))
				)
					return;
				return profile.effectId;
			}
			if (profile.kind === "face-expression-sticker") {
				if (
					!expressionStickerPaths({ profile }) ||
					!(await expressionStickerAssets({
						profile,
						signal: selection.signal,
					})) ||
					!(await hasTextureSequences({ profile }))
				)
					return;
				return profile.effectId;
			}
			if (profile.kind === "face-expression") {
				if (
					!expressionPaths() ||
					!(await expressionAssets({ profile, signal: selection.signal }))
				)
					return;
				return profile.effectId;
			}
			if (profile.kind === "face-fit-layers") {
				if (
					!fitCameraPaths() ||
					!(await fittedLayersAssets({ profile, signal: selection.signal })) ||
					!(await hasTextureSequences({ profile }))
				)
					return;
				return profile.effectId;
			}
			if (profile.kind === "face-dense") {
				if (
					!densePaths({ eyes: profile.layout === "scan" }) ||
					!(await denseAssets({ profile, signal: selection.signal }))
				)
					return;
				return profile.effectId;
			}
			if (profile.kind === "face-look") {
				if (
					!expressionPaths({ projection: lookProjection({ profile }) }) ||
					!(await lookAssets({ profile, signal: selection.signal })) ||
					!(await hasTextureSequences({ profile }))
				)
					return;
				return profile.effectId;
			}
			if (profile.kind === "face-festive") {
				if (
					!expressionPaths({ legacy: true, projection: profile.projection }) ||
					!(await festiveAssets({ profile, signal: selection.signal })) ||
					!(await hasTextureSequences({ profile }))
				)
					return;
				return profile.effectId;
			}
			if (profile.kind === "face-gloss") {
				if (
					!expressionPaths() ||
					!(await glossAssets({ profile, signal: selection.signal })) ||
					!(await hasTextureSequences({ profile }))
				)
					return;
				return profile.effectId;
			}
			if (profile.kind === "face-fit") {
				if (
					!fittingPaths() ||
					!(await fittedAssets({ profile, signal: selection.signal }))
				)
					return;
				return profile.effectId;
			}
			if (
				profile.kind === "face-scene" &&
				profile.layout === "stars" &&
				(!focusPaths({ detail: true }) ||
					!(await sceneColor({ profile, signal: selection.signal })))
			)
				return;
			if (profile.kind === "face-eyes") {
				if (
					!focusPaths({ detail: true, eyes: profile.layout !== "hearts" }) ||
					!(await eyeAssets({ profile, signal: selection.signal }))
				)
					return;
			}
			const alignment = faceAlignment({ profile });
			if (alignment) {
				alignmentReady ??= !!landmarkPaths({ baseAlignment: true });
				if (!alignmentReady) return;
			}
			if (
				profile.kind === "face-scene" ||
				(profile.kind === "face-mask" && profile.projection) ||
				profile.kind === "face-rig" ||
				(profile.kind === "face-panel" && alignment !== "regions") ||
				(profile.kind === "face-eyes" && profile.layout !== "glow") ||
				(profile.kind === "face-tint" && profile.layout === "red") ||
				(profile.kind === "face-warp" &&
					profile.overlay?.layout === "weathered") ||
				(profile.kind === "face-liquify" && profile.overlay)
			) {
				sceneReady ??= hasSceneCamera({ paths: landmarkPaths() });
				if (!sceneReady) return;
			}
			if (profile.kind === "face-eyes" && !profile.streams.length)
				return profile.effectId;
			if (profile.kind === "face-tint" || profile.kind === "face-mask") {
				if (
					!focusPaths({
						mesh: true,
						lumiFill: profile.kind === "face-mask" && profile.lumiFill,
					}) ||
					!(await (profile.kind === "face-tint"
						? tintAssets({ profile, signal: selection.signal })
						: maskAssets({ profile, signal: selection.signal })))
				)
					return;
				if (!profile.streams.length) return profile.effectId;
			}
			if (
				profile.kind === "face-panel" &&
				!(await panelAssets({ profile, signal: selection.signal }))
			)
				return;
			if (
				profile.kind === "face-rig" &&
				!(await headAssets({ profile, signal: selection.signal }))
			)
				return;
			if (profile.kind === "face-liquify") {
				if (profile.overlay === "heart-shots" && !landmarkPaths()?.faceRoot)
					return;
				if (
					profile.overlay === "wilt" &&
					!panelResources({ root: landmarkPaths()?.root })
				)
					return;
				if (!(await liquifyAssets({ profile }))) return;
				if (!profile.overlay) return profile.effectId;
			}
			if (profile.kind === "face-warp") {
				if (
					profile.overlay?.layout === "bruise" &&
					!focusPaths({ mesh: true, lumiFill: true })
				)
					return;
				return (await hasWarpAssets({ profile, signal: selection.signal }))
					? profile.effectId
					: undefined;
			}
			if (
				profile.kind === "lumi-face" &&
				profile.warp &&
				!(await spriteWarp({ profile }))
			)
				return;
			const present =
				profile.kind === "lumi-face" && profile.clip
					? await hasLayerClips({
							profile: { ...profile, clips: [profile.clip] },
						})
					: await hasTextureSequences({ profile });
			if (
				profile.kind === "face-echo" &&
				present &&
				!(await hasEchoTracks({ profile }))
			)
				return;
			return present ? profile.effectId : undefined;
		},
	});
}

interface SessionOptions {
	frameRate?: number;
	effectId: string;
	initialFrame?: "native" | "timeline";
	width: number;
	height: number;
	matteWidth?: number;
	matteHeight?: number;
	values: readonly (number | undefined)[];
	signal: AbortSignal;
	faceAbsent?: () => boolean;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}

export function faceSpriteTime({
	anchor,
	seconds,
	frameRate,
}: {
	anchor?: Parameters<typeof facePropShader>[0]["anchor"];
	seconds: number;
	frameRate: number;
}) {
	return anchor === "flame"
		? advancedSequenceTime({ seconds, frameRate })
		: seconds;
}
export async function openFaceProp({
	effectId,
	initialFrame = "native",
	frameRate = 30,
	width,
	height,
	matteWidth = width,
	matteHeight = height,
	values,
	signal,
	faceAbsent,
	readFace,
}: SessionOptions): Promise<EffectSession> {
	signal.throwIfAborted();
	const profile = props.find((p) => p.effectId === effectId);
	if (!profile) throw new Error("Unsupported face prop.");
	if (
		![width, height, matteWidth, matteHeight].every(
			(v) => Number.isInteger(v) && v > 0 && v <= 16384
		) ||
		Math.max(width * height, matteWidth * matteHeight) > 4096 * 4096
	)
		throw new RangeError("Invalid face prop dimensions.");
	if (
		values.some(
			(v) => v !== undefined && (!Number.isFinite(v) || v < 0 || v > 1)
		)
	)
		throw new RangeError("Invalid face prop adjustment.");
	if (profile.kind === "face-eye-makeup")
		return openEyeMakeup({ profile, width, height, signal, values, readFace });
	if (profile.kind === "face-skin-print")
		return openSkinPrint({ profile, width, height, signal, values, readFace });
	if (profile.kind === "face-expression-sticker")
		return openExpressionSticker({ profile, width, height, signal, readFace });
	if (profile.kind === "face-expression")
		return openExpression({ profile, width, height, signal, readFace });
	if (profile.kind === "face-fit-layers")
		return openFittedLayers({
			profile,
			width,
			height,
			signal,
			values,
			readFace,
		});
	if (profile.kind === "face-dense")
		return openDenseFace({ profile, width, height, signal, values, readFace });
	if (profile.kind === "portrait-transfer")
		return openPortraitFlow({ profile, width, height, signal, readFace });
	if (profile.kind === "face-blush")
		return openHeadBlush({ profile, width, height, signal, values, readFace });
	if (profile.kind === "face-orbit")
		return openHeadOrbit({ profile, width, height, signal, values, readFace });
	if (profile.kind === "face-look")
		return openLook({
			profile,
			width,
			height,
			matteWidth,
			matteHeight,
			signal,
			values,
			readFace,
		});
	if (profile.kind === "face-festive")
		return openFestive({ profile, width, height, signal, values, readFace });
	if (profile.kind === "face-gloss")
		return openGloss({ profile, width, height, signal, values, readFace });
	if (profile.kind === "face-fit")
		return openFittedFace({ profile, width, height, signal, values, readFace });
	if (profile.kind === "face-rig")
		return openHeadRig({
			frameRate,
			values,
			profile,
			width,
			height,
			signal,
			readFace,
			faceAbsent,
		});
	if (profile.kind === "face-mask")
		return openFaceMask({
			frameRate,
			profile,
			width,
			height,
			values,
			signal,
			readFace,
			matteWidth,
			matteHeight,
		});
	if (profile.kind === "face-panel")
		return openPanel({
			frameRate,
			profile,
			width,
			height,
			values,
			signal,
			readFace,
			faceAbsent,
			matteWidth,
			matteHeight,
		});
	if (profile.kind === "face-eyes")
		return openEyeMaterial({
			profile,
			width,
			height,
			values,
			signal,
			readFace,
			faceAbsent,
		});
	if (profile.kind === "face-tint")
		return openTint({
			profile,
			width,
			height,
			values,
			signal,
			readFace,
			faceAbsent,
		});
	if (profile.kind === "face-scene")
		return openSceneStickers({
			profile,
			width,
			height,
			signal,
			values,
			readFace,
		});
	if (profile.kind === "face-warp")
		return openFaceWarp({
			profile,
			width,
			height,
			signal,
			values,
			readFace,
			faceAbsent,
		});
	if (profile.kind === "face-liquify")
		return openLiquify({
			profile,
			strength:
				profile.overlay === "heart-shots"
					? (values[0] ?? profile.defaultValue)
					: 1,
			width,
			height,
			signal,
			readFace,
			faceAbsent,
		});
	if (profile.kind === "face-echo")
		return openFaceEcho({ profile, width, height, signal, values, readFace });
	if (profile.kind === "face-caption")
		return openFaceCaption({
			profile,
			width,
			height,
			matteWidth,
			matteHeight,
			signal,
			values,
			faceAbsent,
			readFace,
			pack: packedMatte,
		});
	const speed =
		profile.kind === "seek-face"
			? seekFaceSpeed({ profile, values })
			: profile.slider === "effects_adjust_speed" && values[0] !== undefined
				? 0.5 + 1.5 * Math.fround(values[0])
				: 1;
	const warp = profile.kind === "lumi-face" ? profile.warp : undefined;
	const [file, template] = await Promise.all([
		lumiBinary(),
		profile.kind === "lumi-face" ? spriteWarp({ profile, signal }) : undefined,
	]);
	if (template === null) throw new Error("Missing face deformation assets.");
	const strength = warp?.adjustIntensity
		? Math.min(
				1,
				2 * (values[0] ?? profile.defaultValue ?? 0.5) * warp.strength
			)
		: (warp?.strength ?? 0);
	const streams = await openSpriteStreams({
		profile,
		width,
		height,
		speed,
		signal,
	});
	try {
		const { requiresMatte: masked } = profile;
		const material =
			profile.kind === "lumi-face" ? profile.material : undefined;
		const anchor =
			profile.kind === "seek-face" ? profile.rig.anchor : undefined;
		const colorControls =
			profile.kind === "seek-face" &&
			(anchor === "eye-bar" ||
				anchor === "light-bar" ||
				anchor === "lettering" ||
				anchor === "flame")
				? [
						values[0] ?? profile.defaultValue ?? 0,
						values[1] ?? profile.secondaryDefault ?? 0,
						values[2] ?? profile.extraControls?.[0]?.defaultValue ?? 1,
					]
				: undefined;
		const graded = anchor === "graded";
		// The two color ramps are samplers only. The static shadow draws under the animated text.
		const spriteSources =
			anchor === "lettering"
				? [1, 0]
				: graded
					? [0]
					: profile.kind === "lumi-face"
						? profile.sprites.map((sprite) => sprite.source)
						: streams.textures.map((_, i) => i);
		const dual =
			profile.kind === "seek-face"
				? secondaryFaceProfile({ profile })
				: undefined;
		const sources = dual ? [...spriteSources, ...spriteSources] : spriteSources;
		const layers = sources.length;
		const inputs: Record<string, number> = { baseImage: 0 };
		for (let i = 0; i < (graded ? 1 : streams.textures.length); i++)
			inputs["tex" + i] = -(i + 1);
		const textures: { width: number; height: number; stream: boolean }[] = [
			...streams.textures,
		];
		if (masked) {
			inputs.portrait = -(textures.length + 1);
			textures.push({ width: matteWidth, height: matteHeight, stream: true });
		}
		const deformation = template
			? faceWarpLayer({
					width,
					height,
					template,
					tracked: true,
					surfaceIndex: -(textures.length + 1),
				})
			: undefined;
		const graph = deformation?.graph ?? layerGraph({ width, height });
		if (deformation) {
			inputs.baseImage = deformation.output;
			textures.push(deformation.texture);
		}
		if (graded)
			inputs.baseImage = graph.stage({
				source: layerShader({
					body: `
uniform sampler2D original, cubeMap;
vec3 sliceColor(vec2 rg, float index){
 vec2 cell=vec2(mod(index,8.),floor(index/8.));
 return texture(cubeMap,(64.*cell+63.*rg+.5)/512.).rgb;
}
void main(){
 vec4 src=texture(original,vUv);
 float z=src.b*63.;
 vec3 color=mix(sliceColor(src.rg,floor(z)),sliceColor(src.rg,ceil(z)),fract(z));
 pixel=vec4(mix(src.rgb,color,qClock.x),src.a);
}`,
				}),
				inputs: { original: 0, cubeMap: -2 },
				uniforms: {},
				clock: () => [values[1] ?? profile.secondaryDefault ?? 0.5],
			});
		const settings = profile.kind === "lumi-face" ? profile.head : undefined;
		const head = settings
			? enlargedHead({ graph, textures, width, height, settings })
			: undefined;
		if (head) inputs.baseImage = head.output;
		let previous: ReturnType<typeof estimateFaceCamera> = null;
		let previousSecondary: ReturnType<typeof estimateFaceCamera> = null;
		let previousTime: number | undefined;
		// A missed capture clears the heart scene's authored camera stretch until rewind.
		let cameraScaleY = anchor === "heart" ? 1.1 : 1;
		let warmup = initialFrame === "timeline" ? 0 : 2;
		let pivot = [0.5, 0.5];
		let planes: ReturnType<typeof projectFaceProps> = [];
		const emptyRows = Array<number>(layers * 12).fill(0);
		if (profile.kind === "lumi-face" && profile.frames) {
			const animation = await frameAnimation({ profile, signal });
			if (!animation) throw new Error("Missing verified frame animation.");
			flyingFrames({
				graph,
				inputs,
				planes: () => planes,
				animation,
				profile,
				speed: values[0],
				pivot: () => pivot,
			});
		} else if (profile.kind === "lumi-face" && profile.magnifier)
			drawMagnifier({
				graph,
				inputs,
				planes: () => planes,
				lens: profile.magnifier,
			});
		else
			graph.stage({
				source: facePropShader({
					spriteScale: settings?.spriteScale,
					anchor,
					material,
					sources,
					masked,
					weighted:
						profile.kind === "lumi-face" &&
						(!!profile.clip || !!profile.weightedAlpha),
					lumi: profile.kind === "lumi-face",
				}),
				inputs,
				uniforms: {},
				clock: ({ seconds }) => [
					planes[0]?.opacity ?? 0,
					planes[1]?.opacity ?? 0,
					planes[2]?.opacity ?? 0,
					planes[3]?.opacity ?? Number(planes.length > 0),
					...(head ? head.clock() : []),
					...(colorControls ? [seconds, ...colorControls] : []),
				],
				samples: [
					{
						name: "plane",
						width: 3,
						count: layers * 4,
						sample: () =>
							planes.length
								? planes
										.flatMap((p) => [...p.rows, ...p.depth])
										.concat(emptyRows.slice(planes.length * 12))
								: emptyRows,
					},
				],
			});
		const faceSpriteIndices = createFaceClock();
		const chooseSide =
			anchor === "hat" || anchor === "slap" ? createFaceSide() : undefined;
		const worker = openFrameWorker({
			file,
			width,
			height,
			signal,
			pixels: graph.geometry,
			material: {
				textures,
				passes: graph.passes,
				extendedClock: true,
				clockSlots: graph.clockSlots,
			},
			bypass: ({ seconds }) => {
				if (
					graded ||
					deformation?.fading() ||
					(masked && profile.kind !== "seek-face") ||
					!faceAbsent?.()
				)
					return false;
				if (anchor === "heart") cameraScaleY = 1;
				chooseSide?.({ seconds });
				if (profile.kind === "lumi-face")
					faceSpriteIndices({
						profile,
						seconds,
						speed: values[0],
						captured: false,
					});
				if (previousTime !== undefined && seconds < previousTime) {
					previous = null;
					previousSecondary = null;
				}
				if (initialFrame === "native") warmup = 2;
				previousTime = seconds;
				return true;
			},
			prepare: async ({ input, seconds, duration }) => {
				const sample = await readFace({ input, seconds });
				signal.throwIfAborted();
				const camera =
					sample && (!material?.backdrop || sample.points.length)
						? estimateFaceCamera({
								sample,
								width,
								height,
								acquiring: warmup > 0,
							})
						: null;
				// The scene has no active capture on its initialization tick.
				const active =
					camera && (initialFrame === "timeline" || previousTime !== undefined);
				const rewind = previousTime !== undefined && seconds < previousTime;
				if (anchor === "heart") {
					if (!camera) cameraScaleY = 1;
					else if (rewind) cameraScaleY = 1.1;
				}
				const side = chooseSide?.({
					seconds,
					yaw:
						anchor === "slap"
							? rewind || !previous
								? 0
								: -previous.axes[2][0]
							: sample?.yaw,
				});
				const project = ({
					capture = profile,
					current,
					prior,
				}: {
					capture?: Parameters<typeof projectFaceProps>[0]["profile"];
					current: NonNullable<ReturnType<typeof estimateFaceCamera>>;
					prior: ReturnType<typeof estimateFaceCamera>;
				}) =>
					projectFaceProps({
						side,
						seconds,
						camera: current,
						cameraScaleY,
						profile: capture,
						values,
						width,
						height,
						previous: rewind ? undefined : prior?.axes,
					});
				planes = active ? project({ current: camera, prior: previous }) : [];
				if (dual) {
					// Pose solving follows the person. The child transform reads
					// the previous pose of its scene slot, even after reassignment.
					const next =
						active && sample?.secondary
							? estimateFaceCamera({
									sample: sample.secondary,
									width,
									height,
									acquiring: warmup > 0,
								})
							: null;
					if (next)
						planes.push(
							...project({
								current: next,
								prior: previousSecondary,
								capture: dual,
							})
						);
					if (next || rewind) previousSecondary = next;
				}
				if (anchor === "heart" && planes.length)
					planes[0].opacity = heartFade({ seconds, duration });
				const matte = masked
					? packedMatte({
							sample: active || material?.backdrop ? sample : null,
							length: matteWidth * matteHeight,
						})
					: null;
				const warped = deformation?.next({ sample, strength });
				if (profile.kind === "lumi-face" && profile.frames && sample) {
					const chin = sample.points[16];
					pivot = [chin.x / width, 1 - chin.y / height];
				}
				const segmented = head?.prepare({ sample: active ? sample : null });
				const timing = graph.timing({ seconds, duration, time: seconds });
				const indices =
					profile.kind === "lumi-face"
						? faceSpriteIndices({
								profile,
								seconds,
								speed: values[0],
								captured: !!active,
							})
						: profile.kind === "seek-face"
							? seekFaceFrames({ profile, seconds, speed })
							: undefined;
				const sceneTime = faceSpriteTime({ anchor, seconds, frameRate });
				const chunks = await streams.prepare({
					seconds: sceneTime,
					timing,
					indices,
				});
				// A temporarily lost face hides the sprite but retains its last local orientation.
				if (active || rewind) previous = camera;
				if (!camera && initialFrame === "native") warmup = 2;
				if (active && warmup > 0) warmup--;
				previousTime = seconds;
				if (matte) chunks.push(Buffer.from([1]), matte);
				if (warped) chunks.push(Buffer.of(1), warped);
				if (segmented) chunks.push(...segmented);
				return chunks;
			},
		});

		if (!streams.close) return worker;
		const closeClips = streams.close;
		let closing: Promise<void> | undefined;
		return {
			draw: worker.draw,
			close() {
				closing ??= Promise.all([worker.close(), closeClips()]).then(() => {});
				return closing;
			},
		};
	} catch (error) {
		await streams.close?.();
		throw error;
	}
}
