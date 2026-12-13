/**
 * JSON text that a value cannot be turned into, and why.
 *
 * V8 holds a string of at most 2^29 − 24 characters (about 512 MB), and
 * `JSON.stringify` throws a bare `RangeError: Invalid string length` past
 * it. The editor API's answers and the CLI's output go through here, so a
 * value that large is reported as what it is, with the part of it that
 * holds the bulk.
 */

type JsonRecord = Record<string, unknown>;

/** Lists shorter than this are not what makes a value too large. */
const HEAVY_LIST_LENGTH = 1024;
/** About what a number takes as JSON text, with its comma. */
const NUMBER_JSON_SIZE = 19;

/**
 * About how many characters a list of plain values takes as JSON. A list of
 * numbers is not walked: its length says enough. A list of strings is as
 * large as its strings, however few they are.
 */
function plainListSize(list: readonly unknown[]): number {
	if (typeof list[0] !== "string") return list.length * NUMBER_JSON_SIZE;
	let size = 0;
	for (const item of list) {
		size += typeof item === "string" ? item.length + 3 : NUMBER_JSON_SIZE;
	}
	return size;
}

/** A value's JSON text would not fit in one string. */
export class OversizedJsonError extends Error {
	constructor(message: string, options?: { cause?: unknown }) {
		super(message, options);
		this.name = "OversizedJsonError";
	}
}

function isStringLengthError(error: unknown): boolean {
	return (
		error instanceof RangeError && /invalid string length/i.test(error.message)
	);
}

/**
 * Where the bulk of `value` is: its long lists of plain values and its long
 * strings, added up by where they sit (`tracks[].elements[].name`). The
 * heaviest place first, by the text each would take: `items` counts a
 * list's values, which says little about a list of long strings.
 */
export function heaviestJsonParts({
	value,
}: {
	value: unknown;
}): Array<{ path: string; count: number; items: number }> {
	const totals = new Map<
		string,
		{ count: number; items: number; size: number }
	>();
	const seen = new Set<object>();
	const note = (path: string, items: number, size: number) => {
		const total = totals.get(path) ?? { count: 0, items: 0, size: 0 };
		total.count += 1;
		total.items += items;
		total.size += size;
		totals.set(path, total);
	};
	const visit = (node: unknown, path: string) => {
		if (typeof node === "string") {
			if (node.length >= HEAVY_LIST_LENGTH) {
				note(`${path} (text)`, node.length, node.length);
			}
			return;
		}
		if (typeof node !== "object" || node === null) return;
		if (Array.isArray(node)) {
			if (node.length >= HEAVY_LIST_LENGTH && typeof node[0] !== "object") {
				// Counted each time it is reached: JSON writes it out each time.
				note(path, node.length, plainListSize(node));
				return;
			}
			for (const item of node) visit(item, `${path}[]`);
			return;
		}
		// A value that contains itself cannot be written at all; stop there.
		if (seen.has(node)) return;
		seen.add(node);
		for (const [key, item] of Object.entries(node as JsonRecord)) {
			visit(item, path ? `${path}.${key}` : key);
		}
		seen.delete(node);
	};
	visit(value, "");
	return [...totals.entries()]
		.sort(([, left], [, right]) => right.size - left.size)
		.map(([path, { count, items }]) => ({ path, count, items }));
}

/** What to tell whoever asked for a value that is too large to write. */
export function describeOversizedJson({
	value,
	what,
}: {
	value: unknown;
	/** What the value is, e.g. "The timeline" or "This command's result". */
	what: string;
}): string {
	const [heaviest] = heaviestJsonParts({ value });
	const where = heaviest
		? ` Most of it is in ${heaviest.path || "the value itself"}: ${heaviest.count.toLocaleString("en-US")} of them, ${heaviest.items.toLocaleString("en-US")} ${heaviest.path.endsWith("(text)") ? "characters" : "values"} in all.`
		: "";
	const lutHint = heaviest?.path.endsWith("cube.values")
		? " Those are 3D LUTs stored in each clip's own grade: put the LUT on one adjustment layer instead, or take it off the clips with `editor element color --lut-clear`."
		: "";
	return `${what} is too large to write as JSON: the text would pass the 512 MB a single string can hold.${where}${lutHint}`;
}

/**
 * `JSON.stringify`, with a value that is too large reported as an
 * `OversizedJsonError` that says where its bulk is.
 */
export function stringifyJson({
	value,
	what,
	indent,
}: {
	value: unknown;
	what: string;
	indent?: number;
}): string {
	try {
		return JSON.stringify(value, null, indent);
	} catch (error) {
		if (!isStringLengthError(error)) throw error;
		throw new OversizedJsonError(describeOversizedJson({ value, what }), {
			cause: error,
		});
	}
}

/**
 * JSON text for a person to read: indented, or on one line when the
 * indented text would not fit in a string (indentation more than doubles a
 * long list of numbers). Still too large is an `OversizedJsonError`.
 */
export function stringifyJsonForReading({
	value,
	what,
}: {
	value: unknown;
	what: string;
}): { text: string; indented: boolean } {
	try {
		return { text: JSON.stringify(value, null, 2), indented: true };
	} catch (error) {
		if (!isStringLengthError(error)) throw error;
	}
	return { text: stringifyJson({ value, what }), indented: false };
}
