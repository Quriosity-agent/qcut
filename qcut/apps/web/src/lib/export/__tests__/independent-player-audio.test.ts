import { beforeEach, describe, expect, it, vi } from "vitest";
import { attachPlayerAudio } from "../independent-player-audio";
import {
	activeRequests,
	type independentRequests,
} from "../independent-canvas-effects";

const render = vi.hoisted(() => vi.fn());
vi.mock("../../audio/browser-audio-export", () => ({
	renderBrowserTimelineAudio: render,
}));
vi.mock("@/stores/project-store", () => ({
	useProjectStore: { getState: () => ({}) },
}));

function fixture() {
	const controller = new AbortController();
	const context = {
		tracks: [],
		mediaItems: [{}],
		fps: 24,
		signal: controller.signal,
	} as unknown as Parameters<typeof attachPlayerAudio>[0]["context"];
	const requests = [
		{
			effectId: "jy-effect-7486100794744327478",
			startSeconds: 0,
			durationSeconds: 2,
			adjustValues: [],
			packageHash: "d".repeat(32),
		},
	] as ReturnType<typeof independentRequests>;
	const draw = ({ frame }: { frame: number }) => {
		const currentTime = frame / context.fps;
		const effects = activeRequests({ requests, currentTime, fps: context.fps });
		return attachPlayerAudio({
			context,
			currentTime,
			effects,
			getRequests: () => requests,
		});
	};
	return { context, draw, controller, requests };
}
describe("independent timeline spectrum", () => {
	beforeEach(() => {
		render.mockReset();
	});
	it("samples the same transient for curtain and particle layers across seeks", async () => {
		const { draw, requests } = fixture();
		requests[0].effectId = "jy-effect-7533162049044516105";
		requests.push({
			...requests[0],
			effectId: "jy-effect-7626290519424978186",
		});
		const samples = new Float32Array(88200);
		samples.fill(0.9, 512, 768);
		render.mockResolvedValue({ getChannelData: () => samples });
		const readPackets = async ({ frame }: { frame: number }) =>
			(await draw({ frame })).map((item) => {
				if (!("spectrum" in item) || !(item.spectrum instanceof Float32Array))
					throw new Error("No audio packet");
				return item.spectrum;
			});
		const first = await readPackets({ frame: 0 });
		expect(first).toHaveLength(2);
		expect(first[0]).toHaveLength(75);
		expect(first[0][74]).toBe(1);
		expect(first[0]).toEqual(first[1]);
		const quiet = await readPackets({ frame: 18 });
		expect(quiet[0]?.every((v) => v === 0)).toBe(true);
		expect(await readPackets({ frame: 0 })).toEqual(first);
		expect(render).toHaveBeenCalledTimes(1);
	});
	it("draws from the project mix and reuses a decode after seeking", async () => {
		const { draw } = fixture();
		const data = new Float32Array(88200);
		data[100] = 1;
		render.mockResolvedValue({ getChannelData: () => data });
		const first = await draw({ frame: 0 });
		const last = await draw({ frame: 18 });
		expect(first).not.toEqual(last.map((e) => ({ ...e, frame: 0 })));
		expect(await draw({ frame: 0 })).toEqual(first);
		expect(render).toHaveBeenCalledTimes(1);
		expect(render).toHaveBeenCalledWith(
			expect.objectContaining({ sampleRate: 44100, fps: 24 })
		);
	});
	it("renders through the last extractor hop on a long timeline", async () => {
		const { draw, context, requests } = fixture();
		context.fps = 30;
		requests[0].startSeconds = 3598;
		render.mockResolvedValue(null);
		await draw({ frame: 107999 });
		expect(render).toHaveBeenCalledWith(
			expect.objectContaining({ totalDuration: 158769152 / 44100 })
		);
	});

	it("keeps a separate history for overlapping bass and player layers on seeks", async () => {
		const { draw, requests } = fixture();
		const bass = { ...requests[0], effectId: "jy-effect-7620275300651273510" };
		requests.push(bass, { ...bass, startSeconds: 0.5 });
		const data = new Float32Array(88200);
		for (let i = 0; i < data.length; i += 2500) data[i] = 1;
		render.mockResolvedValue({ getChannelData: () => data });
		const late = await draw({ frame: 14 });
		const spectra = late.map((item) => {
			if (!("spectrum" in item) || !(item.spectrum instanceof Float32Array))
				throw new Error("Expected audio on all three layers.");
			return item.spectrum;
		});
		expect(spectra.map((bands) => bands.length)).toEqual([47, 1, 1]);
		expect(spectra[1]).not.toEqual(spectra[2]);
		const early = await draw({ frame: 2 });
		expect(early).toHaveLength(2);
		expect(await draw({ frame: 14 })).toEqual(late);
		expect(render).toHaveBeenCalledTimes(1);
	});
	it("leaves silence unchanged and invalidates when the mix inputs change", async () => {
		const { draw, context } = fixture();
		render.mockResolvedValue(null);
		expect((await draw({ frame: 0 }))[0]).not.toHaveProperty("spectrum");
		context.tracks = [];
		await draw({ frame: 1 });
		expect(render).toHaveBeenCalledTimes(2);
	});
	it("bypasses other effects and aborts before decoding", async () => {
		const { draw, controller, requests } = fixture();
		const id = requests[0].effectId;
		requests[0].effectId = "jy-effect-1";
		await draw({ frame: 0 });
		requests[0].effectId = id;
		controller.abort();
		await expect(draw({ frame: 0 })).rejects.toThrow();
		expect(render).not.toHaveBeenCalled();
	});
	it("cancels one wait without rejecting or duplicating the shared mix", async () => {
		const { draw, controller, context } = fixture();
		let finish: () => void = () => {
			throw new Error("mix not started");
		};
		const started = new Promise<void>((resolve) => {
			render.mockImplementation(
				() =>
					new Promise<null>((done) => {
						finish = () => done(null);
						resolve();
					})
			);
		});
		const abandoned = draw({ frame: 0 });
		await started;
		const other = new AbortController();
		const remove = vi.spyOn(other.signal, "removeEventListener");
		context.signal = other.signal;
		const kept = draw({ frame: 1 });
		controller.abort(new Error("cancel one"));
		await expect(abandoned).rejects.toThrow("cancel one");
		finish();
		expect(await kept).toHaveLength(1);
		expect(remove).toHaveBeenCalledWith("abort", expect.any(Function));
		expect(render).toHaveBeenCalledTimes(1);
	});
	it("allows retry after an audio decoder failure", async () => {
		const { draw } = fixture();
		render.mockRejectedValueOnce(new Error("decode")).mockResolvedValue(null);
		await expect(draw({ frame: 0 })).rejects.toThrow("decode");
		expect((await draw({ frame: 0 }))[0]).not.toHaveProperty("spectrum");
		expect(render).toHaveBeenCalledTimes(2);
	});
});
