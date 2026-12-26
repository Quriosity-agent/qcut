// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	rigLighting,
	rigSurface,
} from "../qcut-independent-effect/rig-optics.js";

function property({
	name,
	type,
	value,
}: {
	name: string;
	type: number;
	value: number[];
}) {
	const key = Buffer.from("u_" + name);
	const buffer = Buffer.alloc(2 + key.length + 8 + (type === 5 ? 8 : 16));
	buffer.writeUInt16LE(key.length);
	key.copy(buffer, 2);
	const at = 2 + key.length;
	buffer.writeUInt32LE(type, at + 4);
	if (type === 5) buffer.writeDoubleLE(value[0], at + 8);
	else
		for (const [i, v] of value.entries())
			buffer.writeFloatLE(v, at + 8 + i * 4);
	return buffer;
}
describe("refractive accessory materials", () => {
	it("keeps the effect's numeric material fields and straight alpha", () => {
		const material = Buffer.concat([
			property({ name: "Roughness", type: 5, value: [0.01] }),
			property({ name: "AlbedoColor", type: 8, value: [1, 0.25, 0.75, 0.5] }),
		]);
		expect(
			rigLighting({ material, keys: ["AlbedoColor", "Roughness"] })
		).toEqual({ u_Roughness: 0.01, u_AlbedoColor: [1, 0.25, 0.75, 0.5] });
		expect(() => rigLighting({ material, keys: ["Albedo"] })).toThrow();
		expect(() =>
			rigLighting({ material: material.subarray(0, -1), keys: ["AlbedoColor"] })
		).toThrow();
	});
	it("rejects non-numeric and nonfinite light parameters", () => {
		for (const type of [0, 5, 8]) {
			const material = property({ name: "Light", type, value: [Number.NaN] });
			expect(() => rigLighting({ material, keys: ["Light"] })).toThrow();
		}
	});
	it("links the model normal with the camera view and keeps the original program separate", () => {
		const bytes = Buffer.from(
			"precision highp float; varying vec3 varWorldNormal; uniform mat4 u_View; void main(void){gl_FragColor=vec4(varWorldNormal,1.);}"
		);
		const program = rigSurface({
			bytes,
			view: true,
			clip: "if(part==0)discard;",
		});
		expect(program.match(/void main\(/g)).toHaveLength(1);
		expect(program).toContain("in vec3 varWorldNormal;");
		expect(program).toContain("const mat4 u_View=");
		expect(program.indexOf("if(part==0)discard;")).toBeLessThan(
			program.lastIndexOf("renderPart();")
		);
	});
});
