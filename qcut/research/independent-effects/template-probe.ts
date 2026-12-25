// bun research/independent-effects/template-probe.ts timeline.json [data.json base.rgba slot0.rgba ... slot3.rgba]
import {
	readFileSync,
	openSync,
	closeSync,
	readSync,
	fstatSync,
} from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { openCubeStream } from "../../electron/qcut-independent-effect/cube-stream.js";
import { z } from "zod";
import { createCubeProjection } from "../../electron/qcut-independent-effect/cube-projection.js";
import { compositeCube } from "../../electron/qcut-independent-effect/cube-raster.js";
import { planMultiInput } from "../../electron/qcut-independent-effect/multi-input-plan.js";

const integer = z.number().int().safe();
const span = z.object({
	seqIn: integer,
	seqOut: integer,
	layer: integer,
	visible: z.boolean().optional(),
});
const size = z.object({
	width: integer.positive().max(4096),
	height: integer.positive().max(4096),
});
const timeline = z.object({
	effect: span.extend({
		effectId: z.string(),
		packageHash: z.string(),
		instance: integer.nonnegative(),
		parentId: z.string().min(1).optional(),
		controls: z.record(z.string(), z.number().finite()).optional(),
	}),
	clips: z.array(
		span.extend({
			id: z.string().min(1),
			kind: z.enum([
				"video",
				"videoAudio",
				"image",
				"sequence",
				"audio",
				"effect",
			]),
			trimIn: integer,
			trimOut: integer,
		})
	),
	timeUs: integer,
	frameRate: z.number().positive().max(240).optional(),
	output: size.optional(),
	textures: z.array(size).length(4).optional(),
});

function loadJson({ file }: { file: string }): unknown {
	return JSON.parse(readFileSync(file, "utf8"));
}

function* frameNumbers({ count }: { count: number }) {
	for (let frame = 0; frame < count; frame++) yield frame;
}

function frameFile({
	file,
	width,
	height,
}: {
	file: string;
	width: number;
	height: number;
}) {
	const fd = openSync(file, "r");
	const bytes = width * height * 4;
	try {
		const stat = fstatSync(fd);
		if (!stat.isFile() || !stat.size || stat.size % bytes !== 0)
			throw new Error("Incomplete RGBA input");
		const buffer = Buffer.allocUnsafe(bytes);
		return {
			count: stat.size / bytes,
			close: () => closeSync(fd),
			read: () => {
				let offset = 0;
				while (offset < bytes) {
					const n = readSync(fd, buffer, offset, bytes - offset, null);
					if (!n) throw new Error("Unexpected end of RGBA input");
					offset += n;
				}
				return buffer;
			},
		};
	} catch (error) {
		closeSync(fd);
		throw error;
	}
}

async function renderSequence({
	files,
	output,
	textures,
	data,
	frameRate,
	speed,
	startUs,
	spanUs,
}: {
	files: string[];
	output: z.infer<typeof size>;
	textures: z.infer<typeof size>[];
	data: unknown;
	frameRate: number;
	speed: number;
	startUs: number;
	spanUs: number;
}) {
	const sources: ReturnType<typeof frameFile>[] = [];
	const controller = new AbortController();
	try {
		for (const [i, dimensions] of [output, ...textures].entries()) {
			sources.push(frameFile({ file: files[i], ...dimensions }));
		}
		const [base, ...slots] = sources;
		const at = ({ frame }: { frame: number }) =>
			startUs + Math.round((frame * 1_000_000) / frameRate);
		if (
			slots.some((slot) => slot.count !== base.count) ||
			at({ frame: base.count - 1 }) >= spanUs
		)
			throw new Error("Frame counts must agree and stay inside the effect");
		const session = await openCubeStream({
			...output,
			textures,
			data,
			speed,
			signal: controller.signal,
			readSlots: async () => slots.map((slot) => slot.read()),
		});
		try {
			// One outstanding draw keeps the five reusable input buffers valid until readback.
			const frames = Readable.from(frameNumbers({ count: base.count })).map(
				(frame: number) =>
					session.draw({
						input: base.read(),
						seconds: at({ frame }) / 1_000_000,
						duration: spanUs / 1_000_000,
					}),
				{ concurrency: 1 }
			);
			await pipeline(frames, process.stdout);
		} finally {
			await session.close();
		}
	} finally {
		controller.abort();
		for (const source of sources) source.close();
	}
}

async function probe({ args }: { args: string[] }) {
	const stream = args[0] === "--stream";
	if (stream) args = args.slice(1);
	if ((stream || args.length !== 1) && args.length !== 7)
		throw new Error(
			"Expected a timeline or a timeline, cube JSON, background and four RGBA frames"
		);
	const [file, scene, background, ...inputs] = args;
	const { effect, clips, timeUs, output, textures, frameRate } = timeline.parse(
		loadJson({ file })
	);
	const plan = planMultiInput({ effect, clips });
	const sample = plan.sample({ timeUs });
	if (args.length === 1) {
		process.stdout.write(
			JSON.stringify({ ...plan, ...sample }, null, 2) + "\n"
		);
		return;
	}
	if (
		effect.effectId !== "7649657765509467416" ||
		!output ||
		!textures ||
		sample.inputs.length !== 4 ||
		sample.inputs.includes(null)
	)
		throw new Error(
			"Cube rendering requires an active four-slot timeline and frame dimensions"
		);
	if (stream) {
		if (!frameRate) throw new Error("Streamed timelines require frameRate");
		return renderSequence({
			output,
			textures,
			files: [background, ...inputs],
			data: loadJson({ file: scene }),
			frameRate,
			speed: plan.speed,
			startUs: timeUs - effect.seqIn,
			spanUs: effect.seqOut - effect.seqIn,
		});
	}
	const project = createCubeProjection({ data: loadJson({ file: scene }) });
	const faces = project({
		...output,
		speed: plan.speed,
		seconds: (timeUs - effect.seqIn) / 1_000_000,
	});
	// Frames are already decoded at the requested source trims. Keep the original background separate.
	const rgba = compositeCube({
		background: { ...output, rgba: readFileSync(background) },
		slots: inputs.map((input, i) => ({
			...textures[i],
			rgba: readFileSync(input),
		})),
		faces,
	});
	process.stdout.write(rgba);
}
probe({ args: process.argv.slice(2) }).catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
