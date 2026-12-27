import { openGlassCountdown } from "./layer-glass-countdown.js";
import { openLoFi } from "./layer-lo-fi.js";
import { openNewspaper } from "./layer-newspaper.js";
import { openPiano } from "./layer-piano.js";
import { openRippleStrobe } from "./layer-ripple-strobe.js";
import { openGoldStars } from "./layer-gold-stars.js";
import { openPrismImpact } from "./layer-prism-impact.js";
import { openDust } from "./scene-dust.js";
import { openStarZoom } from "./seek-starlight.js";
import { openCollapse } from "./scene-collapse.js";
import { openStackedWindows } from "./layer-stacked-windows.js";
import { openHeartSweep } from "./layer-heart-sweep.js";
import { openCCD } from "./seek-ccd.js";
import { isAnalog, openAnalog } from "./seek-analog.js";
import { isCameraFlash, openCameraFlash } from "./seek-camera-flash.js";
import { isZoomCamera, openZoomCamera } from "./seek-zoom-camera.js";
import { isSpin, openSpin } from "./seek-spin.js";
import { openFilmShake } from "./seek-film-shake.js";
import { openPixelShock } from "./seek-pixel-shock.js";
import { openDoubleGlow } from "./seek-double-glow.js";
import { openBass } from "./scene-bass.js";
import { openRoundMonitor } from "./seek-round-monitor.js";
import { openWindow } from "./layer-window.js";
import { openWaterfall } from "./seek-waterfall.js";
import { openNeon } from "./scene-neon.js";
import { openPixelSort } from "./seek-pixel-sort.js";
import { openPlayer } from "./seek-player.js";
import { isSequenced, openSequenced } from "./layer-sequenced.js";
import { isVibration, openVibration } from "./layer-vibration.js";
import { isSceneAlbum, openSceneAlbum } from "./scene-album.js";
import { isSceneDots, openSceneDots } from "./scene-dots.js";
import { isSceneCards, openSceneCards } from "./scene-cards.js";
import { isSceneBeat, openSceneBeat } from "./scene-beat.js";
import { isSnapshot, openSnapshot } from "./layer-snapshot.js";
import { isScan, openScan } from "./layer-scan.js";
import { isTunnel, openTunnel } from "./layer-tunnel.js";
import { isHandheld, openHandheld } from "./layer-handheld.js";
import { isSceneSolid, openSceneSolid } from "./scene-solid.js";
import { isSceneLayers, openSceneLayers } from "./scene-layers.js";
import { isSceneScreen, openSceneScreen } from "./scene-screen.js";
import { isGrain, openGrain } from "./seek-grain.js";
import { openLowCcd } from "./seek-low-ccd.js";
import { openFlipCurtain } from "./seek-flip-curtain.js";
import { openDigital } from "./seek-digital.js";
import { isDisc, openDisc } from "./seek-disc.js";
import { isRipple, openRipple } from "./seek-ripple.js";
import { isTyndall, openTyndall } from "./layer-tyndall.js";
import { isStars, openStars } from "./layer-stars.js";
import { isDispersion, openDispersion } from "./layer-dispersion.js";
import { isVhs, openVhs } from "./layer-vhs.js";
import { isFlip, openFlip } from "./seek-flip.js";
import { isBent, openBent } from "./layer-bent.js";
import { isStutter, openStutter } from "./layer-stutter.js";
import { isWhirl, openWhirl } from "./layer-whirl.js";
import { isHaze, openHaze } from "./layer-haze.js";
import { isLiveIntro, openLiveIntro } from "./seek-live-intro.js";
import { isUnlock, openUnlock } from "./layer-unlock.js";
import { isOrb, openOrb } from "./layer-orb.js";
import { isBars, openBars } from "./layer-bars.js";
import { isHalo, openHalo } from "./layer-halo.js";
import { isOverlap, openOverlap } from "./layer-overlap.js";
import { isHeaped, openHeaped } from "./layer-heaped.js";
import { isPeel, openPeel } from "./layer-peel.js";
import { isPaper, openPaper } from "./layer-paper.js";
import { openShake } from "./seek-shake.js";
import { isPush, openPush } from "./seek-push.js";
import { isHeartbeat, openHeartbeat } from "./seek-heartbeat.js";
import { isLoupe, openLoupe } from "./layer-loupe.js";
import { isToggle, openToggle } from "./layer-toggle.js";
import { isFlashMotion, openFlashMotion } from "./seek-flash-motion.js";
import { isRecoil, openRecoil } from "./seek-recoil.js";
import { isFlicker, openFlicker } from "./seek-flicker.js";
import { isInstant, openInstant } from "./layer-instant.js";
import { isFinder, openFinder } from "./layer-finder.js";
import { isAperture, openAperture } from "./layer-aperture.js";
import { isCinema, openCinema } from "./layer-cinema.js";
import { isPrism, openPrism } from "./layer-prism.js";
import { isHdr, openHdr } from "./seek-hdr.js";
import { isBloom, openBloom } from "./seek-bloom.js";
import { isFocus, openFocus } from "./seek-focus.js";
import { isRadiant, openRadiant } from "./layer-radiant.js";
import { isShine, openShine } from "./layer-shine.js";
import { isLumiAlbum, openLumiAlbum } from "./layer-album.js";
import { isPulseSeek, openPulseSeek } from "./layer-pulse-seek.js";
import { isPortal, openPortal } from "./layer-portal.js";
import { isMontage, openMontage } from "./seek-montage.js";
import { isKinetic, openKinetic } from "./layer-kinetic.js";
import { isCollection, openCollection } from "./seek-collection.js";
import { isPuzzle, openPuzzle } from "./layer-puzzle.js";
import { isAlbum, openAlbum } from "./seek-album.js";
import { isStarlight, openStarlight } from "./layer-starlight.js";
import { isFootage, openFootage } from "./layer-footage.js";
import { isFlight, openFlight } from "./layer-flight.js";
import { isGreeting, openGreeting } from "./layer-greeting.js";
import { isBlueFlash, openBlueFlash } from "./seek-lighting-flash.js";
import { isCardGlow, openCardGlow } from "./layer-cards-glow.js";
import { isGlitter, openGlitter } from "./seek-lighting-glitter.js";
import { isNoise, openNoise } from "./layer-noise.js";
import { isLighting, openLighting } from "./seek-lighting.js";
import { isCards, openCards } from "./layer-cards.js";
import { isImaging, openImaging } from "./seek-imaging.js";
import { isWipe, openWipe } from "./layer-wipe.js";
import { isRecorder, openRecorder } from "./seek-recorder.js";
import { isLayerPanels, openLayerPanels } from "./layer-panels.js";
import { isVintage, openVintage } from "./seek-vintage.js";
import { isSegment, openSegment } from "./seek-segments.js";
import { isVeil, openVeil } from "./layer-veil.js";
import { openCenter } from "./seek-center.js";
import { openRays } from "./seek-rays.js";
import { openSurface } from "./seek-surface.js";
import { isRetime, openRetime } from "./seek-retime.js";
import { isCassette, openCassette } from "./seek-cassette.js";
import { isFestivalLayer, openFestivalLayer } from "./layer-festival.js";
import { isSeekMask, openSeekMask } from "./seek-masks.js";
import { isExposure, openExposure } from "./seek-exposure.js";
import { isRevealLayer, openRevealLayer } from "./layer-reveal.js";
import { isLightLayer, openLightLayer } from "./layer-light.js";
import { isDistortion, openDistortion } from "./layer-distortion.js";
import { isBounce, openBounce } from "./seek-bounce.js";
import { isMeshLayer, openMeshLayer } from "./layer-mesh.js";
import { isCountdown, openCountdown } from "./layer-countdown.js";
import { isPulse, openPulse } from "./seek-pulse.js";
import { openLayerScene } from "./layer-scene.js";
import { isLayerStack, openLayerStack } from "./layer-stack.js";
import { openCanvasOverlay } from "./seek-canvas.js";
import { openTrail } from "./seek-trails.js";
import { openSeekParticle } from "./seek-particle.js";
import { isLumiLua, openLumiLua } from "./lumi-lua.js";
import { openSeekLight } from "./seek-light.js";
import { openRetro } from "./seek-retro.js";
import { openOptics } from "./seek-optics.js";
import type { OpticsKind } from "./seek-optics-presets.js";
import { openSeekBlur } from "./seek-blur.js";
import { openFlashSession } from "./seek-flash.js";
import { openMaterialSession } from "./lumi-session.js";
import { decodeMaterialTextures, readMaterial } from "./screen-asset.js";
import type { SeekPreset } from "./seek-presets.js";

interface Settings {
	profile: SeekPreset;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}

const pivots = [
	{ ratio: 1, x: 0.55, angle: 10.5 },
	{ ratio: 0.75, x: 0.49, angle: 9.1 },
	{ ratio: 0.5625, x: 0.6, angle: 9 },
	{ ratio: 0.4737, x: 0.53, angle: 7 },
];

export function seekSettings({ profile, values, width, height }: Settings) {
	const [a, b, c, d] = values;
	const rate = 0.5 + 1.5 * (a ?? 0.33);
	const dimensions = { baseTexWidth: width, baseTexHeight: height };
	const uniforms: Record<string, number | number[]> = { ...dimensions };
	const ratio = width / height;
	const pivot =
		ratio > 1
			? { x: 0.5, angle: 8 }
			: pivots.reduce((best, p) =>
					Math.abs(p.ratio - ratio) < Math.abs(best.ratio - ratio) ? p : best
				);
	switch (profile.kind) {
		case "swing":
			uniforms.filterIntensity = b ?? 1;
			break;
		case "pulse":
			Object.assign(uniforms, {
				lightIns: 1 + (a ?? 0),
				scale: 1 - 0.25 * (b ?? 0),
				shakeMask: 0.1 + 0.4 * (d ?? 0.5),
				filterHow: c ?? 0,
			});
			break;
		case "duotone":
			uniforms.u_intensity = c ?? 1;
			break;
		case "season":
			Object.assign(uniforms, {
				uniAlpha1: b ?? 1,
				uniAlpha2: b ?? 1,
				fullBlendTexSize: [360, 360],
			});
			break;
		case "frost":
			Object.assign(uniforms, {
				blendMode: 1022,
				clockwise: 0,
				fullBlendTexSize: [500, 889],
				alphaFactor: a === undefined ? 1 : a + 0.01,
				sizeFactor: 1,
			});
			break;
		case "crack":
			Object.assign(uniforms, {
				inputWidth: width,
				inputHeight: height,
				ratio: 1 / ratio,
				currentRatio: ratio,
				aspect: ratio > 1 ? 19 / 9 / ratio : (ratio * 19) / 9,
				pointX: pivot.x,
			});
			break;
		case "flash":
			uniforms.uniAlpha = b ?? 1;
			break;
	}
	function position({
		seconds,
		duration,
	}: {
		seconds: number;
		duration: number;
	}) {
		switch (profile.kind) {
			case "swing":
			case "signal":
				return seconds * rate;
			case "pulse":
				return seconds % 1;
			case "duotone": {
				const phase =
					(a ?? 1 / 3) * 6 * Math.min(1, seconds / Math.max(3, duration)) +
					(b ?? 0);
				return 0.5 - 0.5 * Math.cos(phase * Math.PI);
			}
			case "season": {
				const speed =
					a === undefined ? 0.5 : a <= 0.33 ? 0.3 + 0.899 * a : 0.6 + 0.6 * a;
				return seconds * speed;
			}
			case "crack":
				return Math.min(pivot.angle, (seconds * 20) ** 2.2);
			case "flash":
				return Math.floor(seconds * rate * 3) % 4;
			default:
				return 0;
		}
	}
	return {
		uniforms,
		clock: ({ seconds, duration }: { seconds: number; duration: number }) => ({
			progress: position({ seconds, duration }),
			intensity: 0,
		}),
	};
}

const timeUniforms = {
	swing: "u_Time",
	pulse: "iTime",
	duotone: "u_progress",
	season: "time",
	signal: "uTime",
	crack: "angle",
};

function fragmentSource({
	kind,
	bytes,
	width,
	height,
}: {
	kind: keyof typeof timeUniforms | "frost" | "flash";
	bytes: Buffer;
	width: number;
	height: number;
}) {
	let body = bytes
		.toString("utf8")
		.replace(/precision\s+\w+\s+\w+\s*;/g, "")
		.replace(/\b(highp|mediump|lowp)\b/g, "")
		.replace(/varying\s+vec4\s+UVpos\s*;/g, "")
		.replace(/varying\s+vec2\s+(\w+)\s*;/g, (_, name: string) => {
			if (name === "uRenderSize")
				return "\n#define uRenderSize vec2(baseTexWidth,baseTexHeight)\n";
			if (name === "hdConformedUV")
				return (
					"\n#define hdConformedUV (vUv*" +
					(Math.max(width, height) / 1280).toFixed(10) +
					")\n"
				);
			return "\n#define " + name + " vUv\n";
		});
	let prefix = "",
		resolve = "";
	if (kind === "signal")
		prefix = "uniform int baseTexWidth; uniform int baseTexHeight;";
	if (kind === "flash") {
		prefix = `uniform sampler2D lut0, lut1, lut2, lut3;
uniform float progress;
vec4 lookupFrame(vec2 p) {
 if(progress<0.5)return texture(lut0,p);
 if(progress<1.5)return texture(lut1,p);
 if(progress<2.5)return texture(lut2,p);
 return texture(lut3,p);
}`;
		body = body.replace(/texture2D\(\s*_MainTex\s*,/g, "lookupFrame(");
	}
	if (kind === "crack") {
		prefix = "#define main drawCrack";
		resolve = `#undef main
void main(){
 drawCrack();
 qcutPixel=clamp(qcutPixel,0.,1.)+texture(_MainTex,vUv)*(1.-clamp(qcutPixel.a,0.,1.));
}`;
	}
	if (kind !== "frost" && kind !== "flash")
		body = body.replace(
			new RegExp("\\b" + timeUniforms[kind] + "\\b", "g"),
			"progress"
		);
	return `#version 410 core
#define texture2D texture
#define gl_FragColor qcutPixel
out vec4 qcutPixel;
in vec2 vUv;
${prefix}
${body}
${resolve}`;
}

export async function openSeekSession({
	profile,
	width,
	height,
	values,
	signal,
	frameRate = 0,
}: Settings & { signal: AbortSignal; frameRate?: number }) {
	const data = await readMaterial({ profile, signal });
	if (!data) throw new Error("Missing or invalid local screen material.");
	const session = { profile, data, width, height, values, signal, frameRate };
	if (
		profile.kind === "vinyl-opening" ||
		profile.kind === "summer-frame" ||
		profile.kind === "blossom-duet"
	)
		return openLayerScene({ ...session, kind: profile.kind });
	if (isWipe(profile.kind)) return openWipe({ ...session, kind: profile.kind });
	if (isImaging(profile.kind))
		return openImaging({ ...session, kind: profile.kind });
	if (isCards(profile.kind))
		return openCards({ ...session, kind: profile.kind });
	if (isLighting(profile.kind))
		return openLighting({ ...session, kind: profile.kind });
	if (isNoise(profile.kind)) return openNoise(session);
	if (isGlitter(profile.kind))
		return openGlitter({ ...session, kind: profile.kind });
	if (isCardGlow(profile.kind))
		return openCardGlow({ ...session, kind: profile.kind });
	if (isBlueFlash(profile.kind))
		return openBlueFlash({ ...session, kind: profile.kind });
	if (isGreeting(profile.kind))
		return openGreeting({ ...session, kind: profile.kind });
	if (isFlight(profile.kind))
		return openFlight({ ...session, kind: profile.kind });
	if (isFootage(profile.kind))
		return openFootage({ ...session, kind: profile.kind });
	if (isStarlight(profile.kind))
		return openStarlight({ ...session, kind: profile.kind });
	if (isAlbum(profile.kind))
		return openAlbum({ ...session, kind: profile.kind });
	if (isPuzzle(profile.kind))
		return openPuzzle({ ...session, kind: profile.kind });
	if (isCollection(profile.kind))
		return openCollection({ ...session, kind: profile.kind });
	if (isKinetic(profile.kind))
		return openKinetic({ ...session, kind: profile.kind });
	if (isMontage(profile.kind))
		return openMontage({ ...session, kind: profile.kind });
	if (isPortal(profile.kind))
		return openPortal({ ...session, kind: profile.kind });
	if (isPulseSeek(profile.kind))
		return openPulseSeek({ ...session, kind: profile.kind });
	if (isLumiAlbum(profile.kind))
		return openLumiAlbum({ ...session, kind: profile.kind });
	if (isShine(profile.kind))
		return openShine({ ...session, kind: profile.kind });
	if (isRadiant(profile.kind))
		return openRadiant({ ...session, kind: profile.kind });
	if (isFocus(profile.kind))
		return openFocus({ ...session, kind: profile.kind });
	if (isBloom(profile.kind))
		return openBloom({ ...session, kind: profile.kind });
	if (isHdr(profile.kind)) return openHdr({ ...session, kind: profile.kind });
	if (isPrism(profile.kind))
		return openPrism({ ...session, kind: profile.kind });
	if (isCinema(profile.kind))
		return openCinema({ ...session, kind: profile.kind });
	if (isAperture(profile.kind))
		return openAperture({ ...session, kind: profile.kind });
	if (isFinder(profile.kind))
		return openFinder({ ...session, kind: profile.kind });
	if (isInstant(profile.kind))
		return openInstant({ ...session, kind: profile.kind });
	if (isFlicker(profile.kind))
		return openFlicker({ ...session, kind: profile.kind });
	if (isRecoil(profile.kind))
		return openRecoil({ ...session, kind: profile.kind });
	if (isFlashMotion(profile.kind))
		return openFlashMotion({ ...session, kind: profile.kind });
	if (isToggle(profile.kind))
		return openToggle({ ...session, kind: profile.kind });
	if (isLoupe(profile.kind))
		return openLoupe({ ...session, kind: profile.kind });
	if (isHeartbeat(profile.kind))
		return openHeartbeat({ ...session, kind: profile.kind });
	if (profile.kind === "shake-camera") return openShake(session);
	if (isPush(profile.kind)) return openPush({ ...session, kind: profile.kind });
	if (isPaper(profile.kind))
		return openPaper({ ...session, kind: profile.kind });
	if (isPeel(profile.kind)) return openPeel({ ...session, kind: profile.kind });
	if (isHeaped(profile.kind))
		return openHeaped({ ...session, kind: profile.kind });
	if (isOverlap(profile.kind))
		return openOverlap({ ...session, kind: profile.kind });
	if (isHalo(profile.kind)) return openHalo({ ...session, kind: profile.kind });
	if (isBars(profile.kind)) return openBars({ ...session, kind: profile.kind });
	if (isOrb(profile.kind)) return openOrb({ ...session, kind: profile.kind });
	if (isUnlock(profile.kind))
		return openUnlock({ ...session, kind: profile.kind });
	if (isLiveIntro(profile.kind))
		return openLiveIntro({ ...session, kind: profile.kind });
	if (isHaze(profile.kind)) return openHaze({ ...session, kind: profile.kind });
	if (isWhirl(profile.kind))
		return openWhirl({ ...session, kind: profile.kind });
	if (isStutter(profile.kind))
		return openStutter({ ...session, kind: profile.kind });
	if (isBent(profile.kind)) return openBent({ ...session, kind: profile.kind });
	if (isFlip(profile.kind)) return openFlip({ ...session, kind: profile.kind });
	if (isVhs(profile.kind)) return openVhs({ ...session, kind: profile.kind });
	if (isDispersion(profile.kind))
		return openDispersion({ ...session, kind: profile.kind });
	if (isStars(profile.kind))
		return openStars({ ...session, kind: profile.kind });
	if (isTyndall(profile.kind))
		return openTyndall({ ...session, kind: profile.kind });
	if (isRipple(profile.kind))
		return openRipple({ ...session, kind: profile.kind });
	if (profile.kind === "low-ccd") return openLowCcd(session);
	if (profile.kind === "flip-curtain") return openFlipCurtain(session);
	if (profile.kind === "dcr-camcorder" || profile.kind === "focus-dv")
		return openDigital({ ...session, kind: profile.kind });
	if (isDisc(profile.kind)) return openDisc({ ...session, kind: profile.kind });
	if (isGrain(profile.kind))
		return openGrain({ ...session, kind: profile.kind });
	if (isSceneScreen(profile.kind))
		return openSceneScreen({ ...session, kind: profile.kind });
	if (isSceneLayers(profile.kind))
		return openSceneLayers({ ...session, kind: profile.kind });
	if (isSceneSolid(profile.kind))
		return openSceneSolid({ ...session, kind: profile.kind });
	if (isHandheld(profile.kind))
		return openHandheld({ ...session, kind: profile.kind });
	if (isTunnel(profile.kind))
		return openTunnel({ ...session, kind: profile.kind });
	if (isScan(profile.kind)) return openScan({ ...session, kind: profile.kind });
	if (isSnapshot(profile.kind))
		return openSnapshot({ ...session, kind: profile.kind });
	if (isSceneBeat(profile.kind))
		return openSceneBeat({ ...session, kind: profile.kind });
	if (isSceneCards(profile.kind))
		return openSceneCards({ ...session, kind: profile.kind });
	if (isSceneDots(profile.kind))
		return openSceneDots({ ...session, kind: profile.kind });
	if (isSceneAlbum(profile.kind))
		return openSceneAlbum({ ...session, kind: profile.kind });
	if (isVibration(profile.kind))
		return openVibration({ ...session, kind: profile.kind });
	if (isSequenced(profile.kind))
		return openSequenced({ ...session, kind: profile.kind });
	if (isVeil(profile.kind)) return openVeil({ ...session, kind: profile.kind });
	if (isSegment(profile.kind))
		return openSegment({ ...session, kind: profile.kind });
	if (isVintage(profile.kind))
		return openVintage({ ...session, kind: profile.kind });
	if (isLayerPanels(profile.kind))
		return openLayerPanels({ ...session, kind: profile.kind });
	if (isRecorder(profile.kind))
		return openRecorder({ ...session, kind: profile.kind });
	if (isAnalog(profile.kind))
		return openAnalog({ ...session, kind: profile.kind });
	if (isCameraFlash(profile.kind))
		return openCameraFlash({ ...session, kind: profile.kind });
	if (isZoomCamera(profile.kind))
		return openZoomCamera({ ...session, kind: profile.kind });
	if (isSpin(profile.kind)) return openSpin({ ...session, kind: profile.kind });
	if (profile.kind === "film-shake") return openFilmShake(session);
	if (profile.kind === "pixel-shock") return openPixelShock(session);
	if (profile.kind === "double-glow") return openDoubleGlow(session);
	if (profile.kind === "bass-glitch") return openBass(session);
	if (profile.kind === "round-monitor") return openRoundMonitor(session);
	if (profile.kind === "butterfly-window") return openWindow(session);
	if (profile.kind === "waterfall") return openWaterfall(session);
	if (profile.kind === "glass-countdown") return openGlassCountdown(session);
	if (profile.kind === "lo-fi") return openLoFi(session);
	if (profile.kind === "newspaper-tear") return openNewspaper(session);
	if (profile.kind === "piano-flow") return openPiano(session);
	if (profile.kind === "ripple-strobe") return openRippleStrobe(session);
	if (profile.kind === "gold-stars") return openGoldStars(session);
	if (profile.kind === "prism-impact") return openPrismImpact(session);
	if (profile.kind === "dust-assemble") return openDust(session);
	if (profile.kind === "starlight-zoom") return openStarZoom(session);
	if (profile.kind === "scene-collapse") return openCollapse(session);
	if (profile.kind === "stacked-windows") return openStackedWindows(session);
	if (profile.kind === "heart-sweep") return openHeartSweep(session);
	if (profile.kind === "ccd") return openCCD(session);
	if (profile.kind === "neon-countdown") return openNeon(session);
	if (profile.kind === "pixel-sort") return openPixelSort(session);
	if (profile.kind === "spectrum-player") return openPlayer(session);
	if (isPulse(profile.kind))
		return openPulse({ ...session, kind: profile.kind });
	if (isCountdown(profile.kind))
		return openCountdown({ ...session, kind: profile.kind });
	if (isMeshLayer(profile.kind))
		return openMeshLayer({ ...session, kind: profile.kind });
	if (isBounce(profile.kind))
		return openBounce({ ...session, kind: profile.kind });
	if (isDistortion(profile.kind))
		return openDistortion({ ...session, kind: profile.kind });
	if (isLightLayer(profile.kind))
		return openLightLayer({ ...session, kind: profile.kind });
	if (isRevealLayer(profile.kind))
		return openRevealLayer({ ...session, kind: profile.kind });
	if (isExposure(profile.kind))
		return openExposure({ ...session, kind: profile.kind });
	if (isSeekMask(profile.kind))
		return openSeekMask({ ...session, kind: profile.kind });
	if (isFestivalLayer(profile.kind))
		return openFestivalLayer({ ...session, kind: profile.kind });
	if (isCassette(profile.kind))
		return openCassette({ ...session, kind: profile.kind });
	if (profile.kind === "center-flash") return openCenter(session);
	if (profile.kind === "particle-rays") return openRays(session);
	if (profile.kind === "surface-blur") return openSurface(session);
	if (isRetime(profile.kind))
		return openRetime({ ...session, kind: profile.kind });
	if (isLayerStack(profile.kind))
		return openLayerStack({ ...session, kind: profile.kind });
	if (
		profile.kind === "beam-sweep" ||
		profile.kind === "rain-drops" ||
		profile.kind === "blush-rays"
	)
		return openCanvasOverlay({ ...session, kind: profile.kind });
	if (profile.kind === "vertigo-trail" || profile.kind === "rainbow-trail")
		return openTrail({ ...session, kind: profile.kind });
	if (isLumiLua(profile.kind))
		return openLumiLua({ ...session, kind: profile.kind });
	if (
		profile.kind === "star-rush" ||
		profile.kind === "heart-river" ||
		profile.kind === "doodle" ||
		profile.kind === "sakura"
	)
		return openSeekParticle({ ...session, kind: profile.kind });
	if (
		profile.kind === "uneasy" ||
		profile.kind === "angel-rays" ||
		profile.kind === "mermaid" ||
		profile.kind === "chromatic-open"
	)
		return openSeekLight({ ...session, kind: profile.kind });
	if (
		profile.kind === "quality-90" ||
		profile.kind === "tape-grain" ||
		profile.kind === "paper-frame" ||
		profile.kind === "countdown" ||
		profile.kind === "film-countdown" ||
		profile.kind === "film-border" ||
		profile.kind === "film-border-ii" ||
		profile.kind === "surveillance"
	)
		return openRetro({ ...session, kind: profile.kind });
	if (profile.kind === "fisheye-strip" || profile.kind === "fisheye-rim")
		return openOptics({ ...session, kind: profile.kind });
	if (
		profile.kind === "blue-line" ||
		profile.kind === "tilt-shift" ||
		profile.kind === "midnight" ||
		profile.kind === "cross-shake" ||
		profile.kind === "spin-focus"
	)
		return openSeekBlur({ ...session, kind: profile.kind });
	if (profile.kind === "flare" || profile.kind === "strobe") {
		if (!data.animation) throw new Error("Missing effect animation.");
		return openFlashSession({
			profile,
			width,
			height,
			frameRate,
			values,
			signal,
			fragment: data.fragment,
			text: data.animation.toString("utf8"),
		});
	}
	const { textures, pixels } = await decodeMaterialTextures({
		profile,
		data,
		signal,
		premultiply: profile.kind === "frost" ? "blendTexture" : undefined,
	});
	if (profile.kind === "crack")
		textures[width > height ? 1 : 0].name = "MaskTex";
	const { uniforms, clock } = seekSettings({ profile, values, width, height });
	const source = fragmentSource({
		kind: profile.kind,
		bytes: data.fragment,
		width,
		height,
	});
	return openMaterialSession({
		width,
		height,
		signal,
		clock,
		pixels,
		material: { source, uniforms, direct: true, textures },
	});
}
