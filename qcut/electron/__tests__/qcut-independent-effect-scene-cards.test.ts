// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	cardCamera,
	cardFrame,
} from "../qcut-independent-effect/scene-card-camera.js";
import {
	kineticFrame,
	corridorFrame,
	cylinderFrame,
	cardGraph,
} from "../qcut-independent-effect/scene-cards.js";
import {
	sceneFaces,
	sceneFocalLength,
} from "../qcut-independent-effect/scene-surface.js";

describe("moving card scenes", () => {
	it("validates the face count before allocating indexed geometry", () => {
		for (const count of [0, -1, 1.5, 129, NaN])
			expect(() => sceneFaces({ count })).toThrow();
		const { points, indices } = sceneFaces({ count: 11 });
		expect(points.byteLength).toBe(11 * 4 * 4 * 4);
		expect(indices.byteLength).toBe(11 * 6 * 2);
		expect(indices.readUInt16LE(indices.length - 4)).toBe(43);
	});
	it("projects a square straight ahead and keeps signed depth after passing it", () => {
		const front = cardCamera()({});
		expect(front[0]).toBe(sceneFocalLength);
		expect(front[5]).toBe(sceneFocalLength);
		expect(front[10]).toBe(10);
		expect(cardCamera({ z: -10, targetZ: -20 })({})[10]).toBe(-10);
		expect(() => cardCamera({ z: 0 })).toThrow();
		expect(() => cardCamera({ x: NaN })).toThrow();
	});
	it("sorts by projected distance with a stable order for coplanar cards", () => {
		const cards = [{ x: 1 }, { x: 2 }, { z: -20 }, { x: -3 }];
		const rows = cardFrame({ cards, camera: cardCamera() });
		expect([0, 12, 24, 36].map((i) => rows[i + 10])).toEqual([30, 10, 10, 10]);
		expect(rows[14]).toBeCloseTo(sceneFocalLength);
		expect(rows[26]).toBeCloseTo(sceneFocalLength * 2);
		expect(rows[38]).toBeCloseTo(-sceneFocalLength * 3);
	});
	it("keeps the corridor's two main cards distinct from the six side cards", () => {
		const intro = corridorFrame({ ms: 0 });
		expect(intro[3]).toBeCloseTo(0.2);
		expect(intro[10]).toBeCloseTo(90);
		expect(intro[19]).toBe(0);
		expect(corridorFrame({ ms: 2950 })[10]).toBeCloseTo(10);
		const b = kineticFrame({ ms: 2000 });
		expect(b[11]).toBe(30);
		expect(b[71]).toBe(5);
		expect(kineticFrame({ ms: 3000 })[71]).toBe(10);
	});
	it("reproduces the full spiral and card fold on reverse seeks", () => {
		for (const sample of [kineticFrame, corridorFrame, cylinderFrame]) {
			const mid = sample({ ms: 1380 });
			for (const ms of [0, 99, 100, 260, 1400, 1500, 2350, 2500, 2890, 3000]) {
				const data = sample({ ms });
				expect(data.every(Number.isFinite)).toBe(true);
				for (let j = 22; j < data.length; j += 12)
					expect(data[j]).toBeLessThanOrEqual(data[j - 12]);
			}
			expect(sample({ ms: 1380 })).toEqual(mid);
		}
		expect(cylinderFrame({ ms: 0 })).toHaveLength(11 * 12);
	});
	it("clears depth with the scene's own alpha and uses a single indexed draw", () => {
		const text =
			"fragmentShader:`varying vec2 uv;void main(){gl_FragColor=vec4(1.0);}`";
		for (const kind of [
			"card-corridor",
			"folding-cylinder",
			"kinetic-cards",
		] as const) {
			const graph = cardGraph({
				width: 540,
				height: 960,
				kind,
				text,
				values: [],
			});
			const [surface, last] = graph.passes;
			expect(surface.depthClear).toBe(
				kind === "kinetic-cards" ? "black" : "transparent"
			);
			expect(surface.vectorTracks?.[0].count).toBe(
				(surface.mesh?.vertices ?? 0) * 0.75
			);
			expect(last.inputs).toEqual({ original: 0, rendered: 1 });
			expect(graph.passes).toHaveLength(2);
		}
	});
});
