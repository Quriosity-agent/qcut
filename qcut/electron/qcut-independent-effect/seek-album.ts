import { sourceOverStage } from "./source-composite.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
	type GraphSession,
} from "./seek-graph.js";
import { SEEK_ALBUM_PRESETS } from "./seek-album-presets.js";
export type AlbumKind = (typeof SEEK_ALBUM_PRESETS)[number]["kind"];
export function isAlbum(kind: string): kind is AlbumKind {
	return SEEK_ALBUM_PRESETS.some((p) => p.kind === kind);
}
interface AlbumSettings {
	kind: AlbumKind;
	values: readonly (number | undefined)[];
	width: number;
	height: number;
}
export function focusRadius({ seconds }: { seconds: number }) {
	const frame = Math.min(91, seconds * 30);
	const rise = (value: number) => 1 - Math.cos(Math.PI * value);
	if (frame <= 10) return 0.6 * rise(frame / 10);
	if (frame <= 66) return 1.2 + 0.3 * rise((frame - 10) / 56);
	return 0.9 * rise((91 - frame) / 25);
}
function focusShader({ bytes }: { bytes: Buffer }) {
	const offsets = [
		0, 1.45843, -1.45843, 3.403985, -3.403985, 5.351806, -5.351806, 7.30294,
		-7.30294,
	];
	return fragment({ bytes })
		.replace(/varying\s+vec2 blurCoordinates\[9\];/, "")
		.replace(
			/blurCoordinates\[(\d)\]/g,
			(_, slot: string) =>
				"(vUv+vec2(texelWidthOffset,texelHeightOffset)*qClock.y*" +
				offsets[Number(slot)].toFixed(6) +
				")"
		);
}
const shotLayout = [
	[0.47368, 0.13, -0.66, 0.3, -0.04, 0.9, 0.4],
	[0.5625, 0.17, -0.66, 0.32, -0.055, 0.895, 0.46],
	[0.75, 0.23, -0.625, 0.43, -0.08, 0.865, 0.6],
	[1, 0.3, -0.65, 0.5, -0.2, 0.84, 0.75],
	[1.3333, 0.48, -0.5, 0.57, -0.45, 0.84, 0.78],
	[1.77777, 0.5, -0.5, 0.61, -0.8, 0.83, 0.85],
	[2.11111, 0.63, -0.485, 0.68, -0.95, 0.8, 0.95],
] as const;
const shake = [
	[-1, -1],
	[1, 1],
	[1, -1],
	[-1, 1],
	[0, 0],
];
export function hitLayout({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const aspect = width / height;
	const [, x, y, size, u, v, bar] = shotLayout.reduce((a, b) =>
		Math.abs(aspect - b[0]) < Math.abs(aspect - a[0]) ? b : a
	);
	return [
		[0.5 + x / (2 * aspect), 0.5 + y / 2, size / aspect, (size * 191) / 306],
		[0.5 + u / (2 * aspect), 0.5 + v / 2, bar / aspect, (bar * 70) / 496],
	];
}
function hitLayer({ bytes }: { bytes: Buffer }) {
	return fragment({ bytes })
		.replace(
			"varying vec4 ucolor;",
			"const vec4 ucolor=vec4(1.);\nuniform sampler2D qBackground;\nuniform vec4 qBounds;"
		)
		.replace(
			"gl_FragColor = getcolor(uv0, _Atlas_InnerTex_ST, _MainTex);",
			`
 vec2 uv=(vUv-qBounds.xy)/qBounds.zw*vec2(1.,-1.)+.5;
 // The rasterized quad excludes its right edge at exact half-pixel boundaries.
 vec4 fg=uv.x>=.999999 ? vec4(0.) : getcolor(uv,_Atlas_InnerTex_ST,_MainTex);
 pixel=fg+texture(qBackground,vUv)*(1.-fg.a);`
		);
}

export function seagullAspect({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const ratios = [1, 0.75, 1.3333, 0.5625, 1.77777, 2.35];
	const aspect = width / height;
	const delta = ratios.map((r) => Math.abs(aspect - r));
	return delta.indexOf(Math.min(...delta));
}
function clipTime({ seconds }: { seconds: number }) {
	return Math.fround(Math.round(seconds * 1e6) / 1e6);
}
export function albumGraph({
	width,
	height,
	values,
	kind,
	fragments,
}: AlbumSettings & { fragments: Buffer[] }) {
	const [a, b, c] = values;
	const passes: Stage[] = [];
	function add({
		inputs = {},
		uniforms = {},
		replace,
		source,
	}: {
		inputs?: Stage["inputs"];
		uniforms?: Stage["uniforms"];
		replace?: Record<string, string>;
		source?: string;
	}) {
		const index = passes.length;
		passes.push({
			source: source ?? fragment({ bytes: fragments[index], replace }),
			inputs: { inputImageTexture: index, ...inputs },
			uniforms,
		});
	}
	switch (kind) {
		case "summer-bubbles": {
			// The untouched filter starts with a neutral lookup and full chroma shift.
			const alpha = b ?? 0;
			const speed = values[3];
			const streamSpeed = speed === undefined ? 1 : speed * 1.5 + 0.5;
			const intensity = c ?? 0.3362;
			const size = { imageWidth: width, imageHeight: height };
			add({
				inputs: { inputImageTexture2: -1 },
				uniforms: { ...size, intensity: alpha },
			});
			add({ uniforms: size });
			add({ uniforms: size });
			add({
				uniforms: {
					...size,
					light: 1,
					contrast: 0.9,
					vividU: 0.903,
					vividV: 1,
					u_level: 1,
					alpha: b ?? 1,
				},
			});
			add({
				uniforms: {
					...size,
					lightNoise: Math.floor(1 + 17 * intensity),
					darkNoise: Math.floor(1 + 86 * intensity),
				},
			});
			passes[0].width = Math.floor(width / 0.8);
			passes[0].height = Math.floor(height / 0.8);
			const ratio = ((width / height) * 960) / 540;
			const transform =
				"((vUv-.5)*vec2(" +
				Math.min(1, ratio).toFixed(9) +
				"," +
				(-Math.min(1, 1 / ratio)).toFixed(9) +
				")+.5)";
			const source = fragment({ bytes: fragments[5] }).replace(
				"#define sucaiUV vUv",
				"#define blendMode 21\n#define sucaiUV " + transform
			);
			// Screen highlights inherit the input coverage.
			add({
				source: source.replace(
					"mix(filterCol,resultColor,alphaFactor)",
					"mix(filterCol,resultColor,alphaFactor*srcColor.a)"
				),
				inputs: { _MainTex: -2 },
				uniforms: { alphaFactor: a ?? 1 },
			});
			passes.push(sourceOverStage({ layer: 6 }));
			return { passes, streamSpeed, clock: () => [] };
		}
		case "seagull-camera": {
			// The authored 720x1280 sampling grid is retained across output sizes.
			const size = { imageWidth: 720, imageHeight: 1280 };
			const offset = 2 * (values[3] ?? 0);
			add({
				inputs: { inputImageTexture2: -1 },
				uniforms: { uniAlpha: a ?? 0 },
			});
			const adjust = { ...size, blurRadius: 0, blurStep: [offset, 0] };
			add({ inputs: { inputTexture2: 0 }, uniforms: adjust });
			add({ inputs: { inputTexture2: 0 }, uniforms: adjust });
			add({ uniforms: { ...size, blurRadius: 2, blurStep: [1, 0] } });
			add({
				inputs: { firstBlurTexture: 3 },
				uniforms: {
					...size,
					blurRadius: 2,
					blurStep: [0, 1],
					sharpness: (b ?? 1) * 1.5,
				},
			});
			const flag = seagullAspect({ width, height });
			const positions = [
				[115.1, 114.7],
				[143.1, 101.1],
				[114, 95.8],
				[114, -2.3],
				[99.1, 121.4],
				[134.4, -56.4],
			];
			const scales = [0.8, 0.8, 0.6, 0.7, 0.5, 0.3];
			const base = { alphaFactor: 1, blendMode: 13 };
			add({
				inputs: { bk: -3, mainTexture: 5, inputTexture: 0 },
				uniforms: base,
			});
			add({
				inputs: { _MainTex: -4, inputImageTexture2: 0 },
				uniforms: {
					...base,
					baseTexWidth: width,
					baseTexHeight: height,
					leftupScale: scales[flag],
					leftupPosOffset: positions[flag],
				},
			});
			const source = fragment({ bytes: fragments[7] }).replace(
				"#define sucaiUV vUv",
				"#define sucaiUV vec2(vUv.x,1.-vUv.y)"
			);
			add({
				source,
				inputs: { _MainTex: -2, inputImageTexture2: 0 },
				uniforms: {
					blendMode: 22,
					alphaFactor: c === undefined ? 0.25 : c * 0.35,
					usefilter: 0,
				},
			});
			return { passes, premultiply: "*", clock: () => [] };
		}

		case "bullet-hit": {
			add({ replace: { direction: "qClock.xy" } });
			passes[0].sourceAlpha = true;
			// Only the jitter target is fixed to the authored portrait resolution.
			passes[0].width = 720;
			passes[0].height = 1280;
			add({ inputs: { inputImageTexture2: -1 } });
			passes[1].sourceAlpha = true;
			for (const [index, bounds] of hitLayout({ width, height }).entries()) {
				add({
					source: hitLayer({ bytes: fragments[2] }),
					inputs: { qBackground: index + 2, _MainTex: -2 - index },
					uniforms: {
						qBounds: bounds,
						_alpha: 1,
						_Atlas_InnerTex_ST: [1, 1, 0, 0],
					},
				});
			}
			add({
				source: fragment({ bytes: fragments[3] }),
				inputs: { inputImageTexture: 1, u_albedo: 4 },
			});
			passes[4].sourceAlpha = true;
			passes.push(sourceOverStage({ layer: 5 }));
			return {
				passes,
				clock: ({ seconds }: { seconds: number }) => {
					const position = clipTime({ seconds });
					const [x, y] =
						shake[position > 1 ? 4 : Math.floor(position * 15) % 5];
					return [x * 0.016, y * 0.016];
				},
			};
		}

		case "backlight-focus": {
			const streamSpeed = b === undefined ? 2 : 3 * b + 0.5;
			const blur = 4 * (c ?? 0);
			add({ uniforms: { blurSize: 10.6 } });
			add({ uniforms: { blurSize: 1 } });
			add({
				inputs: { inputImageTexture: 0, blurImageTexture: 2 },
				uniforms: { soft: a === undefined ? 0.7 : 1 - a },
				replace: { timer: "qClock.x" },
			});
			add({
				source: focusShader({ bytes: fragments[3] }),
				uniforms: { texelWidthOffset: 1 / width, texelHeightOffset: 0 },
			});
			add({
				source: focusShader({ bytes: fragments[4] }),
				uniforms: { texelWidthOffset: 0, texelHeightOffset: 1 / height },
			});
			add({
				inputs: { inputImageTexture1: 0, _MainTex: -1 },
				uniforms: {
					baseTexWidth: width,
					baseTexHeight: height,
					fullBlendTexSize: [281, 500],
					blendMode: 21,
					alphaFactor: 1,
				},
			});
			passes[5].sourceAlpha = true;
			passes.push(sourceOverStage({ layer: 6 }));
			return {
				passes,
				streamSpeed,
				clock: ({ seconds }: { seconds: number }) => {
					const time = clipTime({ seconds }) * streamSpeed;
					return [time, focusRadius({ seconds: time }) * blur];
				},
			};
		}
	}
}
export function openAlbum(options: GraphSession & AlbumSettings) {
	const { kind, values, ...session } = options;
	const { profile, data, width, height } = session;
	const graph = albumGraph({
		kind,
		values,
		width,
		height,
		fragments: materialStages({ data }),
	});
	if (kind !== "seagull-camera")
		return openGraphSession({ ...session, ...graph });
	const border = 2 + seagullAspect({ width, height });
	if (!profile.textures[border] || !data.textures[border])
		throw new Error("Missing camera border.");
	return openGraphSession({
		...session,
		...graph,
		profile: {
			...profile,
			textures: [...profile.textures.slice(0, 2), profile.textures[border]],
		},
		data: {
			...data,
			textures: [...data.textures.slice(0, 2), data.textures[border]],
		},
	});
}
