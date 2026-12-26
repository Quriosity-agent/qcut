import { checkProfiles, type EffectSelection } from "./availability.js";
import { hasLayerClips } from "./layer-video.js";
import { hasTextureSequences } from "./seek-stream.js";
import { sceneClock, type SceneClock } from "./scene-clock.js";
import { sceneMaterial } from "./scene-material.js";
import { SEEK_PRESETS } from "./seek-presets.js";
import { readMaterial } from "./screen-asset.js";
import { availableMagnifiers } from "./magnifier.js";
import { hasLumiHost } from "./lumi-host.js";
import { LUMI_PRESETS, type LumiPreset } from "./lumi-presets.js";
import { readEffectAsset } from "./texture-asset.js";

function embeddedPlane(clock: LumiPreset["clock"]): clock is SceneClock {
	return clock !== "linear" && clock !== "preroll" && clock !== "delayed";
}
async function verifiedMaterial({
	profile,
	signal,
}: {
	profile: LumiPreset;
	signal?: AbortSignal;
}) {
	const plane = embeddedPlane(profile.clock);
	const read = ({ pin, files }: { pin: string; files: string[] }) => {
		const [length, sha256] = pin.split("-");
		return readEffectAsset({
			effectId: profile.effectId,
			packageHash: profile.packageHash,
			segments: ["AmazingFeature", "js", ...files],
			size: Number(length),
			sha256,
			signal,
		});
	};
	const [fragment, pass] = await Promise.all([
		read({
			pin: profile.fragment,
			files: plane
				? ["ThreeJS", "scriptScene.js"]
				: ["pp", "LumiCustom", "shaders", "shaderFrag.js"],
		}),
		read({
			pin: profile.pass,
			files: plane ? ["JSSys.js"] : ["pp", "LumiCustom", "CustomShaderPass.js"],
		}),
	]);
	return fragment && pass ? { fragment, pass } : null;
}

export async function availableLumi(selection: EffectSelection = {}) {
	if (!(await hasLumiHost())) return new Set<string>();
	const ready = await checkProfiles({
		profiles: [...LUMI_PRESETS, ...SEEK_PRESETS],
		selection,
		check: async ({ profile }) => {
			if (
				profile.family === "seek"
					? (await hasTextureSequences({ profile })) &&
						(await hasLayerClips({ profile })) &&
						(await readMaterial({ profile }))
					: await verifiedMaterial({ profile })
			)
				return profile.effectId;
		},
	});
	const magnifiers = await availableMagnifiers(selection);
	for (const id of magnifiers) ready.add(id);
	return ready;
}

export function lumiUniforms({ text }: { text: string }) {
	const values: Record<string, number | number[]> = {};
	// Only literal scalars and vectors in the pinned pass descriptions are used.
	const entries = text.matchAll(
		/(\w+)\s*:\s*\{\s*value\s*:\s*(\[[^\]]+\]|[-.0-9eE]+)/g
	);
	for (const [, key, literal] of entries) {
		const vector = literal.startsWith("[");
		const data = vector
			? literal.slice(1, -1).split(",").map(Number)
			: [Number(literal)];
		if (data.length > 4 || !data.every(Number.isFinite))
			throw new Error("Invalid effect uniform.");
		values[key] = vector ? data : data[0];
	}
	return { ...values, ratio: 1 };
}

export function adaptLumiFragment({ text }: { text: string }) {
	const match = /^exports\.source=`([^`]+)`;$/u.exec(text);
	if (
		!match ||
		match[1].includes("${") ||
		!match[1].includes("varying vec2 vUv;")
	)
		throw new Error("Unexpected effect source.");
	// The authored fade span folds to 0.8 before conversion to float.
	const standardFade =
		/const\s+float\s+fadeInEnd\s*=\s*0\.1\s*;/.test(match[1]) &&
		/const\s+float\s+fadeOutStart\s*=\s*0\.9\s*;/.test(match[1]);
	const body = standardFade
		? match[1].replace(
				/\(progress\s*-\s*fadeInEnd\)\s*\/\s*\(fadeOutStart\s*-\s*fadeInEnd\)/g,
				"((progress - fadeInEnd) * 1.25)"
			)
		: match[1];
	const fragment = body
		.replace(/\bsample\b/g, "qcutSample")
		.replace(/precision\s+\w+\s+\w+\s*;/g, "")
		.replace(/\b(highp|mediump|lowp)\b/g, "");
	return `#version 410 core
#define texture2D texture
#define varying in
#define gl_FragColor qcutPixel
out vec4 qcutPixel;
${fragment}`;
}

export async function loadLumiMaterial({
	effectId,
	signal,
}: {
	effectId: string;
	signal: AbortSignal;
}) {
	const profile = LUMI_PRESETS.find((p) => p.effectId === effectId);
	const data = profile && (await verifiedMaterial({ profile, signal }));
	if (!profile || !data)
		throw new Error("Missing or invalid local QCut effect material.");
	if (embeddedPlane(profile.clock)) {
		const scene = sceneMaterial({
			text: data.fragment.toString("utf8"),
			clock: profile.clock,
		});
		return {
			projected: true,
			source: adaptLumiFragment({ text: scene.text }),
			uniforms: scene.uniforms,
		};
	}
	return {
		projected: true,
		source: adaptLumiFragment({ text: data.fragment.toString("utf8") }),
		uniforms: lumiUniforms({ text: data.pass.toString("utf8") }),
	};
}

export function lumiPhase({
	seconds,
	speed,
	wideRange = false,
	period = 3,
}: {
	seconds: number;
	speed: number;
	wideRange?: boolean;
	period?: number;
}) {
	if (
		!Number.isFinite(seconds) ||
		seconds < 0 ||
		!Number.isFinite(period) ||
		period <= 0 ||
		!Number.isFinite(speed) ||
		speed < 0 ||
		speed > 1
	)
		throw new Error("Invalid effect clock.");
	// The scene evaluates time in double precision until the uniform upload.
	const rate = wideRange ? Math.min(0.99, Math.max(0.01, speed)) : speed;
	const duration = wideRange
		? rate <= 0.5
			? 10 - rate * 14
			: 3 - (rate - 0.5) * 5.8
		: rate <= 0.5
			? 2 * period - 2 * period * rate
			: 1.5 * period - period * rate;
	return ((Math.round(seconds * 1e6) / 1e6) % duration) / duration;
}

export function lumiClock({
	seconds,
	speed,
	clock,
}: {
	seconds: number;
	speed: number;
	clock: LumiPreset["clock"];
}) {
	const phase = lumiPhase({ seconds, speed });
	if (embeddedPlane(clock)) return sceneClock({ clock, phase });
	return lumiTween({ phase, clock });
}

export function lumiTween({
	phase,
	clock,
}: {
	phase: number;
	clock: "delayed" | "linear" | "preroll";
}) {
	const delayed = clock === "delayed";
	let progress = delayed
		? Math.min(1, Math.max(0, (phase - 0.15) / 0.7))
		: phase;
	// The two authored tweens have a 10 ms start window on the 3 s timeline.
	const span = delayed ? 2.1 : 3;
	if (progress <= 0.01 / span)
		progress = clock === "linear" ? 0 : 0.00204 / span;
	else if (progress >= 0.5 && progress <= 0.5 + 0.01 / 3) progress = 0.5;
	return { progress, intensity: 1 - Math.abs(2 * progress - 1) };
}
