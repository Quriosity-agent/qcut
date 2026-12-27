// @vitest-environment node
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, it, expect } from "vitest";
import {
	CAMERA_BYTES,
	decodePanelFaces,
	panelSlotCount,
} from "../qcut-independent-effect/effect-landmarks.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { liquifyOverlay } from "../qcut-independent-effect/liquify-overlay.js";
import { LIQUIFY_PROFILES } from "../qcut-independent-effect/liquify-presets.js";
import {
	contourIndices,
	contourPass,
	contourTexture,
} from "../qcut-independent-effect/panel-contour.js";
import {
	panelIdentity,
	panelResources,
	panelMeshBytes,
	panelVertexCount,
} from "../qcut-independent-effect/panel-packet.js";
import { faceAlignment } from "../qcut-independent-effect/vision-capture.js";

const canvas = { width: 480, height: 640 };
const pose = {
	points: [
		{ x: 110, y: 100 },
		{ x: 370, y: 530 },
	],
	camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, -60],
};
function topology() {
	const raw = Buffer.alloc(12 + 1803 * 2);
	Buffer.from("5f2c286b16000000", "hex").copy(raw);
	raw.writeUInt32LE(1803, 8);
	for (let j = 6; j < 1803; j++) raw.writeUInt16LE(j % 311, 12 + j * 2);
	return raw;
}
describe("three-person contour panels", () => {
	it("requires all three sized beauty artifacts before enabling contours", () => {
		const root = mkdtempSync(join(tmpdir(), "qcut-contour-"));
		try {
			const scene = { file: join(root, "main.scene"), sha256: "1".repeat(64) };
			expect(panelResources({})).toBeUndefined();
			expect(panelResources({ root })).toBeUndefined();
			expect(() => panelIdentity({ root, scene })).toThrow("Missing panel");
			writeFileSync(scene.file, "scene");
			for (const [name, size] of [
				["face-shape-v1.npz", 3098],
				["slimface-mesh-v1.npz", 8200],
				["youtai-v1.npz", 5452],
			] as const) {
				writeFileSync(join(root, name), Buffer.alloc(size - 1));
				expect(panelResources({ root })).toBeUndefined();
				writeFileSync(join(root, name), Buffer.alloc(size));
			}
			expect(panelIdentity({ root, scene })).toHaveLength(4);
			expect(() =>
				panelIdentity({ root, scene: { ...scene, sha256: "" } })
			).toThrow("Missing panel");
			expect(panelResources({ root: scene.file })).toBeUndefined();
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
	it("keeps the authored program order and shares the static flower across three ranked faces", () => {
		const profile = LIQUIFY_PROFILES.find(({ overlay }) => overlay === "wilt");
		if (!profile) throw new Error("Missing flower profile.");
		expect(faceAlignment({ profile })).toBe("projected");
		expect(profile.scene).toMatchObject({
			firstProgram: 1,
			secondProgram: 0,
			directory: "AmazingFeature_reshape",
		});
		expect(profile.streams.map(({ strips }) => strips[0].frames)).toEqual([1]);
		const draw = liquifyOverlay({ profile, ...canvas });
		const sample = { ...pose, peers: [pose, pose, pose, pose] };
		const { planes, indices } = draw({ sample, seconds: 2 });
		expect(indices).toEqual([0]);
		expect(planes).toHaveLength(27);
		expect(planes.slice(0, 9)).toEqual(planes.slice(18));
		expect(draw({ sample: null, seconds: 0 }).planes).toEqual(
			Array<number>(27).fill(0)
		);
	});
	it("validates contour size, missing face slots and non-finite values", () => {
		const offset = panelSlotCount * CAMERA_BYTES;
		const bytes = Buffer.alloc(offset + panelSlotCount * panelMeshBytes);
		const decode = () =>
			decodePanelFaces({ bytes, projected: true, mesh: true });
		expect(decode()).toBeNull();
		bytes.writeFloatLE(1, offset);
		expect(decode).toThrow("contour packet");
		bytes.writeFloatLE(1);
		expect(decode()?.contour?.readFloatLE()).toBe(1);
		bytes.writeFloatLE(Number.NaN, offset + 4);
		expect(decode).toThrow("Non-finite");
		expect(() =>
			decodePanelFaces({
				bytes: bytes.subarray(0, -4),
				projected: true,
				mesh: true,
			})
		).toThrow("packet size");
		expect(() =>
			decodePanelFaces({ bytes, projected: false, mesh: true })
		).toThrow("packet size");
	});
	it("reserves the canvas corners and bounds every index to a single subject", () => {
		const bytes = topology();
		const indices = contourIndices({ bytes });
		expect(indices.readUInt16LE(12)).toBe(10);
		expect(indices.readUInt16LE(620)).toBe(314);
		expect(() => contourIndices({ bytes: bytes.subarray(0, -1) })).toThrow(
			"topology"
		);
		expect(() =>
			contourIndices({ bytes: Buffer.concat([bytes, bytes]) })
		).toThrow("topology");
		bytes.writeUInt16LE(panelVertexCount, bytes.length - 2);
		expect(() => contourIndices({ bytes })).toThrow("index");
	});
	it("clears missing rows and rejects a partial subject before rendering", () => {
		const graph = layerGraph(canvas);
		const indices = contourIndices({ bytes: topology() });
		const stage = contourPass({ graph, ...canvas, indices, surface: -3 });
		expect(stage.output).toBe(3);
		expect(contourTexture.width * contourTexture.height * 4).toBe(
			panelMeshBytes * 3
		);
		expect(() => stage.encode({ sample: pose })).toThrow(
			"Invalid panel contour"
		);
		const contour = Buffer.alloc(panelMeshBytes);
		contour.writeFloatLE(0.75);
		const data = stage.encode({ sample: { ...pose, contour } });
		expect(data.readFloatLE()).toBe(0.75);
		expect(data.subarray(panelMeshBytes)).toEqual(
			Buffer.alloc(panelMeshBytes * 2)
		);
		expect(stage.encode({ sample: null })).toEqual(
			Buffer.alloc(panelMeshBytes * 3)
		);
	});
});
