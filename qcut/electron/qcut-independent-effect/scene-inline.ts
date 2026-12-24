import { adaptLumiFragment } from "./lumi-material.js";
import { planeUniforms } from "./scene-material.js";
import { fragment } from "./seek-graph.js";

export function inlineMaterial({
	text,
	index = 0,
	replace,
}: {
	text: string;
	index?: number;
	replace?: Record<string, string>;
}) {
	// Only literal shader blocks from the verified revision are compiled.
	const materials = [
		...text.matchAll(/\bfragmentShader\s*[:=]\s*\x60([^\x60]+)\x60/g),
	];
	const match = materials[index];
	if (!match || match[1].includes("${"))
		throw new Error("Missing literal scene material.");
	const body = text.slice(
		index
			? (materials[index - 1].index ?? 0) + materials[index - 1][0].length
			: 0,
		match.index
	);
	const uniforms = planeUniforms({ text: body });
	for (const [, key, n] of body.matchAll(
		/(\w+):\{value:new THREE\.Color\((\d+)\)\}/g
	)) {
		const color = Number(n);
		if (!Number.isSafeInteger(color) || color > 0xffffff)
			throw new Error("Invalid scene color.");
		uniforms[key] = [
			(color >> 16) / 255,
			((color >> 8) & 255) / 255,
			(color & 255) / 255,
		];
	}
	return {
		source: fragment({ bytes: Buffer.from(match[1]), replace }),
		uniforms,
	};
}

export function postMaterial({
	text,
	names,
}: {
	text: string;
	names: readonly string[];
}) {
	let source = adaptLumiFragment({ text });
	const slots = ["qClock", "qExtra"];
	if (names.length > slots.length * 4)
		throw new Error("Too many animated scene parameters.");
	for (const [k, name] of names.entries()) {
		const declaration = "uniform float " + name + ";";
		if (!/^\w+$/.test(name) || !source.includes(declaration))
			throw new Error("Missing animated scene parameter.");
		source = source.replace(
			declaration,
			"\n#define " + name + " " + slots[k >> 2] + "." + "xyzw"[k % 4] + "\n"
		);
	}
	return source.replace(
		"#version 410 core",
		"#version 410 core\nuniform vec4 " + slots.join(",") + ";"
	);
}
