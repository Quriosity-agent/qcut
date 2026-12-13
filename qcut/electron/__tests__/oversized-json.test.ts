/**
 * A value too large to write as JSON is reported as that, with where its
 * bulk is, by the editor API's router and by the CLI's output; neither
 * hands on V8's bare "Invalid string length".
 */
import { EventEmitter } from "node:events";
import type * as http from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRouter } from "../claude/utils/http-router.js";
import {
	OversizedJsonError,
	describeOversizedJson,
	heaviestJsonParts,
	stringifyJson,
	stringifyJsonForReading,
} from "../claude/utils/oversized-json.js";
import { emitJsonResult } from "../native-pipeline/cli/json-output.js";

vi.mock("electron", () => ({
	app: { getPath: vi.fn(() => "/mock"), getVersion: vi.fn(() => "0.0.1") },
	ipcMain: { handle: vi.fn(), on: vi.fn(), once: vi.fn() },
	BrowserWindow: { getAllWindows: vi.fn(() => []) },
}));

/**
 * Stands in for a value whose JSON text passes V8's string limit: writing
 * it throws what `JSON.stringify` throws there. `failures` attempts fail,
 * so 1 is a value only its indented text is too long for.
 */
function tooLarge({ failures = Number.POSITIVE_INFINITY } = {}) {
	let attempts = 0;
	return {
		toJSON() {
			attempts += 1;
			if (attempts <= failures) throw new RangeError("Invalid string length");
			return { fits: true };
		},
	};
}

/** A timeline of clips that each hold their own 3D LUT. */
function gradedTimeline({ clips }: { clips: number }) {
	return {
		name: "Film",
		tracks: [
			{
				id: "main",
				elements: Array.from({ length: clips }, (_, index) => ({
					id: `clip-${index}`,
					name: "x".repeat(8),
					color: {
						lut: {
							cube: { size: 16, values: new Array(16 ** 3 * 3).fill(0.5) },
						},
					},
				})),
			},
		],
	};
}

describe("where a value's bulk is", () => {
	it("adds long lists up by where they sit, the heaviest first", () => {
		const parts = heaviestJsonParts({
			value: {
				...gradedTimeline({ clips: 3 }),
				notes: "n".repeat(5000),
			},
		});
		expect(parts[0]).toEqual({
			path: "tracks[].elements[].color.lut.cube.values",
			count: 3,
			items: 3 * 16 ** 3 * 3,
		});
		expect(parts[1]).toEqual({ path: "notes (text)", count: 1, items: 5000 });
	});

	it("counts a list once for every place it is written", () => {
		const shared = new Array(2000).fill(1);
		expect(
			heaviestJsonParts({ value: { a: { values: shared }, b: [shared] } })
		).toEqual([
			{ path: "a.values", count: 1, items: 2000 },
			{ path: "b[]", count: 1, items: 2000 },
		]);
	});

	it("ranks a list of long strings by its text, not by how many it holds", () => {
		// 1024 strings of 600,000 characters are what overflows, though a
		// note of 2,000 characters holds more "items" than the list.
		const label = "x".repeat(600_000);
		const parts = heaviestJsonParts({
			value: {
				notes: "n".repeat(2000),
				labels: new Array(1024).fill(label),
			},
		});
		expect(parts[0]).toEqual({ path: "labels", count: 1, items: 1024 });
		expect(parts[1]).toEqual({ path: "notes (text)", count: 1, items: 2000 });
		expect(
			describeOversizedJson({
				value: { notes: "n".repeat(2000), labels: new Array(1024).fill(label) },
				what: "This command's result",
			})
		).toContain("Most of it is in labels: 1 of them, 1,024 values in all.");
	});

	it("counts long strings wherever they sit in a list", () => {
		// A number first, then the strings that make up nearly all of it.
		const mixed = [0, ...new Array(1023).fill("x".repeat(600_000))];
		const parts = heaviestJsonParts({
			value: { notes: "n".repeat(20_000), mixed },
		});
		expect(parts.map((part) => part.path)).toEqual(["mixed", "notes (text)"]);
		expect(parts[0]).toEqual({ path: "mixed", count: 1, items: 1024 });
	});

	it("names the place and, for clips' own LUTs, what to do about it", () => {
		expect(
			describeOversizedJson({
				value: gradedTimeline({ clips: 47 }),
				what: "The timeline",
			})
		).toBe(
			"The timeline is too large to write as JSON: the text would pass the 512 MB a single string can hold. Most of it is in tracks[].elements[].color.lut.cube.values: 47 of them, 577,536 values in all. Those are 3D LUTs stored in each clip's own grade: put the LUT on one adjustment layer instead, or take it off the clips with `editor element color --lut-clear`."
		);
		expect(describeOversizedJson({ value: { ok: true }, what: "It" })).toBe(
			"It is too large to write as JSON: the text would pass the 512 MB a single string can hold."
		);
	});
});

describe("writing JSON that may be too large", () => {
	it("reports the string limit as an oversized value, not as V8 words it", () => {
		let thrown: unknown;
		try {
			stringifyJson({
				value: { ...gradedTimeline({ clips: 2 }), rest: tooLarge() },
				what: "The timeline",
			});
		} catch (error) {
			thrown = error;
		}
		expect(thrown).toBeInstanceOf(OversizedJsonError);
		const { message } = thrown as Error;
		expect(message).toContain("The timeline is too large to write as JSON");
		expect(message).toContain("tracks[].elements[].color.lut.cube.values");
		expect(message).not.toContain("Invalid string length");
	});

	it("leaves any other failure as it is", () => {
		const loop: Record<string, unknown> = {};
		loop.self = loop;
		expect(() => stringifyJson({ value: loop, what: "It" })).toThrow(TypeError);
	});

	it("prints on one line what is only too long when indented", () => {
		expect(
			stringifyJsonForReading({ value: { a: [1, 2] }, what: "It" })
		).toEqual({ text: '{\n  "a": [\n    1,\n    2\n  ]\n}', indented: true });
		expect(
			stringifyJsonForReading({ value: tooLarge({ failures: 1 }), what: "It" })
		).toEqual({ text: '{"fits":true}', indented: false });
		expect(() =>
			stringifyJsonForReading({ value: tooLarge(), what: "This result" })
		).toThrow(/This result is too large to write as JSON/);
	});
});

function request(url: string): http.IncomingMessage {
	const req = new EventEmitter() as http.IncomingMessage;
	req.method = "GET";
	req.url = url;
	req.headers = {};
	process.nextTick(() => req.emit("end"));
	return req;
}

function response() {
	const res = {
		status: 0,
		body: "",
		headersSent: false,
		writableEnded: false,
		writeHead(status: number) {
			res.status = status;
			res.headersSent = true;
		},
		end(body?: string) {
			res.body = body ?? "";
			res.writableEnded = true;
		},
	};
	return res;
}

describe("the editor API's answer", () => {
	it("answers with an error when its result is too large, instead of headers and no body", async () => {
		const router = createRouter();
		router.get("/api/claude/timeline/:projectId", async () => ({
			...gradedTimeline({ clips: 2 }),
			rest: tooLarge(),
		}));
		const res = response();
		await router.handle(
			request("/api/claude/timeline/p1"),
			res as unknown as http.ServerResponse
		);
		expect(res.writableEnded).toBe(true);
		expect(res.status).toBe(500);
		const answer = JSON.parse(res.body);
		expect(answer.success).toBe(false);
		expect(answer.error).toContain("The answer is too large to write as JSON");
		expect(answer.error).toContain(
			"data.tracks[].elements[].color.lut.cube.values"
		);
		expect(answer.error).not.toContain("Invalid string length");
		expect(typeof answer.correlationId).toBe("string");
	});
});

describe("the CLI's --json result", () => {
	afterEach(() => {
		process.exitCode = undefined;
		vi.restoreAllMocks();
	});

	function printed(run: () => void): unknown[] {
		const chunks: string[] = [];
		vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
			chunks.push(String(chunk));
			return true;
		});
		run();
		return chunks.map((chunk) => JSON.parse(chunk));
	}

	it("prints a result on one line when its indented text would not fit", () => {
		const [envelope] = printed(() =>
			emitJsonResult("editor:timeline:export", {
				success: true,
				data: tooLarge({ failures: 1 }),
			})
		);
		expect(envelope).toMatchObject({
			status: "ok",
			data: { command: "editor:timeline:export", data: { fits: true } },
		});
		expect(process.exitCode).toBeUndefined();
	});

	it("says a result is too large to print, in the error envelope", () => {
		const [envelope] = printed(() =>
			emitJsonResult(
				"editor:timeline:export",
				{ success: true, data: tooLarge() },
				{ command_id: "cmd-1" }
			)
		);
		expect(envelope).toMatchObject({
			status: "error",
			code: "editor:timeline:export:result-too-large",
			command_id: "cmd-1",
		});
		expect((envelope as { error: string }).error).toContain(
			"This command's result is too large to write as JSON"
		);
		expect(process.exitCode).toBe(1);
	});
});
