import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { parseArgs } from "node:util";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { HYBRID_DUAL_PROFILES } from "../electron/qcut-independent-filter/graph-profiles-dual.js";
import { loadIndependentGraph } from "../electron/qcut-independent-filter/graph-data.js";
import { createIndependentFilterSession } from "../electron/qcut-independent-filter/session.js";
import { createIndependentSkinMaskSource } from "../electron/qcut-independent-filter/independent-skin-mask.js";
import { skinProfileProvider } from "../electron/qcut-independent-filter/skin-profile.js";
import { filterSkinProvider } from "../electron/qcut-independent-filter/skin-provider.js";
import { observeSkinSource } from "./jianying-filter-parity/hybrid-mask-observer.js";
import { createHybridNativeReference } from "./jianying-filter-parity/hybrid-reference.js";
import { loadHybridMotionFixture } from "./jianying-filter-parity/hybrid-motion-fixture.js";
import { inspectJianyingFilterLocalRuntime } from "../electron/jianying-filter-local-runtime/runtime-discovery.js";

import { measureInOrder } from "./jianying-filter-parity/skin-probe-schedule.js";

const configuredProvider = filterSkinProvider();
const independent = configuredProvider !== "jianying-local-skin-v1";

const { values } = parseArgs({
	options: {
		source: { type: "string" },
		output: { type: "string" },
		ids: { type: "string" },
		video: { type: "string" },
		"start-frame": { type: "string" },
	},
});
if (
	(!values.source && !values.video) ||
	(values.source && values.video) ||
	!values.output ||
	!values.ids
)
	throw new Error(
		"Exactly one --source/--video, plus --output and --ids required."
	);
const output = resolve(values.output);
await mkdir(output, { recursive: true });
const motion = values.video
	? await loadHybridMotionFixture({
			source: values.video,
			startFrame: Number(values["start-frame"] ?? 60),
		})
	: undefined;
const image = values.source
	? await loadImage(await readFile(values.source))
	: undefined;
const { width, height } = motion ?? image!;
const canvas = createCanvas(width, height);
const context = canvas.getContext("2d");
if (image) context.drawImage(image, 0, 0);
const portrait =
	motion?.frames[0].rgba ??
	new Uint8Array(context.getImageData(0, 0, width, height).data);
if (portrait.some((value, i) => i % 4 === 3 && value !== 255))
	throw new Error("The native RGB reference requires opaque input.");
const gray = Uint8Array.from(portrait, (_, i) => (i % 4 === 3 ? 255 : 128));
async function saveFrame({ rgba, name }: { rgba: Uint8Array; name: string }) {
	const data = context.createImageData(width, height);
	data.data.set(rgba);
	context.putImageData(data, 0, 0);
	await writeFile(join(output, name), canvas.toBuffer("image/png"));
}
if (motion) {
	await saveFrame({ rgba: motion.frames[0].rgba, name: "motion-first.png" });
	await saveFrame({
		rgba: motion.frames.at(-1)!.rgba,
		name: "motion-last.png",
	});
}
const frames = motion
	? [
			...motion.frames,
			{ key: "gray", time: motion.frames.at(-1)!.time + 1, rgba: gray },
			motion.frames[0],
		]
	: [
			{ key: "portrait", time: 1, rgba: portrait },
			{ key: "portrait", time: 1 + 1 / 30, rgba: portrait },
			{ key: "gray", time: 2, rgba: gray },
			{ key: "portrait", time: 1, rgba: portrait },
		];
const selected = HYBRID_DUAL_PROFILES.filter((p) =>
	values.ids!.split(",").includes(p.resourceId)
);
if (selected.length !== new Set(values.ids.split(",")).size)
	throw new Error("Unknown profile.");
const runtime = await inspectJianyingFilterLocalRuntime();
if (!runtime.status.offlineReady)
	throw new Error("Expected private offline runtime.");
const hash = ({ bytes }: { bytes: Uint8Array }) =>
	createHash("sha256").update(bytes).digest("hex");
const started = Date.now();
const results = await measureInOrder({
	items: selected,
	async measure({ item: profile }) {
		const expectedProvider = skinProfileProvider(profile);
		if (!expectedProvider)
			throw new Error("Unsupported skin profile " + profile.resourceId);
		const candidateStart = performance.now();
		const graph = await loadIndependentGraph({
			card: {
				...profile,
				available: true,
				cacheStatus: "cached",
				categories: [],
				implementation: "dual-lut",
				verification: "unverified",
				lutCount: 2,
			},
		});
		const observer = independent
			? observeSkinSource({
					source: createIndependentSkinMaskSource({ profile }),
				})
			: undefined;
		const session = await createIndependentFilterSession({
			graph,
			identity: profile,
			...(observer ? { maskSource: observer.maskSource } : {}),
		});
		const candidateSetupMs = performance.now() - candidateStart;
		let oracle:
			| Awaited<ReturnType<typeof createHybridNativeReference>>
			| undefined;
		let previousKey = "";
		try {
			const metrics = await measureInOrder({
				items: frames,
				async measure({ item: frame, index }) {
					const reset = previousKey !== frame.key;
					if (reset) await oracle?.dispose();
					const nativeStart = performance.now();
					if (reset) {
						oracle = await createHybridNativeReference({
							profile,
							width,
							height,
							bootstrapRgba: frame.rgba,
							runtime,
							intensity: 100,
						});
					}
					previousKey = frame.key;
					const expected = await oracle!.render({
						rgba: frame.rgba,
						timestampSeconds: frame.time,
					});
					const nativeMs = performance.now() - nativeStart;
					const renderStart = performance.now();
					const actual = await session.render({
						...profile,
						width,
						height,
						rgba: frame.rgba,
						intensity: 100,
						timestampSeconds: frame.time,
						sourceKey: frame.key,
					});
					const candidateMs = performance.now() - renderStart;
					const mask = observer?.compare({ reference: expected.mask });
					if (
						actual.rgba.length !== frame.rgba.length ||
						expected.rgba.length !== frame.rgba.length
					)
						throw new Error("Incomplete RGBA frame in lifecycle comparison.");
					let sum = 0,
						max = 0,
						alphaMax = 0;
					for (let i = 0; i < actual.rgba.length; i++) {
						const difference = Math.abs(expected.rgba[i] - actual.rgba[i]);
						if (i % 4 === 3) {
							alphaMax = Math.max(alphaMax, difference);
							continue;
						}
						sum += difference;
						max = Math.max(max, difference);
					}
					const mae = sum / (width * height * 3);
					const passed =
						mae <= 0.25 &&
						max <= 4 &&
						alphaMax === 0 &&
						actual.maskProvider === expectedProvider &&
						mask?.dimensionsMatch !== false;
					if (!passed) {
						const prefix = `${profile.resourceId}-failed-${index}-${frame.key}`;
						await saveFrame({ rgba: frame.rgba, name: `${prefix}-input.png` });
						await saveFrame({ rgba: actual.rgba, name: `${prefix}-metal.png` });
						await saveFrame({
							rgba: expected.rgba,
							name: `${prefix}-native.png`,
						});
					}
					if (index === (motion?.frames.length ?? 1) - 1) {
						await saveFrame({
							rgba: actual.rgba,
							name: `${profile.resourceId}-metal.png`,
						});
						await saveFrame({
							rgba: expected.rgba,
							name: `${profile.resourceId}-native.png`,
						});
					}
					return {
						key: frame.key,
						time: frame.time,
						phase: index === 0 ? "cold" : reset ? "reset" : "warm",
						nativeMs,
						candidateMs,
						mae,
						max,
						alphaMax,
						nativeSha256: hash({ bytes: expected.rgba }),
						sha256: hash({ bytes: actual.rgba }),
						maskProvider: actual.maskProvider,
						mask,
						passed,
					};
				},
			});
			const resetEqual = metrics[0].sha256 === metrics.at(-1)!.sha256;
			const maskResetEqual =
				metrics[0].mask?.candidate.sha256 ===
				metrics.at(-1)!.mask?.candidate.sha256;
			const warm = metrics.filter((metric) => metric.phase === "warm");
			return {
				expectedProvider,
				resourceId: profile.resourceId,
				version: profile.version,
				title: profile.title,
				resetEqual,
				...(observer ? { maskResetEqual } : {}),
				timing: {
					nativeColdMs: metrics[0].nativeMs,
					candidateSetupMs,
					candidateColdMs: candidateSetupMs + metrics[0].candidateMs,
					warmFrames: warm.length,
					nativeWarmMeanMs:
						warm.reduce((total, m) => total + m.nativeMs, 0) / warm.length,
					candidateWarmMeanMs:
						warm.reduce((total, m) => total + m.candidateMs, 0) / warm.length,
				},
				passed: resetEqual && maskResetEqual && metrics.every((m) => m.passed),
				metrics,
			};
		} finally {
			await Promise.allSettled([session.dispose(), oracle?.dispose()]);
		}
	},
});
const result = {
	source: values.video ?? values.source,
	width,
	height,
	orientation:
		width === height ? "square" : width > height ? "landscape" : "portrait",
	firstFrameSha256: hash({ bytes: portrait }),
	...(motion
		? {
				sourceSha256: motion.sourceSha256,
				fps: motion.fps,
				startFrame: motion.startFrame,
				motionMae: motion.motionMae,
				motionFrames: motion.frames.length,
			}
		: {}),
	configuredProvider,
	expectedProvider:
		new Set(results.map(({ expectedProvider }) => expectedProvider)).size === 1
			? results[0].expectedProvider
			: "mixed",
	modelReplacement: independent,
	sharedMask: false,
	seconds: (Date.now() - started) / 1000,
	results,
};
await writeFile(
	join(output, "lifecycle.json"),
	JSON.stringify(result, null, 2)
);
console.log(JSON.stringify(result));
if (results.some((r) => !r.passed)) process.exitCode = 1;
