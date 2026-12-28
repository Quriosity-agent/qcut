import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

const screens: Record<string, number> = {
	"34": 0.75,
	"919": 0.47368,
	"916": 0.5625,
	"11": 1,
	"43": 1.3333,
	"169": 1.77777,
	"199": 2.11111,
};

export function stampClock({ date }: { date: Date }) {
	return [
		date.getFullYear(),
		(date.getMonth() + 1) * 100 + date.getDate(),
		date.getHours() * 10000 + date.getMinutes() * 100 + date.getSeconds(),
	];
}

// The package samples local time per frame. Reproducible builds share a UTC timestamp.
export function fixedStamp({ epoch }: { epoch?: string }) {
	if (epoch === undefined) return;
	if (!/^\d{1,12}$/.test(epoch))
		throw new RangeError("Invalid SOURCE_DATE_EPOCH for camera stamp.");
	const date = new Date(Number(epoch) * 1000);
	if (date.getUTCFullYear() > 9999)
		throw new RangeError("Camera stamp requires a four-digit year.");
	return [
		date.getUTCFullYear(),
		(date.getUTCMonth() + 1) * 100 + date.getUTCDate(),
		date.getUTCHours() * 10000 +
			date.getUTCMinutes() * 100 +
			date.getUTCSeconds(),
	];
}
export function stampLayout({
	scene,
	aspect,
}: {
	scene: Buffer;
	aspect: number;
}) {
	if (!(aspect > 0 && Number.isFinite(aspect)))
		throw new RangeError("Invalid camera aspect.");
	const [tag] = Object.keys(screens).sort(
		(a, b) => Math.abs(screens[a] - aspect) - Math.abs(screens[b] - aspect)
	);
	const field = ({ suffix, header }: { suffix: string; header: string }) => {
		const key = Buffer.concat([
			Buffer.from(tag + suffix),
			Buffer.from(header, "hex"),
		]);
		const marker = scene.indexOf(key);
		const start = marker + key.length;
		if (marker < 0 || start + 8 > scene.length)
			throw new Error("Missing camera stamp layout.");
		return start;
	};
	const pos = field({ suffix: "pos", header: "7160eb2707000000" });
	const x = scene.readFloatLE(pos),
		y = scene.readFloatLE(pos + 4);
	const scale = scene.readDoubleLE(
		field({ suffix: "scale", header: "004798ae05000000" })
	);
	if (![x, y, scale].every(Number.isFinite) || !(scale > 0))
		throw new Error("Invalid camera stamp projection.");
	const focal = Math.sqrt(3) / 10;
	return {
		center: [0.5 + (0.5 * x * focal) / aspect, 0.5 + 0.5 * y * focal],
		extent: [
			(scale * focal * 8 * 505) / (13 * 13 * 63 * aspect),
			(scale * focal) / 26,
		],
	};
}

export function cameraStamp({
	graph,
	scene,
	aspect,
	base,
	texture,
	bytes,
	opacity,
}: {
	graph: LayerGraph;
	scene: Buffer;
	aspect: number;
	base: number;
	texture: number;
	bytes: Buffer;
	opacity: number;
}) {
	if (opacity === 0) return base;
	const fixed = fixedStamp({ epoch: process.env.SOURCE_DATE_EPOCH });
	const source =
		fragment({
			bytes,
			replace: {
				u_time1: "qClock.x",
				u_time2: "qClock.y",
				u_time3: "qClock.z",
			},
		})
			.replace(
				"#define uv0 vUv",
				"#define uv0 ((vUv-center)/extent*.5+.5)\nuniform vec2 center,extent;"
			)
			.replace(/void main\s*\(void\)/, "void glyph()") +
		`
 void main(){
   vec4 back=texture(inputImageTexture,vUv);
   if(any(greaterThan(abs(vUv-center),extent))){pixel=back;return;}
   glyph();
   pixel+=back*(1.-pixel.a);
 }`;
	return graph.stage({
		source,
		inputs: { inputImageTexture: base, blendTexture: texture },
		uniforms: { ...stampLayout({ scene, aspect }), u_opacity: opacity },
		clock: () => fixed ?? stampClock({ date: new Date() }),
	});
}
