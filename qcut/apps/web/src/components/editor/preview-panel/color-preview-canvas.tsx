import { playbackLegAdjustments } from "@/lib/portrait/tracked-leg-render";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type {
	MediaColorSettings,
	MediaMask,
	MediaPortraitAdjustments,
} from "@/types/timeline";
import {
	drawColorGradedSourceStack,
	type BrowserColorGradeLayer,
} from "@/lib/color/browser-color-rendering";
import { subscribeColorDegradation } from "@/lib/color/color-degradation";
import { FILTER_CUBE_MISSING } from "@/lib/color/shared-cube-store";
import { prepareColorPreviewInput } from "@/lib/color/color-preview-input";
import {
	colorPreviewCanvasSize,
	portraitPreviewCanvasSize,
} from "@/lib/color/color-preview-resolution";
import {
	type IndependentBodyVideoClip,
	independentBodyVideoApplies,
	independentBodyVideoCapability,
	independentBodyVideoFrameIndex,
	independentBodyVideoSourceTime,
} from "@/lib/portrait/independent-body-video";
import { portraitPreviewSourceKey } from "@/lib/portrait/portrait-preview-source-key";
import { createPortraitSourcePreRollReader } from "@/lib/portrait/portrait-source-preroll";
import { cn } from "@/lib/utils";
import { useColorPickerStore } from "@/stores/editor/color-picker-store";
import { useColorPreviewStore } from "@/stores/editor/color-preview-store";
import { usePlaybackStore } from "@/stores/editor/playback-store";
import { isIndependentFilterProvider } from "@qcut/editor-core";

type ColorPreviewSource =
	| HTMLVideoElement
	| HTMLImageElement
	| HTMLCanvasElement;

/** Dispatched by canvas sources (the stabilized frame canvas) after each draw. */
export const COLOR_PREVIEW_SOURCE_FRAME_EVENT = "qcut-frame";

/** Source time of the frame a canvas source currently shows. */
function sourceTimestampSeconds(source: ColorPreviewSource): number {
	if (source instanceof HTMLVideoElement) return source.currentTime;
	if (source instanceof HTMLCanvasElement) {
		return Number(source.dataset.sourceTime ?? 0) || 0;
	}
	return 0;
}

function mayUseSceneMask({ settings }: BrowserColorGradeLayer) {
	const effect = settings.multiPass?.nativeEffect;
	return effect?.provider === "qcut-metal-graph-v1" && !effect.maskProvider;
}

export function ColorPreviewCanvas({
	sourceSelector,
	sourceTimeOffset = 0,
	settings,
	masks,
	fitMode,
	frameSeed,
	filter,
	additionalLayers = [],
	portraitAdjustments,
	portraitRenderSize,
	bodyVideoClip,
}: {
	sourceSelector: string;
	sourceTimeOffset?: number;
	settings: MediaColorSettings;
	masks: MediaMask[];
	fitMode: "cover" | "contain" | "fill";
	frameSeed: number;
	filter?: string;
	additionalLayers?: BrowserColorGradeLayer[];
	portraitAdjustments?: MediaPortraitAdjustments;
	portraitRenderSize?: { width: number; height: number };
	/** The video clip and timeline time shown, so an independent body edit renders with the clip's history. */
	bodyVideoClip?: IndependentBodyVideoClip & { timelineTime: number };
}) {
	const portraitWidth = portraitRenderSize?.width;
	const portraitHeight = portraitRenderSize?.height;
	const canvasRef = useRef<HTMLCanvasElement>(null);
	// Read at draw time: the clip's time moves without re-running the draw effect.
	const bodyVideoClipRef = useRef(bodyVideoClip);
	bodyVideoClipRef.current = bodyVideoClip;
	const pendingSeek = useRef<ColorPreviewSource | null>(null);
	const graphSequence = useRef({ epoch: 0, time: -1 });
	const renderTailRef = useRef<Promise<void>>(Promise.resolve());
	const [independentPending, setIndependentPending] = useState(false);
	const colorPickerActive = useColorPickerStore((state) => state.active);
	const completeColorPick = useColorPickerStore((state) => state.complete);
	const previewBypassed = useColorPreviewStore((state) => state.bypassed);
	const renderedLayers = useMemo<BrowserColorGradeLayer[]>(
		() =>
			previewBypassed
				? [{ settings: { ...settings, enabled: false }, masks }]
				: [{ settings, masks }, ...additionalLayers],
		[additionalLayers, masks, previewBypassed, settings]
	);
	const samplePreviewColor = useCallback(
		({ clientX, clientY }: { clientX: number; clientY: number }) => {
			const canvas = canvasRef.current;
			if (!canvas) return false;
			const bounds = canvas.getBoundingClientRect();
			if (
				clientX < bounds.left ||
				clientX > bounds.right ||
				clientY < bounds.top ||
				clientY > bounds.bottom
			) {
				return false;
			}
			const x = Math.min(
				canvas.width - 1,
				Math.max(
					0,
					Math.floor(
						((clientX - bounds.left) / Math.max(1, bounds.width)) * canvas.width
					)
				)
			);
			const y = Math.min(
				canvas.height - 1,
				Math.max(
					0,
					Math.floor(
						((clientY - bounds.top) / Math.max(1, bounds.height)) *
							canvas.height
					)
				)
			);
			const context = canvas.getContext("2d", { willReadFrequently: true });
			const pixel = context?.getImageData(x, y, 1, 1).data;
			if (!pixel || pixel[3] === 0) return false;
			completeColorPick({
				r: pixel[0] / 255,
				g: pixel[1] / 255,
				b: pixel[2] / 255,
			});
			return true;
		},
		[completeColorPick]
	);
	useEffect(() => {
		if (!colorPickerActive) return;
		const previousCursor = document.body.style.cursor;
		document.body.style.cursor = "crosshair";
		const capturePick = (event: PointerEvent) => {
			if (event.defaultPrevented) return;
			if (
				!samplePreviewColor({ clientX: event.clientX, clientY: event.clientY })
			) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
		};
		document.addEventListener("pointerdown", capturePick, true);
		return () => {
			document.body.style.cursor = previousCursor;
			document.removeEventListener("pointerdown", capturePick, true);
		};
	}, [colorPickerActive, samplePreviewColor]);
	useEffect(() => {
		return subscribeColorDegradation(({ detail, reason }) => {
			if (reason === "qcut-independent-filter-unavailable") {
				toast.error("QCut Metal 渲染失败，预览未更新", {
					description: detail,
					id: reason,
				});
				return;
			}
			if (reason === FILTER_CUBE_MISSING) {
				toast.error("滤镜的 3D LUT 数据缺失，该滤镜未绘制", {
					description: detail,
					id: reason,
				});
				return;
			}
			const localPortraitFallback =
				reason === "jianying-local-portrait-fallback";
			const localEffectFallback = reason === "jianying-local-effect-fallback";
			const portraitAdjustmentFallback =
				reason === "jianying-portrait-adjustment-fallback";
			toast.warning(
				portraitAdjustmentFallback
					? "本机剪映美颜美体运行时不可用，已显示原始画面"
					: localPortraitFallback
						? "本机剪映人像运行时不可用，已使用近似肤色蒙版"
						: localEffectFallback
							? "本机剪映滤镜运行时不可用，已使用结构近似效果"
							: "调色预览已降级为近似效果（画面源受跨域限制）",
				{
					description: detail,
					id: portraitAdjustmentFallback
						? "jianying-portrait-adjustment-fallback"
						: localPortraitFallback
							? "jianying-local-portrait-fallback"
							: localEffectFallback
								? "jianying-local-effect-fallback"
								: "color-degradation-css-fallback",
				}
			);
		});
	}, []);
	useEffect(() => {
		const canvas = canvasRef.current;
		const parent = canvas?.parentElement;
		if (!canvas || !parent) return;
		const source = parent.querySelector<ColorPreviewSource>(sourceSelector);
		if (pendingSeek.current !== source) pendingSeek.current = null;
		if (!source) return;
		const elementId = parent.closest<HTMLElement>("[data-preview-element-id]")
			?.dataset.previewElementId;
		const getSourceKey = () =>
			portraitPreviewSourceKey({
				elementId,
				mediaId: source.dataset.colorSourceKey,
				sourceSessionId: parent.closest<HTMLElement>(
					"[data-portrait-source-session]"
				)?.dataset.portraitSourceSession,
				sourceLocation:
					source instanceof HTMLCanvasElement
						? sourceSelector
						: source.currentSrc || source.src || sourceSelector,
				sourceSelector,
			});
		let cancelled = false;
		const abortController = new AbortController();
		// Tracked legs run locally during playback. Other independent edits still need the paused IPC path.
		const independent = portraitAdjustments?.engine === "independent";
		const sceneFilter = renderedLayers.some(mayUseSceneMask);
		const waitForSeek =
			sceneFilter || Boolean(independent && portraitAdjustments?.trackedLegs);
		// Switching stabilization can bind mid-seek, before the first canvas frame.
		if (
			waitForSeek &&
			((source instanceof HTMLVideoElement && source.seeking) ||
				(source instanceof HTMLCanvasElement &&
					source.dataset.stabilizedSourceId !== undefined &&
					source.dataset.sourceTime === undefined))
		)
			pendingSeek.current = source;
		const movingSource = !(source instanceof HTMLImageElement);
		let frameController = new AbortController();
		const abandonFrame = () => {
			frameController.abort();
			frameController = new AbortController();
		};
		let animationFrame = 0;
		let lastVideoTime = -1;
		let drawing = false;
		let queuedDraw = false;
		const resize = () => {
			// Native face detection must not change when the preview panel is resized.
			const portraitSize = portraitAdjustments?.enabled
				? portraitPreviewCanvasSize({
						width: portraitWidth ?? 0,
						height: portraitHeight ?? 0,
					})
				: null;
			const size = portraitSize?.width
				? portraitSize
				: colorPreviewCanvasSize({
						width: parent.clientWidth,
						height: parent.clientHeight,
					});
			const width = Math.max(1, size.width);
			const height = Math.max(1, size.height);
			if (canvas.width !== width) canvas.width = width;
			if (canvas.height !== height) canvas.height = height;
		};
		const readyToDraw = () => {
			if (waitForSeek && pendingSeek.current === source) return false;
			if (source instanceof HTMLVideoElement) {
				return source.readyState >= 2 && !(waitForSeek && source.seeking);
			}
			return !(source instanceof HTMLImageElement) || source.complete;
		};
		const draw = async () => {
			if (cancelled || canvas.width <= 0 || canvas.height <= 0) return;
			if (drawing) {
				queuedDraw = true;
				return;
			}
			if (!readyToDraw()) return;
			drawing = true;
			// Capture before waiting for an older effect's IPC. A seek replaces the controller.
			const frameSignal = AbortSignal.any([
				abortController.signal,
				frameController.signal,
			]);
			const operation = renderTailRef.current.then(async () => {
				try {
					if (frameSignal.aborted || !readyToDraw()) return;
					const framePortrait =
						independent && movingSource && usePlaybackStore.getState().isPlaying
							? playbackLegAdjustments({ adjustments: portraitAdjustments })
							: portraitAdjustments;
					const sourceKey = getSourceKey();
					if (source instanceof HTMLVideoElement)
						lastVideoTime = source.currentTime;
					const timestampSeconds = sourceTimestampSeconds(source);
					graphSequence.current.time = timestampSeconds;
					const { epoch } = graphSequence.current;
					const layers =
						sceneFilter && epoch
							? renderedLayers.map((layer) =>
									mayUseSceneMask(layer)
										? { ...layer, filterSeekEpoch: epoch }
										: layer
								)
							: renderedLayers;
					const prepared = prepareColorPreviewInput({
						source,
						canvasSize: { width: canvas.width, height: canvas.height },
						portraitRenderSize:
							portraitWidth && portraitHeight
								? { width: portraitWidth, height: portraitHeight }
								: undefined,
						fitMode,
						adjustments: framePortrait,
					});
					if (!prepared) return;
					let portraitStatus = prepared.portraitActive ? "applied" : "bypassed";
					const readPortraitSourcePreRoll =
						source instanceof HTMLVideoElement
							? createPortraitSourcePreRollReader({
									source: source.currentSrc || source.src,
									fit: prepared.preRollFit,
								})
							: undefined;
					const clip = bodyVideoClipRef.current;
					// During playback React can intentionally hold the same timeline frame while the video advances.
					const legTimeSeconds = framePortrait?.trackedLegs
						? source instanceof HTMLVideoElement &&
							usePlaybackStore.getState().isPlaying
							? timestampSeconds + sourceTimeOffset
							: source instanceof HTMLCanvasElement || !clip
								? timestampSeconds
								: independentBodyVideoSourceTime({
										clip,
										frame: independentBodyVideoFrameIndex({
											clip,
											timelineTime: clip.timelineTime,
										}),
									})
						: undefined;
					const independentBodyVideo =
						clip &&
						source instanceof HTMLVideoElement &&
						independentBodyVideoApplies({
							adjustments: framePortrait,
							mediaType: clip.mediaItem.type,
							fps: clip.fps,
						}) &&
						(await independentBodyVideoCapability())
							? {
									clip,
									frame: independentBodyVideoFrameIndex({
										clip,
										timelineTime: clip.timelineTime,
									}),
								}
							: undefined;
					if (cancelled || frameSignal.aborted) return;
					const rendered = document.createElement("canvas");
					rendered.width = canvas.width;
					rendered.height = canvas.height;
					const renderedContext = rendered.getContext("2d", {
						willReadFrequently: true,
					});
					const outputContext = canvas.getContext("2d", {
						willReadFrequently: true,
					});
					if (!renderedContext || !outputContext) return;
					const { logicalSize, bounds } = prepared.geometry;
					// Keep engine pixels at export resolution; only the finished preview is scaled.
					renderedContext.scale(
						canvas.width / logicalSize.width,
						canvas.height / logicalSize.height
					);
					const drawStack = (adjustments?: MediaPortraitAdjustments) =>
						drawColorGradedSourceStack({
							context: renderedContext,
							source: prepared.source,
							...bounds,
							layers,
							frameSeed,
							sourceKey,
							timestampSeconds,
							portraitAdjustments: adjustments,
							legTimeSeconds,
							readPortraitSourcePreRoll,
							independentBodyVideo: adjustments
								? independentBodyVideo
								: undefined,
							signal: frameSignal,
						});
					if (framePortrait?.engine !== "independent") {
						await drawStack(framePortrait);
					} else {
						const pendingTimer = setTimeout(
							() => setIndependentPending(true),
							300
						);
						try {
							await drawStack(framePortrait);
						} catch (error) {
							if (frameSignal.aborted) throw error;
							portraitStatus = "fallback";
							// No native fallback: say why, then show the original frame.
							toast.error("自研美颜处理失败，已显示原始画面", {
								description:
									error instanceof Error ? error.message : String(error),
								id: "qcut-independent-portrait-failed",
							});
							await drawStack(undefined);
						} finally {
							clearTimeout(pendingTimer);
							setIndependentPending(false);
						}
					}
					if (cancelled || frameSignal.aborted) return;
					if (
						rendered.width !== canvas.width ||
						rendered.height !== canvas.height
					) {
						return;
					}
					outputContext.clearRect(0, 0, canvas.width, canvas.height);
					outputContext.drawImage(rendered, 0, 0);
					canvas.dataset.renderedSourceTimestampSeconds =
						String(timestampSeconds);
					canvas.dataset.renderedLegTime =
						legTimeSeconds === undefined ? "" : String(legTimeSeconds);
					canvas.dataset.renderedFrameSeed = String(frameSeed);
					canvas.dataset.renderedPortraitStatus = portraitStatus;
					canvas.dataset.renderedPortraitEngine =
						portraitStatus === "applied"
							? (framePortrait?.engine ?? "native")
							: "none";
					canvas.dataset.renderedPortraitGeometry = JSON.stringify(
						prepared.geometry
					);
					canvas.dataset.renderedFrameCount = String(
						Number(canvas.dataset.renderedFrameCount ?? 0) + 1
					);
					canvas.dataset.renderedColorResources = renderedLayers
						.flatMap(({ settings }) => {
							const effect = settings.multiPass;
							return effect?.enabled && effect.nativeEffect
								? [`${effect.nativeEffect.resourceId}:${effect.intensity}`]
								: [];
						})
						.join(",");
				} catch (error) {
					if (frameSignal.aborted) return;
					const independentFilter = renderedLayers.some(
						({ settings }) =>
							settings.multiPass?.enabled &&
							isIndependentFilterProvider(
								settings.multiPass.nativeEffect?.provider
							)
					);
					// The color layer reports the failure; retain the last good preview.
					if (!independentFilter) throw error;
				} finally {
					drawing = false;
					if (queuedDraw && !cancelled) {
						queuedDraw = false;
						void draw();
					}
				}
			});
			renderTailRef.current = operation.catch(() => {});
			await operation;
		};
		const loop = () => {
			if (cancelled) return;
			if (
				source instanceof HTMLVideoElement &&
				!source.paused &&
				Math.abs(source.currentTime - lastVideoTime) > 0.001
			) {
				void draw();
			}
			animationFrame = requestAnimationFrame(loop);
		};
		resize();
		void draw();
		const observer = new ResizeObserver(() => {
			resize();
			void draw();
		});
		observer.observe(parent);
		const redraw = () => void draw();
		const onSeeking = () => {
			if (!waitForSeek) return;
			pendingSeek.current = source;
			abandonFrame();
		};
		const clearSeek = () => {
			if (pendingSeek.current === source) pendingSeek.current = null;
		};
		const onSourceFrame = (event: Event) => {
			// A stabilized canvas can deliver its first decoded frame before seeked.
			const seek =
				pendingSeek.current === source ||
				event.type === "seeked" ||
				(event instanceof CustomEvent && event.detail?.seeked === true);
			if (!seek) return redraw();
			if (source instanceof HTMLVideoElement && source.seeking) return;
			clearSeek();
			const time = sourceTimestampSeconds(source);
			const changed = time !== graphSequence.current.time;
			if (changed) {
				// A forward seek cannot reuse the old person crop or optical flow.
				graphSequence.current = {
					epoch: graphSequence.current.epoch + 1,
					time,
				};
			}
			if ((independent && event.type === "seeked") || (sceneFilter && changed))
				abandonFrame();
			redraw();
		};
		source.addEventListener("loadeddata", redraw);
		source.addEventListener("load", redraw);
		source.addEventListener("emptied", clearSeek);
		source.addEventListener("seeking", onSeeking);
		source.addEventListener("seeked", onSourceFrame);
		source.addEventListener(COLOR_PREVIEW_SOURCE_FRAME_EVENT, onSourceFrame);
		const unsubscribePlayback =
			independent && movingSource
				? usePlaybackStore.subscribe((state, previous) => {
						if (state.isPlaying === previous.isPlaying) return;
						abandonFrame();
						redraw();
					})
				: () => {};
		animationFrame = requestAnimationFrame(loop);
		return () => {
			cancelled = true;
			abortController.abort();
			unsubscribePlayback();
			observer.disconnect();
			source.removeEventListener("loadeddata", redraw);
			source.removeEventListener("load", redraw);
			source.removeEventListener("emptied", clearSeek);
			source.removeEventListener("seeking", onSeeking);
			source.removeEventListener("seeked", onSourceFrame);
			source.removeEventListener(
				COLOR_PREVIEW_SOURCE_FRAME_EVENT,
				onSourceFrame
			);
			cancelAnimationFrame(animationFrame);
		};
	}, [
		fitMode,
		frameSeed,
		portraitAdjustments,
		portraitWidth,
		portraitHeight,
		renderedLayers,
		sourceSelector,
		sourceTimeOffset,
	]);
	return (
		<>
			<canvas
				ref={canvasRef}
				className={cn(
					"absolute inset-0 size-full",
					colorPickerActive
						? "pointer-events-auto z-20 cursor-crosshair"
						: "pointer-events-none"
				)}
				style={{ filter }}
				data-testid="color-preview-canvas"
				onPointerDown={(event) => {
					if (!colorPickerActive) return;
					if (
						!samplePreviewColor({
							clientX: event.clientX,
							clientY: event.clientY,
						})
					) {
						return;
					}
					event.preventDefault();
					event.stopPropagation();
				}}
			/>
			{independentPending ? (
				<div
					className="pointer-events-none absolute left-2 top-2 z-10 rounded bg-black/65 px-2 py-1 text-[11px] text-white"
					data-testid="independent-portrait-pending"
				>
					自研美颜处理中…
				</div>
			) : null}
		</>
	);
}
