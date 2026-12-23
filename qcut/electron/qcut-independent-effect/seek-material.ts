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
	if (
		profile.kind === "vinyl-opening" ||
		profile.kind === "summer-frame" ||
		profile.kind === "blossom-duet"
	)
		return openLayerScene({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
			frameRate,
		});
	if (isPulse(profile.kind))
		return openPulse({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
			frameRate,
		});
	if (isCountdown(profile.kind))
		return openCountdown({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
			frameRate,
		});
	if (isMeshLayer(profile.kind))
		return openMeshLayer({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
			frameRate,
		});
	if (isBounce(profile.kind))
		return openBounce({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
			frameRate,
		});
	if (isDistortion(profile.kind))
		return openDistortion({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
			frameRate,
		});
	if (isLightLayer(profile.kind))
		return openLightLayer({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
			frameRate,
		});
	if (isRevealLayer(profile.kind))
		return openRevealLayer({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
			frameRate,
		});
	if (isExposure(profile.kind))
		return openExposure({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
			frameRate,
		});
	if (isSeekMask(profile.kind))
		return openSeekMask({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
			frameRate,
		});
	if (isFestivalLayer(profile.kind))
		return openFestivalLayer({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
			frameRate,
		});
	if (isLayerStack(profile.kind))
		return openLayerStack({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
			frameRate,
		});
	if (
		profile.kind === "beam-sweep" ||
		profile.kind === "rain-drops" ||
		profile.kind === "blush-rays"
	)
		return openCanvasOverlay({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
		});
	if (profile.kind === "vertigo-trail" || profile.kind === "rainbow-trail")
		return openTrail({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
			frameRate,
		});
	if (isLumiLua(profile.kind))
		return openLumiLua({
			profile,
			kind: profile.kind,
			data,
			width,
			height,
			signal,
			values,
		});
	if (
		profile.kind === "star-rush" ||
		profile.kind === "heart-river" ||
		profile.kind === "doodle" ||
		profile.kind === "sakura"
	)
		return openSeekParticle({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
		});
	if (
		profile.kind === "uneasy" ||
		profile.kind === "angel-rays" ||
		profile.kind === "mermaid" ||
		profile.kind === "chromatic-open"
	)
		return openSeekLight({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
			frameRate,
		});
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
		return openRetro({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
		});
	if (profile.kind === "fisheye-strip" || profile.kind === "fisheye-rim")
		return openOptics({
			kind: profile.kind,
			profile,
			data,
			width,
			height,
			values,
			signal,
		});
	if (
		profile.kind === "blue-line" ||
		profile.kind === "tilt-shift" ||
		profile.kind === "midnight" ||
		profile.kind === "cross-shake" ||
		profile.kind === "spin-focus"
	)
		return openSeekBlur({
			profile,
			kind: profile.kind,
			data,
			width,
			height,
			values,
			signal,
		});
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
