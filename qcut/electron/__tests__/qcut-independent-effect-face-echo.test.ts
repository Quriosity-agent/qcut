import { describe, it, expect, vi } from "vitest";
import {
	createEchoMotion,
	echoRegion,
	echoTime,
	missingEchoRegion,
	orbitEchoes,
	parseEchoTrack,
} from "../qcut-independent-effect/face-echo-motion.js";
import {
	FACE_ECHO_PROFILES,
	FACE_TRACKS,
} from "../qcut-independent-effect/face-echo-presets.js";
import { hasEchoTracks } from "../qcut-independent-effect/face-echo.js";
import { readEffectAsset } from "../qcut-independent-effect/texture-asset.js";

vi.mock("../qcut-independent-effect/texture-asset.js", () => ({
	readEffectAsset: vi.fn(async () => null),
}));

function channel({ x, y }: { x: number; y: number }) {
	return "{x=" + x + ", y=" + y + ", },";
}
function keyBytes({
	start = 0,
	count = 2,
}: {
	start?: number;
	count?: number;
} = {}) {
	const first = channel({ x: 0.25, y: 0.75 });
	const second = channel({ x: 0.5, y: 0.5 });
	return Buffer.from(
		`startFrame=${start}, frameRate=16, frameCount=${count},\r\nposition={${first}${second}\r\n\t\t},\r\nscale={${second}${first}\r\n\t\t},`
	);
}
const size = { width: 480, height: 640 };

describe("face echo materials and clocks", () => {
	it("rejects missing motion data even when the image strips are installed", async () => {
		const drift = FACE_ECHO_PROFILES[0];
		expect(await hasEchoTracks({ profile: drift })).toBe(false);
		expect(readEffectAsset).toHaveBeenCalledTimes(9);
		expect(readEffectAsset).toHaveBeenCalledWith(
			expect.objectContaining({
				effectId: drift.effectId,
				segments: ["AmazIngFeature", "lua", "heart_01.lua"],
				...FACE_TRACKS[0],
			})
		);
		const orbit = FACE_ECHO_PROFILES.find((p) => p.motion === "orbit");
		if (!orbit) throw new Error("Missing orbit profile.");
		expect(await hasEchoTracks({ profile: orbit })).toBe(true);
		expect(readEffectAsset).toHaveBeenCalledTimes(9);
	});
	it("rejects bad key counts and missing numeric channels", () => {
		for (const bytes of [
			keyBytes({ count: 1 }),
			keyBytes({ count: 180 }),
			keyBytes({ start: -129 }),
			Buffer.from("startFrame=0,frameRate=16,frameCount=1,"),
		]) {
			expect(() => parseEchoTrack({ bytes })).toThrow();
		}
	});
	it("interpolates independently, holds later layers at a terminal key and resets on rewind", () => {
		const tracks = [
			parseEchoTrack({ bytes: keyBytes() }),
			parseEchoTrack({ bytes: keyBytes({ start: 1 }) }),
		];
		const motion = createEchoMotion({
			...size,
			values: [0.5, 0.5, 0.5, 0.5],
			tracks,
		});
		expect(motion({ seconds: 0 })).toEqual([-0.5, -0.5, 0.25, 0, 0, 0]);
		const halfway = motion({ seconds: 1 / 32 });
		expect(halfway).toEqual([-0.25, -0.25, 0.1875, 0, 0, 0]);
		expect(motion({ seconds: 1 / 16 })).toEqual(halfway);
		expect(motion({ seconds: 1 / 16 })).toEqual(halfway);
		expect(motion({ seconds: 3 / 32 })).toEqual([
			0, 0, 0, -0.25, -0.25, 0.1875,
		]);
		expect(motion({ seconds: 0 })).toEqual([-0.5, -0.5, 0.25, 0, 0, 0]);
	});
	it("keeps the initial material when speed is zero and wraps positions before the background", () => {
		const motion = createEchoMotion({
			...size,
			values: [0, 0, 0, 0],
			tracks: [parseEchoTrack({ bytes: keyBytes() })],
		});
		expect(motion({ seconds: 12 })).toEqual([0, 0, 0.5]);
		expect(echoTime({ seconds: 4 })).toBeCloseTo(0.0625);
		expect(echoTime({ seconds: 189 / 24 })).toBeGreaterThan(3.93);
	});
	it("rounds capture width and origin independently and keeps normalized points on larger inputs", () => {
		const points = [
			{ x: 129.815, y: 146.74 },
			{ x: 338.425, y: 356.743 },
		];
		const [x, y, zoom] = echoRegion({
			...size,
			sample: { points },
			magnification: 2.312,
		});
		expect(x).toBeCloseTo(0.48541668, 6);
		expect(y).toBeCloseTo(0.60781252, 6);
		expect(zoom).toBeCloseTo(0.7514, 6);
		const large = echoRegion({
			width: 1440,
			height: 1920,
			sample: { points: points.map((p) => ({ x: p.x * 3, y: p.y * 3 })) },
			magnification: 2.312,
		});
		expect(large).toEqual([x, y, zoom]);
	});
	it("uses a stable crop without a detection and hides the three orbit copies", () => {
		const [x, y, r] = missingEchoRegion();
		expect(x).toBeCloseTo(0.10000626, 6);
		expect(y).toBeCloseTo(0.20523024, 6);
		expect(r).toBe(x);
		expect(
			orbitEchoes({ ...size, values: [], sample: null, seconds: 1 })
		).toEqual(Array(9).fill(0));
	});
	it("anchors orbit copies to landmark 45 and includes pre-roll in the phase", () => {
		const points = Array.from({ length: 106 }, () => ({ x: 0, y: 0 }));
		points[45] = { x: 0.46949981 * 480, y: (1 - 0.66348104) * 640 };
		const positions = orbitEchoes({
			...size,
			sample: { points },
			seconds: 0,
			values: [],
		});
		expect(positions[0]).toBeCloseTo(0.174359739 * 0.75, 6);
		expect(positions[1]).toBeCloseTo(0.67799515, 6);
		expect(positions[2]).toBe(0.35);
		expect(positions[4]).toBeCloseTo(0.00650466, 6);
	});
});
