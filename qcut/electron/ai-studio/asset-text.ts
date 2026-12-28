const MAX_TEXT_LENGTH = 200;

const LOCATION_PATTERNS = [
	/:\/\//,
	/\\/,
	/%(?:2f|3a|5c)/i,
	/\bdata:[\w.+-]+\//i,
	// A path that starts at a root or home folder, also after "path=" or a quote.
	/(?:^|[\s"'`=:,;<>()[\]{}|])~?\/[^\s/]/,
	/(?:^|[^\w.])\.{1,2}\//,
	/\b[a-z]:\//i,
	// host.example/file, and any signed query even without its host.
	/[\w-]\.[a-z]{2,}(?::\d+)?\/\S/i,
	/[?&][\w.~-]+=\S/,
	// Three or more joined segments with a letter: folders, not "1/2" or a date.
	/[^\s/]+\/[^\s/]+\/[^\s/]*\p{L}/u,
];

/** True for text that is, or contains, a URL or a file system path. */
export function hasLocation(text: string) {
	// Full-width and invisible characters must not disguise a location.
	const plain = text.normalize("NFKC").replace(/\p{Cf}/gu, "");
	return LOCATION_PATTERNS.some((pattern) => pattern.test(plain));
}

/** Display text from the manifest. Dropped whole if it holds a location. */
export function cleanText(value: unknown) {
	if (typeof value !== "string") return;
	const text = value.replace(/\p{Cc}/gu, "").trim();
	// Two code units per character at most, so a huge value is never expanded.
	const start = text.slice(0, MAX_TEXT_LENGTH * 2);
	if (hasLocation(start)) return;
	return (
		Array.from(start).slice(0, MAX_TEXT_LENGTH).join("").trim() || undefined
	);
}

/** An ID is used whole or not at all: a shortened one could equal another. */
export function isSafeId(value: unknown): value is string {
	return (
		typeof value === "string" &&
		value.length > 0 &&
		value.length <= MAX_TEXT_LENGTH &&
		value === value.trim() &&
		!/\p{Cc}/u.test(value) &&
		!hasLocation(value)
	);
}
