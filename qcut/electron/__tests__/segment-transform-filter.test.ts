// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	buildAtempoChain,
	buildLinearTrackExpression,
	buildOpacityTrackFilter,
	buildSegmentTransformFilter,
	isIdentitySegmentTransform,
	type SegmentTransform,
} from "../ffmpeg/segment-transform-filter.js";

const IDENTITY: SegmentTransform = {
	x: 0,
	y: 0,
	rotationDegrees: 0,
	scaleX: 1,
	scaleY: 1,
	opacity: 1,
};

describe("buildSegmentTransformFilter", () => {
	it("returns an empty chain for the identity transform", () => {
		expect(isIdentitySegmentTransform({ transform: IDENTITY })).toBe(true);
		expect(
			buildSegmentTransformFilter({
				transform: IDENTITY,
				width: 640,
				height: 360,
			})
		).toBe("");
	});

	it("rotates on a diagonal canvas and crops back to center", () => {
		const chain = buildSegmentTransformFilter({
			transform: { ...IDENTITY, rotationDegrees: -30 },
			width: 640,
			height: 360,
		});
		// hypot(640, 360) = 734.3 → 735 square canvas.
		expect(chain).toBe(
			`rotate=${((-30 * Math.PI) / 180).toFixed(8)}:ow=735:oh=735:c=black,crop=640:360:47.5:187.5`
		);
	});

	it("scales around center via resize plus centered crop", () => {
		const chain = buildSegmentTransformFilter({
			transform: { ...IDENTITY, scaleX: 0.5, scaleY: 0.5 },
			width: 640,
			height: 360,
		});
		// Half-size content pads back out to the canvas, already centered.
		expect(chain).toBe(
			"scale=320:180,pad=640:360:(ow-iw)/2:(oh-ih)/2:color=black"
		);
	});

	it("aligns fractional portrait scaling to even chroma dimensions", () => {
		const chain = buildSegmentTransformFilter({
			transform: { ...IDENTITY, scaleX: 1.04, scaleY: 1.04 },
			width: 1080,
			height: 1920,
		});
		expect(chain).toBe("scale=1124:1998,crop=1080:1920:22:39");
	});

	it("translates by shifting the crop window against the offset", () => {
		const chain = buildSegmentTransformFilter({
			transform: { ...IDENTITY, x: 80 },
			width: 640,
			height: 360,
		});
		expect(chain).toBe(
			"pad=800:360:(ow-iw)/2:(oh-ih)/2:color=black,crop=640:360:0:0"
		);
	});

	it("premultiplies opacity against the black canvas", () => {
		const chain = buildSegmentTransformFilter({
			transform: { ...IDENTITY, opacity: 0.5 },
			width: 640,
			height: 360,
		});
		expect(chain).toBe("colorchannelmixer=rr=0.5:gg=0.5:bb=0.5");
	});
});

describe("buildLinearTrackExpression", () => {
	it("builds the piecewise-linear expression with escaped commas", () => {
		const expression = buildLinearTrackExpression({
			keyframes: [
				{ timeSeconds: 0, value: 0 },
				{ timeSeconds: 2, value: 80 },
			],
		});
		expect(expression).toBe(
			"lt(t\\,0)*(0)+gte(t\\,2)*(80)+gte(t\\,0)*lt(t\\,2)*(0+40*(t-0))"
		);
	});

	it("samples the timeline clock at t over the playback rate", () => {
		const expression = buildLinearTrackExpression({
			keyframes: [
				{ timeSeconds: 0, value: 0 },
				{ timeSeconds: 1, value: 10 },
			],
			playbackRate: 2,
		});
		expect(expression).toBe(
			"lt((t/2)\\,0)*(0)+gte((t/2)\\,1)*(10)+gte((t/2)\\,0)*lt((t/2)\\,1)*(0+10*((t/2)-0))"
		);
	});
});

describe("animated position crops", () => {
	it("pads to the animation extent and crops with a time expression", () => {
		const chain = buildSegmentTransformFilter({
			transform: {
				...IDENTITY,
				x: 80,
				xKeyframes: [
					{ timeSeconds: 0, value: 0 },
					{ timeSeconds: 2, value: 80 },
				],
			},
			width: 640,
			height: 360,
		});
		expect(chain).toBe(
			"pad=800:360:(ow-iw)/2:(oh-ih)/2:color=black," +
				"crop=640:360:(800-640)/2-(lt(t\\,0)*(0)+gte(t\\,2)*(80)+gte(t\\,0)*lt(t\\,2)*(0+40*(t-0))):0"
		);
	});
});

describe("animated opacity", () => {
	const MIXER = "colorchannelmixer@segment_opacity";

	/** The three gain commands `sendcmd` gets for one stretch of time. */
	function gains(when: string, level: string): string {
		return ["rr", "gg", "bb"]
			.map((gain) => `${when} ${MIXER} ${gain} ${level}`)
			.join(";");
	}

	/** How far through its stretch the output frame a source frame is shown on is. */
	function progress(framesPerSourceSecond: number): string {
		return `(ceil(T*${framesPerSourceSecond}-0.000001)/${framesPerSourceSecond}-TS)/(TE-TS)`;
	}

	it("sets the level of every frame between two keyframes", () => {
		const chain = buildSegmentTransformFilter({
			transform: {
				...IDENTITY,
				opacityKeyframes: [
					{ timeSeconds: 5.5, value: 1 },
					{ timeSeconds: 6.5, value: 0 },
				],
			},
			width: 640,
			height: 360,
			fps: 30,
		});
		expect(chain).toBe(
			[
				"null[opacity_in]",
				`[opacity_level]${MIXER}=rr=1:gg=1:bb=1[opacity_out]`,
				`[opacity_in]sendcmd=c='${gains("5.5-6.5 [expr]", `1+(-1)*${progress(30)}`)};${gains("6.5 [enter]", "0")}'[opacity_level]`,
				"[opacity_out]null",
			].join(";")
		);
	});

	it("writes the mixer before the filter that commands it", () => {
		// See buildOpacityTrackFilter: the order keeps each frame's own level
		// behind a filter that hands on several frames at once.
		const chain = buildOpacityTrackFilter({
			keyframes: [
				{ timeSeconds: 0, value: 0 },
				{ timeSeconds: 1, value: 1 },
			],
			fps: 30,
		});
		expect(chain.indexOf(`${MIXER}=`)).toBeLessThan(chain.indexOf("sendcmd="));
		// A comma would end the command it is in.
		expect(chain).not.toContain(",");
	});

	it("starts at the first keyframe's level and passes every later one", () => {
		const chain = buildOpacityTrackFilter({
			keyframes: [
				{ timeSeconds: 1, value: 0.25 },
				{ timeSeconds: 2, value: 1 },
				{ timeSeconds: 4, value: 0.5 },
			],
			fps: 24,
		});
		expect(chain).toContain(`${MIXER}=rr=0.25:gg=0.25:bb=0.25[opacity_out]`);
		expect(chain).toContain(
			[
				gains("1-2 [expr]", `0.25+(0.75)*${progress(24)}`),
				gains("2-4 [expr]", `1+(-0.5)*${progress(24)}`),
				gains("4 [enter]", "0.5"),
			].join(";")
		);
	});

	it("reads keyframe times and output frames on the source clock of a retimed clip", () => {
		const chain = buildSegmentTransformFilter({
			transform: {
				...IDENTITY,
				opacityKeyframes: [
					{ timeSeconds: 1, value: 1 },
					{ timeSeconds: 2, value: 0 },
				],
			},
			width: 640,
			height: 360,
			playbackRate: 2,
			fps: 30,
		});
		// A second of the timeline is two of the source, which 15 output
		// frames a second pass by.
		expect(chain).toContain(gains("2-4 [expr]", `1+(-1)*${progress(15)}`));
		expect(chain).toContain(gains("4 [enter]", "0"));
	});

	it("keeps levels between 0 and 1", () => {
		const chain = buildOpacityTrackFilter({
			keyframes: [
				{ timeSeconds: 0, value: 1.4 },
				{ timeSeconds: 1, value: -0.2 },
			],
			fps: 30,
		});
		expect(chain).toContain(gains("0-1 [expr]", `1+(-1)*${progress(30)}`));
		expect(chain).toContain(gains("1 [enter]", "0"));
	});

	it("holds one level when the keyframes share an instant", () => {
		expect(
			buildOpacityTrackFilter({
				keyframes: [
					{ timeSeconds: 1, value: 0.5 },
					{ timeSeconds: 1, value: 0.8 },
				],
				fps: 30,
			})
		).toBe(`${MIXER}=rr=0.5:gg=0.5:bb=0.5`);
	});

	it("overrides the static opacity and comes after the geometry", () => {
		const chain = buildSegmentTransformFilter({
			transform: {
				...IDENTITY,
				x: 100,
				opacity: 0.3,
				opacityKeyframes: [
					{ timeSeconds: 0, value: 1 },
					{ timeSeconds: 1, value: 0 },
				],
			},
			width: 640,
			height: 360,
			fps: 30,
		});
		expect(chain).toMatch(
			/^pad=840:360:\(ow-iw\)\/2:\(oh-ih\)\/2:color=black,crop=640:360:0:0,null\[opacity_in\];/
		);
		expect(chain).not.toContain("rr=0.3");
	});

	it("needs the export's frame rate", () => {
		expect(() =>
			buildSegmentTransformFilter({
				transform: {
					...IDENTITY,
					opacityKeyframes: [
						{ timeSeconds: 0, value: 1 },
						{ timeSeconds: 1, value: 0 },
					],
				},
				width: 640,
				height: 360,
			})
		).toThrow(RangeError);
	});

	it("is not the identity transform", () => {
		expect(
			isIdentitySegmentTransform({
				transform: {
					...IDENTITY,
					opacityKeyframes: [
						{ timeSeconds: 0, value: 1 },
						{ timeSeconds: 1, value: 1 },
					],
				},
			})
		).toBe(false);
	});
});

describe("buildAtempoChain", () => {
	it("returns null at rate 1", () => {
		expect(buildAtempoChain({ rate: 1 })).toBeNull();
	});

	it("passes in-range rates through as one stage", () => {
		expect(buildAtempoChain({ rate: 2 })).toBe("atempo=2");
		expect(buildAtempoChain({ rate: 0.5 })).toBe("atempo=0.5");
	});

	it("chains stages for rates outside [0.5, 2]", () => {
		expect(buildAtempoChain({ rate: 5 })).toBe("atempo=2,atempo=2,atempo=1.25");
		expect(buildAtempoChain({ rate: 0.2 })).toBe(
			"atempo=0.5,atempo=0.5,atempo=0.8"
		);
	});
});
