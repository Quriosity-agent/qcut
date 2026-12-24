// @vitest-environment node
import { describe, it, expect } from "vitest";
import { yawTriangles } from "../qcut-independent-effect/layer-yaw-edges.js";
import { roundedEdges } from "../qcut-independent-effect/layer-orbit.js";

const declaration = "vec4 _f7(";
const directions = "vec3 _404=_p3 - _p2;vec3 _408=_p4 - _p2;";
const calls = [0, 1, 2, 3].map(
	(index) => "_t2" + index + "=_f7(camera,ray,o,a,b);"
);
const source = declaration + directions + calls.join("");

describe("shared yaw edges", () => {
	it("preserves the tiny residuals on the shared edge of a tilted photo", () => {
		const pose = [
			0.004835828207433224, 0, -1.573065996170044, 1, -0.15477821230888367,
			-0.5407863855361938, 0.9613980054855347, -0.2751612663269043,
		];
		expect(yawTriangles({ pose })).toEqual([
			1.5526179075241089,
			-10,
			3.8347978591918945,
			-3.0955543518066406,
			0,
			-10.815727233886719,
			-(2 ** -24),
			20.000009536743164,
			2 ** -22,
			1.5526078939437866,
			10,
			3.8347978591918945,
			-3.0955543518066406,
			-20.000009536743164,
			-10.815727233886719,
			-3.0955543518066406,
			0,
			-10.815727233886719,
		]);
	});
	it("uses one origin per triangle and reverses the edge order on back faces", () => {
		const text = roundedEdges({ source, spatial: true });
		expect(text).toContain("uniform vec3 qCorners[6];");
		for (const [index, order] of [
			[0, 1, 2],
			[3, 4, 5],
			[0, 2, 1],
			[3, 5, 4],
		].entries()) {
			expect(text).toContain(
				"_t2" +
					index +
					"=_f7(camera,ray," +
					order.map((k) => "qCorners[" + k + "]").join(",") +
					");"
			);
		}
	});
	it("leaves flat planes on the existing clock path", () => {
		const text = roundedEdges({ source });
		expect(text).not.toContain("qCorners");
		expect(text).toContain("_t21=_f7(camera,ray,o,a-o,b-o);");
		expect(text).toContain(
			"_t22=_f7(camera,ray,o,vec3(qExtra.zw,0.),vec3(qClock.xy,0.));"
		);
	});
	it("rejects partial translations instead of dropping a winding", () => {
		for (const bad of [
			directions + calls.join(""),
			declaration + calls.join(""),
			source.replace(calls[2], ""),
		])
			expect(() => roundedEdges({ source: bad, spatial: true })).toThrow(
				/Missing orbit/
			);
	});
});
