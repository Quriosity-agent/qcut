import { sourceOverStage } from "./source-composite.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type GraphSession,
	type Stage,
} from "./seek-graph.js";

interface ShakeSettings {
	values: readonly (number | undefined)[];
	frameRate: number;
	// Native starts from wall time. A stable clip seed keeps preview and export aligned.
	seed?: number;
}

// Darwin Lua uses Park-Miller. Jump five draws per pose without replaying a
// whole clip or consuming more random numbers on a repeated preview frame.
function poseRandom({ seed, pose }: { seed: number; pose: number }) {
	const modulus = 2147483647n;
	let state = BigInt(seed) % modulus;
	let power = 16807n;
	for (
		let remaining = pose * 5;
		remaining > 0;
		remaining = Math.floor(remaining / 2)
	) {
		if (remaining % 2) state = (state * power) % modulus;
		power = (power * power) % modulus;
	}
	return () => {
		state = (state * 16807n) % modulus;
		return (Number(state) * 2) / Number(modulus) - 1;
	};
}

export function filmShakeClock({
	width,
	height,
	frameRate,
	seed = 1,
	values,
}: ShakeSettings & { width: number; height: number }) {
	const speed = values[2] ?? 0.429;
	const intensity = values[3] ?? 1;
	const frequency = 7 * (speed < 0.5 ? 0.3 + 1.4 * speed : 2 * speed);
	const aspect = width / height;
	const angle = (Math.PI / 12) * intensity;
	return ({ seconds }: { seconds: number }) => {
		const tick = Math.floor((Math.round(seconds * 1e6) / 1e6) * frequency);
		if (!Number.isSafeInteger(tick * 5) || seconds < 0)
			throw new RangeError("Invalid film shake time.");
		// The scene advances once per visited interval, even below the shake rate.
		const pose =
			frameRate > 0 ? Math.min(tick, Math.round(seconds * frameRate)) : tick;
		const draw = poseRandom({ seed, pose });
		const dx = draw() * 0.01 * intensity,
			dy = draw() * 0.01 * intensity;
		const x = draw() * angle,
			y = draw() * angle,
			z = draw() * angle * 0.1;
		const cx = Math.cos(x),
			sx = Math.sin(x),
			cy = Math.cos(y),
			sy = Math.sin(y),
			cz = Math.cos(z),
			sz = Math.sin(z);
		return [
			2 * (cy * cz + sy * sx * sz),
			2 * aspect * cx * sz,
			(2 * (sy * sx * cz - cy * sz)) / aspect,
			2 * cx * cz,
			dx,
			dy,
			0,
			0,
		];
	};
}

export function filmShakeGraph({
	seed,
	frameRate,
	values,
	width,
	height,
	shaders: [mirror, film],
}: Pick<GraphSession, "width" | "height"> &
	ShakeSettings & { shaders: Buffer[] }) {
	const [how = 1, alphaFactor = 1, , , intensity = 1] = values;
	const passes: Stage[] = [
		{
			vertex: `#version 410 core
uniform vec4 qClock,qExtra;
out vec2 vUv;
void main(){
 vUv=vec2(1-(gl_VertexID&1),gl_VertexID>>1);
 vec2 p=mat2(qClock)*(2.*vUv-1.)+qExtra.xy;
 gl_Position=vec4(p,0.,1.);
}`,
			source: fragment({ bytes: mirror }),
			inputs: { inputImageTexture: 0 },
			uniforms: {},
		},
		{
			source: fragment({ bytes: film }),
			sourceAlpha: true,
			inputs: {
				inputImageTexture: 1,
				inputImageTextureFilter: -1,
				inputImageTexture2: -2,
				inputImageTexture3: -3,
				_MainTex: -4,
			},
			uniforms: {
				how,
				alphaFactor,
				intensity,
				u_ScreenParams: [width, height],
			},
		},
		sourceOverStage({ layer: 2 }),
	];
	return {
		passes,
		extendedClock: true,
		premultiply: { name: "clipname1_8010.png", rounding: "byte" as const },
		clock: filmShakeClock({ width, height, frameRate, values, seed }),
	};
}

export function openFilmShake({
	seed,
	frameRate,
	values,
	...session
}: GraphSession & ShakeSettings) {
	const { width, height, data } = session;
	const graph = filmShakeGraph({
		seed,
		frameRate,
		values,
		width,
		height,
		shaders: materialStages({ data }),
	});
	return openGraphSession({ ...session, ...graph });
}
