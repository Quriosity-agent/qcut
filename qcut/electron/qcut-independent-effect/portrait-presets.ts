import { PORTRAIT_DISPERSION } from "./portrait-dispersion-preset.js";
import { PORTRAIT_BEAM_SHAKE } from "./portrait-beam-shake-preset.js";
import { PORTRAIT_GLITTER_FALL } from "./portrait-glitter-fall-preset.js";
import { PORTRAIT_FLASH_ZOOM } from "./portrait-flash-zoom-preset.js";
import { PORTRAIT_THUNDER } from "./portrait-thunder-preset.js";
import { PORTRAIT_RELIGHT } from "./portrait-relight-preset.js";
import { PORTRAIT_LIGHTNING } from "./portrait-lightning-preset.js";
import { PORTRAIT_BOKEH } from "./portrait-bokeh-preset.js";
import { PORTRAIT_DEPTH } from "./portrait-depth-presets.js";
import { PORTRAIT_STROBE } from "./portrait-strobe-presets.js";
import { PORTRAIT_SHARDS } from "./portrait-shards-presets.js";
import { PORTRAIT_ELECTRIC_OUTLINE } from "./portrait-electric-outline-presets.js";
import { CAMERA_PORTRAITS } from "./camera-portrait-presets.js";
import { PORTRAIT_ZOOM } from "./portrait-zoom-presets.js";
import { PORTRAIT_SHAKE } from "./portrait-shake-presets.js";
import { PORTRAIT_DIGITAL } from "./portrait-digital-presets.js";
import { PORTRAIT_ECHO_TRAILS } from "./portrait-echo-trail-presets.js";
import { PORTRAIT_AFTERIMAGES } from "./portrait-afterimage-presets.js";
import { PORTRAIT_FINISHES } from "./portrait-finish-presets.js";
import { PORTRAIT_ENTRANCES } from "./portrait-entrance-presets.js";
import { FACE_PROJECTIONS } from "./face-projection-presets.js";
import { FACE_CARDS } from "./face-card-presets.js";
import { FACE_LENSES } from "./face-lens-presets.js";
import { PORTRAIT_SWEEPS } from "./portrait-sweep-presets.js";
import { BODY_BREAKOUT } from "./body-breakout-preset.js";
import { DOODLE } from "./portrait-doodle-preset.js";
import { IXUS } from "./portrait-ixus-preset.js";
import { LIGHT_SCAN } from "./portrait-light-scan-preset.js";
import { COLOR_CYCLE } from "./portrait-parsing-preset.js";
import { MOTION_ECHO } from "./motion-echo-preset.js";
import { AUDIO_CURTAIN } from "./audio-curtain-preset.js";
import { PETALS } from "./portrait-petals-preset.js";
import { AUDIO_PARTICLES } from "./audio-particles-preset.js";
import { BODY_PATHS } from "./body-path-presets.js";
import { BODY_NEON } from "./body-neon-presets.js";
import { BODY_TRAILS } from "./body-trail-presets.js";
import { BODY_ELECTRICS } from "./body-electric-presets.js";
import { PORTRAIT_NEONS } from "./portrait-neon-presets.js";
import { BODY_GEOMETRY } from "./body-geometry-presets.js";
import { PORTRAIT_ARCS } from "./portrait-arc-presets.js";
import { PORTRAIT_SCANS } from "./portrait-scan-presets.js";
import { PORTRAIT_ANGELS } from "./portrait-angel-presets.js";
import { BODY_WAVES } from "./body-wave-presets.js";
import { BODY_MOUNTS } from "./body-mount-presets.js";
import { BODY_SHOULDERS } from "./body-shoulder-presets.js";
import { BODY_CLONES } from "./body-clone-presets.js";
import { BODY_BEAMS } from "./body-beam-presets.js";
import { BODY_PAIRS } from "./body-pair-presets.js";
import { BODY_EMITTERS } from "./body-emitter-presets.js";
import { BODY_SCENES } from "./body-scene-presets.js";
import { BODY_TECH } from "./body-tech-presets.js";
import { TRIGGER_PROFILES } from "./body-trigger-presets.js";
import { PORTRAIT_SPLITS } from "./portrait-split-presets.js";
import { PORTRAIT_PASSES } from "./portrait-pass-presets.js";
import { PORTRAIT_PENCILS } from "./portrait-pencil-presets.js";
import { PORTRAIT_STROKES } from "./portrait-stroke-presets.js";
import { BODY_ANCHORS } from "./body-anchor-presets.js";
import { PORTRAIT_CLONES } from "./portrait-clone-presets.js";
import { PORTRAIT_EDGES } from "./portrait-edge-presets.js";
import { PORTRAIT_LAYERS } from "./portrait-layer-presets.js";
import { PORTRAIT_OVERLAYS } from "./portrait-overlay-presets.js";
import { PORTRAIT_SEQUENCES } from "./portrait-sequence-presets.js";
import { PORTRAIT_FREEZES } from "./portrait-freeze-presets.js";
import { PORTRAIT_PLUMES } from "./portrait-plume-presets.js";
import { PORTRAIT_PHANTOMS } from "./portrait-phantom-presets.js";
import { PORTRAIT_THERMAL } from "./portrait-thermal-presets.js";
import { PORTRAIT_VIDEOS } from "./portrait-video-presets.js";
import { PORTRAIT_SURFACES } from "./portrait-surface-presets.js";
import { PORTRAIT_BILLBOARDS } from "./portrait-billboard-presets.js";
import { PORTRAIT_LIGHTS } from "./portrait-light-presets.js";
import { PORTRAIT_LUMI } from "./portrait-lumi-presets.js";
import { PORTRAIT_CAMERAS } from "./portrait-camera-presets.js";
import { PORTRAIT_RIBBONS } from "./portrait-ribbon-presets.js";
import { PORTRAIT_COLLAGES } from "./portrait-collage-presets.js";
import { PORTRAIT_RAYS } from "./portrait-rays-presets.js";
import { PORTRAIT_PULSES } from "./portrait-pulse-presets.js";
import { PORTRAIT_FLASH_CAMERA } from "./portrait-flash-camera-presets.js";
import { PORTRAIT_ERASERS } from "./portrait-eraser-presets.js";
import { PORTRAIT_FLOW } from "./portrait-flow-presets.js";
import { PORTRAIT_VORTEX } from "./portrait-vortex-presets.js";
import { PORTRAIT_LIQUID_GLITCH } from "./portrait-liquid-glitch-presets.js";
import { PORTRAIT_RAINBOW } from "./portrait-rainbow-presets.js";
import { PORTRAIT_DOOR } from "./portrait-door-presets.js";
import { PORTRAIT_DISTURBANCE } from "./portrait-disturbance-presets.js";
import { PORTRAIT_HAIR } from "./portrait-hair-presets.js";
import { BODY_TITLES } from "./body-title-presets.js";
import { PORTRAIT_DUST } from "./portrait-dust-presets.js";
export const PORTRAIT_PROFILES = [
	...PORTRAIT_DUST,
	...BODY_TITLES,
	...PORTRAIT_HAIR,
	...PORTRAIT_DISTURBANCE,
	...PORTRAIT_DOOR,
	...PORTRAIT_STROBE,
	...PORTRAIT_RAINBOW,
	...PORTRAIT_LIQUID_GLITCH,
	...PORTRAIT_VORTEX,
	...PORTRAIT_FLOW,
	...PORTRAIT_ERASERS,
	...PORTRAIT_SHARDS,
	...PORTRAIT_ELECTRIC_OUTLINE,
	...CAMERA_PORTRAITS,
	...PORTRAIT_SHAKE,
	PORTRAIT_ZOOM,
	...PORTRAIT_DIGITAL,
	...PORTRAIT_ECHO_TRAILS,
	...PORTRAIT_AFTERIMAGES,
	...PORTRAIT_FINISHES,
	...PORTRAIT_FLASH_CAMERA,
	...PORTRAIT_PULSES,
	...PORTRAIT_RAYS,
	...PORTRAIT_COLLAGES,
	...PORTRAIT_RIBBONS,
	...PORTRAIT_CAMERAS,
	{
		name: "瞬间模糊",
		effectId: "7399492162745896226",
		resourceId: "6903409009210954253",
		packageHash: "a3835a806b9c076cddac321971a019ab",
		family: "portrait-effect",
		vip: false,
		requiresMatte: true,
		kind: "instant-blur",
		category: "7730",
		slider: "effects_adjust_blur",
		defaultValue: 1,
		secondarySlider: "effects_adjust_range",
		secondaryDefault: 1,
		script: {
			segments: ["amazingfeature", "lua", "SeekModeScript.lua"],
			size: 4913,
			sha256:
				"dc47e3926a8e5cf8f23dd48ee4183082e7777f5e2c25fed0f6f43c7debd2733c",
		},
		shaders: [
			{
				segments: [
					"amazingfeature",
					"Library",
					"ShaderData",
					"471f07954ab992df65f429835b82f24d",
					"shaderGLES",
					"c43f524fbe252ed63515a42021d75ea1.frag",
				],
				size: 243,
				sha256:
					"1daa75c007305b9dd9142067d6d97db6c694d69367b6c8d672c96778eb64ba26",
			},
			{
				segments: [
					"amazingfeature",
					"Library",
					"ShaderData",
					"d8a794d045b38935f5d726cc5814024e",
					"shaderGLES",
					"4ee46c27111e8df32f8f126604faf266.frag",
				],
				size: 1575,
				sha256:
					"a4ca61efa794ad48a73aa3e8ced77c2cc02bb503ba0233fdca6e7755a453bee0",
			},
			{
				segments: [
					"amazingfeature",
					"Library",
					"ShaderData",
					"f83a9fe52d22a3d020c23f2384411232",
					"shaderGLES",
					"71bad6fe101ad256999338eebd271fb4.frag",
				],
				size: 3742,
				sha256:
					"54425fec86351b7024a4a2def990ebc9d83f6a42b89a38bea18bcd03814198a7",
			},
		],
	},
	{
		name: "妖气",
		effectId: "7408090789609360640",
		resourceId: "6729410038047183364",
		packageHash: "068cd971ca37277f7738b8615de5a6cb",
		family: "portrait-effect",
		vip: false,
		requiresMatte: true,
		kind: "aura",
		category: "34207",
		slider: "effects_adjust_intensity",
		defaultValue: 0.5,
		noise: {
			segments: ["amazingfeature", "image", "noise.png"],
			size: 30269,
			sha256:
				"56e7a2c9859b235581f2a10b00a275b28619cc752f4334ed5a688441b4dd9779",
		},
		script: {
			segments: ["amazingfeature", "lua", "SeekModeScript.lua"],
			size: 2833,
			sha256:
				"70f815bb30d9e437aa0e9738e3c66a69e366ee22b9510bba143755e421e5bd57",
		},
		shaders: [
			{
				segments: [
					"amazingfeature",
					"Library",
					"ShaderData",
					"ac01dcfa170a99095e2c1b7118df472c",
					"shaderGLES",
					"07aec08213ed9b243109efc462002efb.frag",
				],
				size: 853,
				sha256:
					"6733f7b5c07f2ba7e5f91ebe8ee93ff752818bac4480e0314134764e1a34be60",
			},
			{
				segments: [
					"amazingfeature",
					"Library",
					"ShaderData",
					"fd20aa833b6515664436a375419702e2",
					"shaderGLES",
					"6b4d51ba8bf7e3c2b3af3ea663fdc6bb.frag",
				],
				size: 1246,
				sha256:
					"2c1e821c9230fe89bb45874a19c5b066fdab0993c7f40087029faf556d02944a",
			},
			{
				segments: [
					"amazingfeature",
					"Library",
					"ShaderData",
					"9493195a92c817d4736fbaebedd406bb",
					"shaderGLES",
					"0c1ac48f5802348ced46ab255e1608fb.frag",
				],
				size: 623,
				sha256:
					"53600342fc5ea8760b27dd2e3ec6bb3433da6aada2fdd65f20cfa05fbba056d2",
			},
		],
	},
	...PORTRAIT_FREEZES,
	...PORTRAIT_PLUMES,
	...PORTRAIT_PHANTOMS,
	...PORTRAIT_THERMAL,
	...PORTRAIT_EDGES,
	...PORTRAIT_OVERLAYS,
	...PORTRAIT_SEQUENCES,
	...PORTRAIT_LAYERS,
	...PORTRAIT_VIDEOS,
	...PORTRAIT_LUMI,
	...PORTRAIT_LIGHTS,
	...PORTRAIT_BILLBOARDS,
	...PORTRAIT_SURFACES,
	...PORTRAIT_CLONES,
	...BODY_ANCHORS,
	...PORTRAIT_STROKES,
	...PORTRAIT_PENCILS,
	...PORTRAIT_ENTRANCES,
	...PORTRAIT_PASSES,
	...PORTRAIT_SPLITS,
	...TRIGGER_PROFILES,
	...BODY_PAIRS,
	...BODY_BEAMS,
	...BODY_CLONES,
	...BODY_SHOULDERS,
	...BODY_MOUNTS,
	...BODY_WAVES,
	...PORTRAIT_DEPTH,
	...PORTRAIT_BOKEH,
	...PORTRAIT_RELIGHT,
	...PORTRAIT_LIGHTNING,
	...PORTRAIT_THUNDER,
	...PORTRAIT_FLASH_ZOOM,
	...PORTRAIT_GLITTER_FALL,
	...PORTRAIT_BEAM_SHAKE,
	...PORTRAIT_DISPERSION,
	...PORTRAIT_ANGELS,
	...PORTRAIT_SCANS,
	...PORTRAIT_ARCS,
	...BODY_GEOMETRY,
	...PORTRAIT_NEONS,
	...BODY_ELECTRICS,
	BODY_BREAKOUT,
	MOTION_ECHO,
	DOODLE,
	IXUS,
	COLOR_CYCLE,
	LIGHT_SCAN,
	AUDIO_CURTAIN,
	PETALS,
	AUDIO_PARTICLES,
	...BODY_PATHS,
	...BODY_NEON,
	...BODY_TRAILS,
	...FACE_PROJECTIONS,
	...FACE_LENSES,
	...FACE_CARDS,
	...PORTRAIT_SWEEPS,
	...BODY_EMITTERS,
	...BODY_SCENES,
	...BODY_TECH,
] as const;
