import { LAYER_GLASS_COUNTDOWN_PRESETS } from "./layer-glass-countdown-presets.js";
import { LAYER_LO_FI_PRESETS } from "./layer-lo-fi-presets.js";
import { LAYER_NEWSPAPER_PRESETS } from "./layer-newspaper-presets.js";
import { LAYER_PIANO_PRESETS } from "./layer-piano-presets.js";
import { LAYER_RIPPLE_STROBE_PRESETS } from "./layer-ripple-strobe-presets.js";
import { LAYER_GOLD_STARS_PRESETS } from "./layer-gold-stars-presets.js";
import { LAYER_PRISM_IMPACT_PRESETS } from "./layer-prism-impact-presets.js";
import { SCENE_DUST_PRESETS } from "./scene-dust-presets.js";
import { SEEK_STARLIGHT_PRESETS } from "./seek-starlight-presets.js";
import { SCENE_COLLAPSE_PRESETS } from "./scene-collapse-presets.js";
import { LAYER_STACKED_WINDOWS_PRESETS } from "./layer-stacked-windows-presets.js";
import { LAYER_HEART_SWEEP_PRESETS } from "./layer-heart-sweep-presets.js";
import { SEEK_CCD_PRESETS } from "./seek-ccd-presets.js";
import { SEEK_SPIN_PRESETS } from "./seek-spin-presets.js";
import type { SpinKind } from "./seek-spin.js";
import { SEEK_FILM_SHAKE_PRESETS } from "./seek-film-shake-presets.js";
import { SEEK_PIXEL_SHOCK_PRESETS } from "./seek-pixel-shock-presets.js";
import { SEEK_DOUBLE_GLOW_PRESETS } from "./seek-double-glow-presets.js";
import { SCENE_BASS_PRESETS } from "./scene-bass-presets.js";
import { SEEK_ROUND_MONITOR_PRESETS } from "./seek-round-monitor-presets.js";
import { LAYER_WINDOW_PRESETS } from "./layer-window-presets.js";
import { SEEK_WATERFALL_PRESETS } from "./seek-waterfall-presets.js";
import { SCENE_NEON_PRESETS } from "./scene-neon-presets.js";
import { SEEK_PIXEL_SORT_PRESETS } from "./seek-pixel-sort-presets.js";
import { SEEK_PLAYER_PRESETS } from "./seek-player-presets.js";
import { LAYER_SEQUENCED_PRESETS } from "./layer-sequenced-presets.js";
import type { SequencedKind } from "./layer-sequenced.js";
import { LAYER_VIBRATION_PRESETS } from "./layer-vibration-presets.js";
import type { VibrationKind } from "./layer-vibration.js";
import { SCENE_ALBUM_PRESETS } from "./scene-album-presets.js";
import type { SceneAlbumKind } from "./scene-album.js";
import { SCENE_DOTS_PRESETS } from "./scene-dots-presets.js";
import type { SceneDotsKind } from "./scene-dots.js";
import { SCENE_CARDS_PRESETS } from "./scene-cards-presets.js";
import type { SceneCardsKind } from "./scene-cards.js";
import { SCENE_BEAT_PRESETS } from "./scene-beat-presets.js";
import type { SceneBeatKind } from "./scene-beat.js";
import { LAYER_SNAPSHOT_PRESETS } from "./layer-snapshot-presets.js";
import type { SnapshotKind } from "./layer-snapshot.js";
import { LAYER_SCAN_PRESETS } from "./layer-scan-presets.js";
import type { ScanKind } from "./layer-scan.js";
import { LAYER_TUNNEL_PRESETS } from "./layer-tunnel-presets.js";
import type { TunnelKind } from "./layer-tunnel.js";
import { LAYER_HANDHELD_PRESETS } from "./layer-handheld-presets.js";
import type { HandheldKind } from "./layer-handheld.js";
import { SCENE_SOLID_PRESETS } from "./scene-solid-presets.js";
import type { SceneSolidKind } from "./scene-solid.js";
import { SCENE_LAYERS_PRESETS } from "./scene-layers-presets.js";
import type { SceneLayersKind } from "./scene-layers.js";
import { SCENE_SCREEN_PRESETS } from "./scene-screen-presets.js";
import type { SceneScreenKind } from "./scene-screen.js";
import { SEEK_GRAIN_PRESETS } from "./seek-grain-presets.js";
import type { GrainKind } from "./seek-grain.js";
import {
	SEEK_DIGITAL_PRESETS,
	type DigitalKind,
} from "./seek-digital-presets.js";
import { SEEK_DISC_PRESETS } from "./seek-disc-presets.js";
import type { DiscKind } from "./seek-disc.js";
import { SEEK_RIPPLE_PRESETS } from "./seek-ripple-presets.js";
import type { RippleKind } from "./seek-ripple.js";
import { LAYER_TYNDALL_PRESETS } from "./layer-tyndall-presets.js";
import type { TyndallKind } from "./layer-tyndall.js";
import { LAYER_STARS_PRESETS } from "./layer-stars-presets.js";
import type { StarsKind } from "./layer-stars.js";
import { LAYER_DISPERSION_PRESETS } from "./layer-dispersion-presets.js";
import type { DispersionKind } from "./layer-dispersion.js";
import { LAYER_VHS_PRESETS } from "./layer-vhs-presets.js";
import type { VhsKind } from "./layer-vhs.js";
import { SEEK_FLIP_PRESETS } from "./seek-flip-presets.js";
import type { FlipKind } from "./seek-flip.js";
import { LAYER_BENT_PRESETS } from "./layer-bent-presets.js";
import type { BentKind } from "./layer-bent.js";
import { LAYER_STUTTER_PRESETS } from "./layer-stutter-presets.js";
import type { StutterKind } from "./layer-stutter.js";
import { LAYER_WHIRL_PRESETS } from "./layer-whirl-presets.js";
import type { WhirlKind } from "./layer-whirl.js";
import { LAYER_HAZE_PRESETS } from "./layer-haze-presets.js";
import type { HazeKind } from "./layer-haze.js";
import { SEEK_LIVE_INTRO_PRESETS } from "./seek-live-intro-presets.js";
import type { LiveIntroKind } from "./seek-live-intro.js";
import { LAYER_UNLOCK_PRESETS } from "./layer-unlock-presets.js";
import type { UnlockKind } from "./layer-unlock.js";
import { LAYER_ORB_PRESETS } from "./layer-orb-presets.js";
import type { OrbKind } from "./layer-orb.js";
import { LAYER_BARS_PRESETS } from "./layer-bars-presets.js";
import type { BarsKind } from "./layer-bars.js";
import { LAYER_HALO_PRESETS } from "./layer-halo-presets.js";
import type { HaloKind } from "./layer-halo.js";
import { LAYER_OVERLAP_PRESETS } from "./layer-overlap-presets.js";
import type { OverlapKind } from "./layer-overlap.js";
import { LAYER_HEAPED_PRESETS } from "./layer-heaped-presets.js";
import type { HeapedKind } from "./layer-heaped.js";
import { LAYER_PEEL_PRESETS } from "./layer-peel-presets.js";
import type { PeelKind } from "./layer-peel.js";
import { LAYER_PAPER_PRESETS } from "./layer-paper-presets.js";
import type { PaperKind } from "./layer-paper.js";
import { SEEK_SHAKE_PRESETS } from "./seek-shake-presets.js";
import { SEEK_PUSH_PRESETS } from "./seek-push-presets.js";
import type { PushKind } from "./seek-push.js";
import { SEEK_HEARTBEAT_PRESETS } from "./seek-heartbeat-presets.js";
import type { HeartbeatKind } from "./seek-heartbeat.js";
import { LAYER_LOUPE_PRESETS } from "./layer-loupe-presets.js";
import type { LoupeKind } from "./layer-loupe.js";
import { LAYER_TOGGLE_PRESETS } from "./layer-toggle-presets.js";
import type { ToggleKind } from "./layer-toggle.js";
import { SEEK_FLASH_MOTION_PRESETS } from "./seek-flash-motion-presets.js";
import type { FlashMotionKind } from "./seek-flash-motion.js";
import { SEEK_RECOIL_PRESETS } from "./seek-recoil-presets.js";
import type { RecoilKind } from "./seek-recoil.js";
import { SEEK_FLICKER_PRESETS } from "./seek-flicker-presets.js";
import type { FlickerKind } from "./seek-flicker.js";
import { LAYER_INSTANT_PRESETS } from "./layer-instant-presets.js";
import type { InstantKind } from "./layer-instant.js";
import { LAYER_FINDER_PRESETS } from "./layer-finder-presets.js";
import type { FinderKind } from "./layer-finder.js";
import { LAYER_APERTURE_PRESETS } from "./layer-aperture-presets.js";
import type { ApertureKind } from "./layer-aperture.js";
import { LAYER_CINEMA_PRESETS } from "./layer-cinema-presets.js";
import type { CinemaKind } from "./layer-cinema.js";
import { LAYER_PRISM_PRESETS } from "./layer-prism-presets.js";
import type { PrismKind } from "./layer-prism.js";
import { SEEK_HDR_PRESETS } from "./seek-hdr-presets.js";
import type { HdrKind } from "./seek-hdr.js";
import { SEEK_BLOOM_PRESETS } from "./seek-bloom-presets.js";
import type { BloomKind } from "./seek-bloom.js";
import { SEEK_FOCUS_PRESETS } from "./seek-focus-presets.js";
import type { FocusKind } from "./seek-focus.js";
import { LAYER_RADIANT_PRESETS } from "./layer-radiant-presets.js";
import type { RadiantKind } from "./layer-radiant.js";
import { LAYER_SHINE_PRESETS } from "./layer-shine-presets.js";
import type { ShineKind } from "./layer-shine.js";
import { LAYER_ALBUM_PRESETS } from "./layer-album-presets.js";
import type { LumiAlbumKind } from "./layer-album.js";
import { LAYER_PULSE_SEEK_PRESETS } from "./layer-pulse-seek-presets.js";
import type { PulseSeekKind } from "./layer-pulse-seek.js";
import { LAYER_PORTAL_PRESETS } from "./layer-portal-presets.js";
import type { PortalKind } from "./layer-portal.js";
import { SEEK_MONTAGE_PRESETS } from "./seek-montage-presets.js";
import type { MontageKind } from "./seek-montage.js";
import { LAYER_KINETIC_PRESETS } from "./layer-kinetic-presets.js";
import type { KineticKind } from "./layer-kinetic.js";
import { SEEK_COLLECTION_PRESETS } from "./seek-collection-presets.js";
import type { CollectionKind } from "./seek-collection.js";
import { LAYER_PUZZLE_PRESETS } from "./layer-puzzle-presets.js";
import type { PuzzleKind } from "./layer-puzzle.js";
import { SEEK_ALBUM_PRESETS } from "./seek-album-presets.js";
import type { AlbumKind } from "./seek-album.js";
import { LAYER_STARLIGHT_PRESETS } from "./layer-starlight-presets.js";
import type { StarlightKind } from "./layer-starlight.js";
import { LAYER_FOOTAGE_PRESETS } from "./layer-footage-presets.js";
import type { FootageKind } from "./layer-footage.js";
import { LAYER_FLIGHT_CURTAIN_PRESETS } from "./layer-flight-curtain-presets.js";
import { LAYER_FLIGHT_CASCADE_PRESETS } from "./layer-flight-cascade-presets.js";
import { LAYER_FLIGHT_PRESETS } from "./layer-flight-presets.js";
import type { FlightKind } from "./layer-flight.js";
import { LAYER_GREETING_PRESETS } from "./layer-greeting-presets.js";
import type { GreetingKind } from "./layer-greeting.js";
import {
	SEEK_BLUE_FLASH_PRESETS,
	type BlueFlashKind,
	SEEK_GLITTER_PRESETS,
	type GlitterKind,
} from "./seek-lighting-animated-presets.js";
import { LAYER_CARDS_GLOW_PRESETS } from "./layer-cards-glow-presets.js";
import type { CardGlowKind } from "./layer-cards-glow.js";
import { LAYER_NOISE_PRESETS } from "./layer-noise-presets.js";
import type { NoiseKind } from "./layer-noise.js";
import { SEEK_LIGHTING_PRESETS } from "./seek-lighting-presets.js";
import type { LightingKind } from "./seek-lighting-presets.js";
import { LAYER_CARDS_PRESETS } from "./layer-cards-presets.js";
import type { CardsKind } from "./layer-cards.js";
import { SEEK_IMAGING_PRESETS } from "./seek-imaging-presets.js";
import type { ImagingKind } from "./seek-imaging.js";
import { LAYER_WIPE_PRESETS } from "./layer-wipe-presets.js";
import { SEEK_ANALOG_PRESETS } from "./seek-analog-presets.js";
import type { AnalogKind } from "./seek-analog.js";
import { SEEK_CAMERA_FLASH } from "./seek-camera-flash-presets.js";
import type { CameraFlashKind } from "./seek-camera-flash.js";
import { SEEK_ZOOM_CAMERA } from "./seek-zoom-camera-presets.js";
import type { ZoomCameraKind } from "./seek-zoom-camera.js";
import { SEEK_LOW_CCD_PRESETS } from "./seek-low-ccd-presets.js";
import { SEEK_FLIP_CURTAIN } from "./seek-flip-curtain-presets.js";
import type { WipeKind } from "./layer-wipe.js";
import {
	SEEK_RECORDER_PRESETS,
	type RecorderKind,
} from "./seek-recorder-presets.js";
import { LAYER_PANELS_PRESETS } from "./layer-panels-presets.js";
import type { PanelKind } from "./layer-panels.js";
import {
	SEEK_VINTAGE_PRESETS,
	type VintageKind,
} from "./seek-vintage-presets.js";

import { SEEK_SEGMENTS_PRESETS } from "./seek-segments-presets.js";
import type { SegmentKind } from "./seek-segments.js";
import { LAYER_VEIL_PRESETS } from "./layer-veil-presets.js";
import type { VeilKind } from "./layer-veil.js";
import { SEEK_RAYS_PRESETS } from "./seek-rays-presets.js";
import type { ClipPin } from "./layer-video.js";
import { SEEK_CENTER_PRESETS } from "./seek-center-presets.js";
import { SEEK_SURFACE_PRESETS } from "./seek-surface-presets.js";
import { SEEK_RETIME_PRESETS } from "./seek-retime-presets.js";
import type { RetimeKind } from "./seek-retime.js";
import { SEEK_CASSETTE_PRESETS } from "./seek-cassette-presets.js";
import type { CassetteKind } from "./seek-cassette.js";
import { LAYER_FESTIVAL_PRESETS } from "./layer-festival-presets.js";
import type { FestivalKind } from "./layer-festival.js";
import { SEEK_MASKS_PRESETS } from "./seek-masks-presets.js";
import type { MaskKind } from "./seek-masks.js";
import { SEEK_EXPOSURE_PRESETS } from "./seek-exposure-presets.js";
import type { ExposureKind } from "./seek-exposure.js";
import { LAYER_REVEAL_PRESETS } from "./layer-reveal-presets.js";
import type { RevealKind } from "./layer-reveal.js";
import { LAYER_LIGHT_PRESETS } from "./layer-light-presets.js";
import type { LightKind } from "./layer-light.js";
import { LAYER_DISTORTION_PRESETS } from "./layer-distortion-presets.js";
import type { DistortionKind } from "./layer-distortion.js";
import { SEEK_BOUNCE_PRESETS } from "./seek-bounce-presets.js";
import type { BounceKind } from "./seek-bounce.js";
import { LAYER_MESH_PRESETS } from "./layer-mesh-presets.js";
import type { MeshKind } from "./layer-mesh.js";
import { LAYER_COUNTDOWN_PRESETS } from "./layer-countdown-presets.js";
import type { CountdownKind } from "./layer-countdown.js";
import { SEEK_PULSE_PRESETS } from "./seek-pulse-presets.js";
import type { PulseKind } from "./seek-pulse.js";
import { LAYER_SCENE_PRESETS } from "./layer-scene-presets.js";
import type { SceneKind } from "./layer-scene.js";
import { LAYER_PRESETS } from "./layer-presets.js";
import type { LayerKind } from "./layer-stack.js";
import { SEEK_CANVAS_PRESETS } from "./seek-canvas-presets.js";
import type { CanvasKind } from "./seek-canvas.js";
import { SEEK_TRAILS_PRESETS } from "./seek-trails-presets.js";
import type { TrailKind } from "./seek-trails.js";
import {
	SEEK_PARTICLE_PRESETS,
	type SeekParticleKind,
} from "./seek-particle-presets.js";
import { LUMI_LUA_PRESETS, type LumiLuaKind } from "./lumi-lua-presets.js";
import {
	SEEK_LIGHT_PRESETS,
	type SeekLightKind,
} from "./seek-light-presets.js";
import { SEEK_RETRO_PRESETS } from "./seek-retro-presets.js";
import { SEEK_FILM_PRESETS } from "./seek-film-presets.js";
import type { RetroKind } from "./seek-retro.js";
import type { TextureSequence } from "./seek-stream.js";
import { SEEK_OPTICS_PRESETS, type OpticsKind } from "./seek-optics-presets.js";
import { SEEK_BLUR_PRESETS } from "./seek-blur-presets.js";
import type { PresetControls } from "./animated-presets.js";
import type { TexturePin, MaterialPin } from "./screen-asset.js";
export interface SeekPreset extends PresetControls {
	family: "seek";
	kind:
		| WipeKind
		| ImagingKind
		| CardsKind
		| LightingKind
		| NoiseKind
		| GlitterKind
		| CardGlowKind
		| BlueFlashKind
		| GreetingKind
		| FlightKind
		| FootageKind
		| StarlightKind
		| AlbumKind
		| PuzzleKind
		| CollectionKind
		| KineticKind
		| MontageKind
		| PortalKind
		| PulseSeekKind
		| LumiAlbumKind
		| ShineKind
		| RadiantKind
		| FocusKind
		| BloomKind
		| HdrKind
		| PrismKind
		| CinemaKind
		| ApertureKind
		| FinderKind
		| InstantKind
		| FlickerKind
		| RecoilKind
		| FlashMotionKind
		| ToggleKind
		| LoupeKind
		| HeartbeatKind
		| (typeof SEEK_SHAKE_PRESETS)[number]["kind"]
		| PushKind
		| PaperKind
		| PeelKind
		| HeapedKind
		| OverlapKind
		| HaloKind
		| BarsKind
		| OrbKind
		| UnlockKind
		| LiveIntroKind
		| HazeKind
		| WhirlKind
		| StutterKind
		| BentKind
		| FlipKind
		| VhsKind
		| DispersionKind
		| StarsKind
		| TyndallKind
		| RippleKind
		| "low-ccd"
		| "flip-curtain"
		| DigitalKind
		| DiscKind
		| GrainKind
		| SceneScreenKind
		| SceneLayersKind
		| SceneSolidKind
		| HandheldKind
		| TunnelKind
		| ScanKind
		| SnapshotKind
		| SceneBeatKind
		| SceneCardsKind
		| SceneDotsKind
		| SceneAlbumKind
		| VibrationKind
		| SequencedKind
		| VeilKind
		| SegmentKind
		| VintageKind
		| PanelKind
		| RecorderKind
		| CanvasKind
		| LayerKind
		| SceneKind
		| SpinKind
		| "film-shake"
		| "pixel-sort"
		| "double-glow"
		| "bass-glitch"
		| "round-monitor"
		| "butterfly-window"
		| "waterfall"
		| "glass-countdown"
		| "lo-fi"
		| "newspaper-tear"
		| "piano-flow"
		| "ripple-strobe"
		| "gold-stars"
		| "prism-impact"
		| "dust-assemble"
		| "starlight-zoom"
		| "scene-collapse"
		| "stacked-windows"
		| "heart-sweep"
		| "ccd"
		| "neon-countdown"
		| "pixel-shock"
		| "spectrum-player"
		| PulseKind
		| CountdownKind
		| MeshKind
		| BounceKind
		| DistortionKind
		| LightKind
		| RevealKind
		| ExposureKind
		| MaskKind
		| FestivalKind
		| CassetteKind
		| "particle-rays"
		| "surface-blur"
		| "center-flash"
		| RetimeKind
		| TrailKind
		| LumiLuaKind
		| AnalogKind
		| CameraFlashKind
		| ZoomCameraKind
		| SeekParticleKind
		| SeekLightKind
		| RetroKind
		| OpticsKind
		| "swing"
		| "pulse"
		| "duotone"
		| "signal"
		| "season"
		| "frost"
		| "crack"
		| "flash"
		| "flare"
		| "strobe"
		| "blue-line"
		| "tilt-shift"
		| "midnight"
		| "spin-focus"
		| "cross-shake";
	name: string;
	effectId: string;
	resourceId: string;
	packageHash: string;
	category: string;
	vip: boolean;
	fragment: MaterialPin;
	animation?: MaterialPin;
	stages?: readonly MaterialPin[];
	textures: readonly TexturePin[];
	clips?: readonly ClipPin[];
	streams?: readonly TextureSequence[];
}
export const SEEK_PRESETS: readonly SeekPreset[] = [
	...SEEK_ZOOM_CAMERA,
	...SEEK_CAMERA_FLASH,
	...SEEK_ANALOG_PRESETS,
	...LAYER_WIPE_PRESETS,
	...SEEK_IMAGING_PRESETS,
	...LAYER_CARDS_PRESETS,
	...SEEK_LIGHTING_PRESETS,
	...LAYER_NOISE_PRESETS,
	...SEEK_GLITTER_PRESETS,
	...LAYER_CARDS_GLOW_PRESETS,
	...SEEK_BLUE_FLASH_PRESETS,
	...LAYER_GREETING_PRESETS,
	...LAYER_FLIGHT_PRESETS,
	...LAYER_FLIGHT_CASCADE_PRESETS,
	...LAYER_FLIGHT_CURTAIN_PRESETS,
	...LAYER_FOOTAGE_PRESETS,
	...LAYER_STARLIGHT_PRESETS,
	...SEEK_ALBUM_PRESETS,
	...LAYER_PUZZLE_PRESETS,
	...SEEK_COLLECTION_PRESETS,
	...LAYER_KINETIC_PRESETS,
	...SEEK_MONTAGE_PRESETS,
	...LAYER_PORTAL_PRESETS,
	...LAYER_PULSE_SEEK_PRESETS,
	...LAYER_ALBUM_PRESETS,
	...LAYER_SHINE_PRESETS,
	...LAYER_RADIANT_PRESETS,
	...SEEK_FOCUS_PRESETS,
	...SEEK_BLOOM_PRESETS,
	...SEEK_HDR_PRESETS,
	...LAYER_PRISM_PRESETS,
	...LAYER_CINEMA_PRESETS,
	...LAYER_APERTURE_PRESETS,
	...LAYER_FINDER_PRESETS,
	...LAYER_INSTANT_PRESETS,
	...SEEK_FLICKER_PRESETS,
	...SEEK_RECOIL_PRESETS,
	...SEEK_FLASH_MOTION_PRESETS,
	...LAYER_TOGGLE_PRESETS,
	...LAYER_LOUPE_PRESETS,
	...SEEK_HEARTBEAT_PRESETS,
	...SEEK_SHAKE_PRESETS,
	...SEEK_PUSH_PRESETS,
	...LAYER_PAPER_PRESETS,
	...LAYER_PEEL_PRESETS,
	...LAYER_HEAPED_PRESETS,
	...LAYER_OVERLAP_PRESETS,
	...LAYER_HALO_PRESETS,
	...LAYER_BARS_PRESETS,
	...LAYER_ORB_PRESETS,
	...LAYER_UNLOCK_PRESETS,
	...SEEK_LIVE_INTRO_PRESETS,
	...LAYER_HAZE_PRESETS,
	...LAYER_WHIRL_PRESETS,
	...LAYER_STUTTER_PRESETS,
	...LAYER_BENT_PRESETS,
	...SEEK_FLIP_PRESETS,
	...LAYER_VHS_PRESETS,
	...LAYER_DISPERSION_PRESETS,
	...LAYER_STARS_PRESETS,
	...LAYER_TYNDALL_PRESETS,
	...SEEK_RIPPLE_PRESETS,
	...SEEK_LOW_CCD_PRESETS,
	...SEEK_FLIP_CURTAIN,
	...SEEK_DIGITAL_PRESETS,
	...SEEK_DISC_PRESETS,
	...SEEK_GRAIN_PRESETS,
	...SCENE_SCREEN_PRESETS,
	...SCENE_LAYERS_PRESETS,
	...SCENE_SOLID_PRESETS,
	...LAYER_HANDHELD_PRESETS,
	...LAYER_TUNNEL_PRESETS,
	...LAYER_SCAN_PRESETS,
	...LAYER_SNAPSHOT_PRESETS,
	...SCENE_BEAT_PRESETS,
	...SCENE_CARDS_PRESETS,
	...SCENE_DOTS_PRESETS,
	...SCENE_ALBUM_PRESETS,
	...LAYER_VIBRATION_PRESETS,
	...LAYER_SEQUENCED_PRESETS,
	...LAYER_VEIL_PRESETS,
	...SEEK_SEGMENTS_PRESETS,
	...SEEK_VINTAGE_PRESETS,
	...LAYER_PANELS_PRESETS,
	...SEEK_RECORDER_PRESETS,
	...SEEK_CANVAS_PRESETS,
	...LAYER_PRESETS,
	...LAYER_SCENE_PRESETS,
	...SEEK_FILM_SHAKE_PRESETS,
	...SEEK_SPIN_PRESETS,
	...SEEK_PLAYER_PRESETS,
	...SEEK_PIXEL_SORT_PRESETS,
	...SEEK_DOUBLE_GLOW_PRESETS,
	...SCENE_BASS_PRESETS,
	...SEEK_ROUND_MONITOR_PRESETS,
	...LAYER_WINDOW_PRESETS,
	...SEEK_WATERFALL_PRESETS,
	...LAYER_GLASS_COUNTDOWN_PRESETS,
	...LAYER_LO_FI_PRESETS,
	...LAYER_NEWSPAPER_PRESETS,
	...LAYER_PIANO_PRESETS,
	...LAYER_RIPPLE_STROBE_PRESETS,
	...LAYER_GOLD_STARS_PRESETS,
	...LAYER_PRISM_IMPACT_PRESETS,
	...SCENE_DUST_PRESETS,
	...SEEK_STARLIGHT_PRESETS,
	...SCENE_COLLAPSE_PRESETS,
	...LAYER_STACKED_WINDOWS_PRESETS,
	...LAYER_HEART_SWEEP_PRESETS,
	...SEEK_CCD_PRESETS,
	...SCENE_NEON_PRESETS,
	...SEEK_PIXEL_SHOCK_PRESETS,
	...SEEK_PULSE_PRESETS,
	...LAYER_COUNTDOWN_PRESETS,
	...LAYER_MESH_PRESETS,
	...SEEK_BOUNCE_PRESETS,
	...LAYER_DISTORTION_PRESETS,
	...LAYER_LIGHT_PRESETS,
	...LAYER_REVEAL_PRESETS,
	...SEEK_EXPOSURE_PRESETS,
	...SEEK_MASKS_PRESETS,
	...LAYER_FESTIVAL_PRESETS,
	...SEEK_CASSETTE_PRESETS,
	...SEEK_RAYS_PRESETS,
	...SEEK_SURFACE_PRESETS,
	...SEEK_CENTER_PRESETS,
	...SEEK_RETIME_PRESETS,
	...SEEK_TRAILS_PRESETS,
	...SEEK_BLUR_PRESETS,
	...SEEK_OPTICS_PRESETS,
	...SEEK_LIGHT_PRESETS,
	...SEEK_PARTICLE_PRESETS,
	...LUMI_LUA_PRESETS,
	...SEEK_RETRO_PRESETS,
	...SEEK_FILM_PRESETS,
	{
		"family": "seek",
		"kind": "swing",
		"effectId": "7399496337986768162",
		"name": "幻术摇摆",
		"resourceId": "6926400232615842318",
		"packageHash": "e26d76b55e7d98827baf40a7e494658b",
		"category": "7730",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 1,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/4e325dea9c56e6fa419751ed34d51c50/shaderGLES/4b19f3eddfe6e96846b37de8beb91ec5.frag",
			"size": 1399,
			"sha256":
				"327ce4ac164dbfa59874edff37e5864131f717f294fad24bb1c2adeaa865e208",
		},
		"textures": [
			{
				"file": "AmazingFeature/image/1.png",
				"size": 160943,
				"sha256":
					"70af01a04f08411632ab3070f628e6a3bf8fedcfbad480eb9b0a3b6acbcdb737",
				"name": "filterTexture1",
				"width": 512,
				"height": 512,
			},
			{
				"file": "AmazingFeature/image/2.png",
				"size": 242254,
				"sha256":
					"64fc271655a2bcd9a338bcf9f22b63ee30347646be3a283e260c6359fd4c186d",
				"name": "filterTexture2",
				"width": 512,
				"height": 512,
			},
		],
	},
	{
		"family": "seek",
		"kind": "pulse",
		"effectId": "7399493163171286307",
		"name": "脉搏跳动",
		"resourceId": "7052226294972420621",
		"packageHash": "357a5c99f199649c0daabd9d535627b8",
		"category": "7730",
		"vip": true,
		"slider": "effects_adjust_luminance",
		"defaultValue": 0.8,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.9,
		"extraControls": [
			{
				"key": "effects_adjust_filter",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.7,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/7d7be887361ef09c1fd37989fed04bbd/shaderGLES/5ccd5a0dc9629bd11c168be06e5aabd7.frag",
			"size": 2243,
			"sha256":
				"d2c1ec4d39e00b217f223bee48d5565d2f21d44675c4b7f15fde599855db646e",
		},
		"textures": [
			{
				"file": "AmazingFeature/image/filter.png",
				"size": 953746,
				"sha256":
					"6e727bff1a00060b554bb08e727121e82c277b2dcf6a25e4093f6382d7d160ac",
				"name": "filterImageTexture",
				"width": 1024,
				"height": 1024,
			},
		],
	},
	{
		"family": "seek",
		"kind": "duotone",
		"effectId": "7399493392972975412",
		"name": "红蓝魔",
		"resourceId": "7122384870294163975",
		"packageHash": "9dbed663a43b9f23954170115784a88c",
		"category": "37381",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 0,
		"extraControls": [
			{
				"key": "effects_adjust_filter",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/e78b343a5a033f394dec98707ae359f2/shaderGLES/1a2372ffd032549b99494a70a72bfd2c.frag",
			"size": 1116,
			"sha256":
				"3b284459175c82df5776af60ca36d16e3c853c27fc39bc0a5d18fd2b208bf9e0",
		},
		"textures": [
			{
				"file": "AmazingFeature/image/filter1.png",
				"size": 94944,
				"sha256":
					"094308f31cd2709ad15862986f91a0fa4fab866b5cdbf55463874ed4f236f618",
				"name": "u_lut1",
				"width": 512,
				"height": 512,
			},
			{
				"file": "AmazingFeature/image/filter2.png",
				"size": 92794,
				"sha256":
					"4a04155e31e535ba4e1be9a65d3a2c244d2bf818fc339f63d8723624b273248a",
				"name": "u_lut2",
				"width": 512,
				"height": 512,
			},
		],
	},
	{
		"family": "seek",
		"kind": "signal",
		"effectId": "7399493121500859648",
		"name": "X-Signal",
		"resourceId": "6709706971638927875",
		"packageHash": "63d0d762e01086f188e331b08955bd6c",
		"category": "7730",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/18c700ca34226ca953724eb05716799c/shaderGLES/b111665be7eeef7e9ff560598d61377e.frag",
			"size": 2514,
			"sha256":
				"8bdca9630d5fc567e632a48cefaf1c0c42b5aa73969c164a646ef6b181e7094c",
		},
		"textures": [
			{
				"file": "amazingfeature/image/noise.png",
				"size": 229776,
				"sha256":
					"1ba5611d8bade82b23ca627a62018dae234d0682bb7a9ead6c9c08c14c5ba467",
				"name": "inputImageTexture2",
				"width": 256,
				"height": 256,
			},
		],
	},
	{
		"family": "seek",
		"kind": "season",
		"effectId": "7399494132881771776",
		"name": "变秋天",
		"resourceId": "7012941093520020004",
		"packageHash": "906fb5a9a76bb7eed192f22c082ae5b6",
		"category": "7728",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 1,
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/fa216982df39ac87079375c066c06139/shaderGLES/df6ce16425318a0b3f244755afe96b40.frag",
			"size": 2508,
			"sha256":
				"20d3cd4ca1c24fb474da929dd592f3b3d82702eb5716e80dbfabbc7e25edd5d4",
		},
		"textures": [
			{
				"file": "amazingfeature/image/noise1.png",
				"size": 18083,
				"sha256":
					"236602c253560bafef28e4b5c28104a902f6415cae392d4a35684abc1e186efb",
				"name": "NoiseTex",
				"width": 96,
				"height": 96,
			},
			{
				"file": "amazingfeature/image/summer.png",
				"size": 205452,
				"sha256":
					"154ee0af480ad016a648cf7e4b7b79761a3dd424c1fa715a4f5d0f660a4b194b",
				"name": "LutTexture1",
				"width": 512,
				"height": 512,
			},
			{
				"file": "amazingfeature/image/autumn.png",
				"size": 282755,
				"sha256":
					"678b670e0515c98ea3ed2106f5ea1c8b789d21e32ba9b076a1b4997216ac3791",
				"name": "LutTexture2",
				"width": 512,
				"height": 512,
			},
		],
	},
	{
		"family": "seek",
		"kind": "frost",
		"effectId": "7399495226424904960",
		"name": "磨砂纹理",
		"resourceId": "6732693826135134734",
		"packageHash": "59e30baf88957fb1718a936c53c6789c",
		"category": "5913775",
		"vip": false,
		"slider": "effects_adjust_texture",
		"defaultValue": 1,
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/3ef31635a80c9c630015ff63b3cff0a6/shaderGLES/045ad66f1e3b9d36d5d997e585dd60d4.frag",
			"size": 14768,
			"sha256":
				"607c39f39d76a2301da69614c498233a42783f1c813129c23f0fa5d918b01f17",
		},
		"textures": [
			{
				"file": "amazingfeature/image/a0.png",
				"size": 905389,
				"sha256":
					"95755aab15440ce7ccc3c4954529de427cc3b69831c49974d8f03b7539f9a1c4",
				"name": "blendTexture",
				"width": 1125,
				"height": 2000,
			},
		],
	},
	{
		"family": "seek",
		"kind": "crack",
		"effectId": "7399497568465489186",
		"name": "裂开了",
		"resourceId": "6944914067702157861",
		"packageHash": "e6ddb8ad0875fbc189ca77e1672b7dea",
		"category": "27966",
		"vip": false,
		"slider": "",
		"defaultValue": 0,
		"fragment": {
			"file":
				"gaussBlur/Library/ShaderData/ff1cc0380832a3f850dc2d2ff5bcd049/shaderGLES/77af2c8376d77a74338b45ba81d7cd4d.frag",
			"size": 2329,
			"sha256":
				"7740e6e38c233b8cda94fd1d37cdc7e80a1574899573064614e7f52020c5db57",
		},
		"textures": [
			{
				"file": "gaussBlur/image/mask.png",
				"size": 41552,
				"sha256":
					"d496c05dff3c0bb84d8b9fa247ec15704f6223303a996a75e33c94bad2c384ce",
				"name": "vertical",
				"width": 485,
				"height": 1024,
			},
			{
				"file": "gaussBlur/image/mask1.png",
				"size": 28436,
				"sha256":
					"9c0aca24acfe1773c1dad8d34a858bec3c016a10fa173d46604b1d984c2ec4c0",
				"name": "horizontal",
				"width": 1024,
				"height": 485,
			},
		],
	},
	{
		"family": "seek",
		"kind": "flash",
		"effectId": "7399495600804203828",
		"name": "闪屏",
		"resourceId": "6758298031608566280",
		"packageHash": "fd7fe6edeed9fa1c1c98c7998fd51575",
		"category": "7730",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 1,
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/24906f3bf4aefcce14292173ece77756/shaderGLES/799ce9febc01c7fab26bade4d2b6da62.frag",
			"size": 1376,
			"sha256":
				"db2b041ca409807aa2ad785c131f056479c9749067dc505780ef8b2ee7a3ebf6",
		},
		"textures": [
			{
				"file": "amazingfeature/image/a_0.png",
				"size": 183161,
				"sha256":
					"95400b99aa2c5102a5660264624847c3dd0f5e9ad9118cf28928a671951db4fa",
				"name": "lut0",
				"width": 512,
				"height": 512,
			},
			{
				"file": "amazingfeature/image/a_1.png",
				"size": 135734,
				"sha256":
					"0d048104a0352a9a03ff289ddfb9d27ae637ff376a5aad32a219270228f673db",
				"name": "lut1",
				"width": 512,
				"height": 512,
			},
			{
				"file": "amazingfeature/image/a_2.png",
				"size": 178141,
				"sha256":
					"e3034a64cf9b5609115ba18b4d18e627932b5743bf33ad53e8c428e75e9e50af",
				"name": "lut2",
				"width": 512,
				"height": 512,
			},
			{
				"file": "amazingfeature/image/a_3.png",
				"size": 158201,
				"sha256":
					"14893730e27038c082bf1449116d8b5360b5caa7cafa2b680dd145006923eda2",
				"name": "lut3",
				"width": 512,
				"height": 512,
			},
		],
	},
	{
		"family": "seek",
		"kind": "flare",
		"effectId": "7399493907010145536",
		"name": "泛光闪动",
		"resourceId": "7236298986993226301",
		"packageHash": "7c45d5ae6852c81c161dfdf77ada95ab",
		"category": "7730",
		"vip": true,
		"slider": "effects_adjust_blur",
		"defaultValue": 0.7,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.7,
		"extraControls": [
			{ "key": "effects_adjust_luminance", "defaultValue": 0.35 },
			{ "key": "effects_adjust_speed", "defaultValue": 0.33 },
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/5c066eedf9563a9cc41db2cd126c4176/shaderGLES/2c1a3f16223e730afdad78a95aae095e.frag",
			"size": 2202,
			"sha256":
				"a0284645538d10ac87eecfa0ae4a4cefea31d5a6b7196bb49bf3c6fb7441d3e3",
		},
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 71709,
			"sha256":
				"defe3f317faa2ea27b35481b67502399085c8cb98329063a6fed1b63c33796ca",
		},
		"textures": [],
	},
	{
		"family": "seek",
		"kind": "strobe",
		"effectId": "7399491429359308084",
		"name": "闪白 II",
		"resourceId": "7281219213828559397",
		"packageHash": "60d6cd5551c2e1845b09060a90eefed0",
		"category": "7730",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 1,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/d656f7403c797a1871d5ccda4a71bf98/shaderGLES/7fcaa8c6967f258eea0946c79f18c700.frag",
			"size": 2574,
			"sha256":
				"a58ab5af6dbf2b0b16497c626ef01a464664e333c225371b97caacf8167dbece",
		},
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 15687,
			"sha256":
				"909c77ef489df2567555c0876d5717b5fd19563b4e1d52eba4cd075946f17bed",
		},
		"textures": [],
	},
];
