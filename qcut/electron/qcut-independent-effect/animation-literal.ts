export interface AnimationTable {
	[key: string]: AnimationValue;
}
export type AnimationValue =
	| number
	| boolean
	| string
	| AnimationValue[]
	| AnimationTable;
function invalid(): never {
	throw new Error("Invalid literal animation data.");
}

export function table(value: AnimationValue | undefined): AnimationTable {
	if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
	return value;
}
export function list(value: AnimationValue | undefined) {
	if (!Array.isArray(value)) invalid();
	return value;
}
export function numbers(value: AnimationValue | undefined): number[] {
	const data = list(value);
	if (!data.every((n): n is number => typeof n === "number")) invalid();
	return data;
}

// Read a named constant in a pinned script. No script, expression or function is evaluated.
export function readAnimationLiteral({
	text,
	name,
	indexedLists = false,
}: {
	text: string;
	name: string;
	indexedLists?: boolean;
}) {
	if (text.length > 2_097_152 || !/^[a-zA-Z_]\w{0,63}$/.test(name)) invalid();
	const start = new RegExp("\\blocal\\s+" + name + "\\s*=\\s*(?=\\{)").exec(
		text
	);
	if (!start) invalid();
	const token =
		/\s+|--[^\n]*|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|Amaz\.(?:Vector[234]f|Color)\b|[a-zA-Z_]\w*|"[^"\\\r\n]*"|'[^'\\\r\n]*'|[{}[\],;=()]/y;
	let cursor = start.index + start[0].length;
	let budget = 200000;
	function peek() {
		while (budget > 0) {
			budget -= 1;
			token.lastIndex = cursor;
			const match = token.exec(text);
			if (!match) invalid();
			if (!/^\s|^--/.test(match[0])) return match[0];
			cursor = token.lastIndex;
		}
		return invalid();
	}
	function take() {
		const part = peek();
		cursor += part.length;
		return part;
	}
	function requireToken({ value }: { value: string }) {
		if (take() !== value) invalid();
	}
	function read({ depth }: { depth: number }): AnimationValue {
		if (depth > 24) invalid();
		const part = take();
		const vector = /^Amaz\.Vector([234])f$/.exec(part);
		if (part === "Amaz.Color" || vector) {
			const arity = vector ? Number(vector[1]) : 4;
			requireToken({ value: "(" });
			const components: number[] = [];
			for (let index = 0; index < arity; index++) {
				if (index) requireToken({ value: "," });
				const component = Number(take());
				if (!Number.isFinite(component)) return invalid();
				components.push(component);
			}
			requireToken({ value: ")" });
			return components;
		}
		if (part === "true" || part === "false") return part === "true";
		if (part.startsWith('"') || part.startsWith("'")) return part.slice(1, -1);
		if (part !== "{") {
			const number = Number(part);
			return Number.isFinite(number) ? number : invalid();
		}
		const fields: AnimationTable = Object.create(null);
		const items: AnimationValue[] = [];
		let keyed = false;
		let indexed = false;
		while (peek() !== "}") {
			const first = peek();
			if (
				first === "[" ||
				(/^[a-zA-Z_]/.test(first) &&
					!first.startsWith("Amaz.") &&
					first !== "true" &&
					first !== "false")
			) {
				const key = take() === "[" ? read({ depth: depth + 1 }) : first;
				if (first === "[") requireToken({ value: "]" });
				requireToken({ value: "=" });
				if (indexedLists && typeof key === "number") {
					if (keyed || (!indexed && items.length) || key !== items.length + 1)
						invalid();
					indexed = true;
					items.push(read({ depth: depth + 1 }));
				} else {
					if (
						items.length ||
						typeof key !== "string" ||
						Object.hasOwn(fields, key)
					)
						invalid();
					keyed = true;
					fields[key] = read({ depth: depth + 1 });
				}
			} else {
				if (keyed || indexed) invalid();
				items.push(read({ depth: depth + 1 }));
			}
			const sep = peek();
			if (sep === "," || sep === ";") take();
			else if (sep !== "}") invalid();
		}
		take();
		return keyed ? fields : items;
	}
	return read({ depth: 0 });
}
