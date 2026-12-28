import { bodyTitleGraph } from "./body-title.js";
import { bodyAnchorGraph } from "./body-anchor.js";
import { bodyBeamGraph } from "./body-beam.js";
import { bodyCloneGraph } from "./body-clone.js";
import { bodyElectricGraph } from "./body-electric.js";
import { bodyEmitterGraph } from "./body-emitter.js";
import { bodyGeometryGraph } from "./body-geometry.js";
import { bodyMountGraph } from "./body-mount.js";
import { bodyPathGraph } from "./body-path.js";
import { bodyPairGraph } from "./body-pair.js";
import { bodySceneGraph } from "./body-scene.js";
import { bodyShoulderGraph } from "./body-shoulder.js";
import { bodyTechGraph } from "./body-tech.js";
import { bodyTriggerGraph } from "./body-trigger.js";
import { bodyWaveGraph } from "./body-wave.js";
import { faceCardGraph } from "./face-card.js";
import { faceLensGraph } from "./face-lens.js";
import { portraitAngelGraph } from "./portrait-angel.js";
import { portraitArcGraph } from "./portrait-arc.js";
import { portraitHairGraph } from "./portrait-hair.js";
import { portraitNeonGraph } from "./portrait-neon.js";
import { portraitScanGraph } from "./portrait-scan.js";
import { portraitZoomGraph } from "./portrait-zoom.js";
import { portraitShakeGraph } from "./portrait-shake.js";
import { portraitSweepGraph } from "./portrait-sweep.js";
import { projectionGraph } from "./face-projection.js";
import type { FacePropSample } from "./face-prop-transform.js";
import type { FollowFace } from "./follow-crop.js";
import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import type { BodyPose } from "./effect-pose.js";
import type { faceWarpLayer } from "./face-warp.js";
import type { Portrait, portraitMaterial } from "./portrait-assets.js";
type Assets = NonNullable<Awaited<ReturnType<typeof portraitMaterial>>>;
export function trackedPortraitGraph({
	profile,
	options,
	readMask,
	readPose,
	readFace,
	readFocus,
	assets,
	deformation,
	frameRate,
}: {
	profile: Portrait;
	frameRate: number;
	options: Pick<Assets, "script" | "shaders"> & {
		width: number;
		height: number;
		maskWidth: number;
		maskHeight: number;
		values: readonly (number | undefined)[];
	};
	readMask: () => SkinMaskFrame;
	readPose?: () => BodyPose | null;
	readFace?: () => FacePropSample | null;
	readFocus?: () => FollowFace | undefined;
	assets: Pick<Assets, "mesh" | "controller">;
	deformation?: ReturnType<typeof faceWarpLayer>;
}) {
	switch (profile.kind) {
		case "face-projection":
			return projectionGraph({
				deformation,
				...options,
				profile,
				readFace,
				frameRate,
				readMask,
			});
		case "portrait-hair":
			return portraitHairGraph({ ...options, readFace, profile });
		case "face-card":
			return faceCardGraph({ ...options, profile, readFace });
		case "face-lens":
			return faceLensGraph({
				...options,
				controller: assets.controller,
				profile,
				frameRate,
				readFace,
				readFocus,
			});
		case "portrait-zoom":
			return portraitZoomGraph({ ...options, readFace, readPose });
		case "portrait-shake":
			return portraitShakeGraph({ ...options, readFace, readPose });
		case "portrait-sweep":
			return portraitSweepGraph({ ...options, profile, frameRate });
		case "body-electric":
			return bodyElectricGraph({ ...options, profile, readPose });
		case "portrait-neon":
			return portraitNeonGraph({ ...options, profile, frameRate });
		case "body-geometry":
			return bodyGeometryGraph({
				...options,
				profile,
				frameRate,
				readPose,
				readFace,
			});
		case "portrait-arc":
			return portraitArcGraph({ ...options, profile, frameRate });
		case "portrait-scan":
			return portraitScanGraph({ ...options, profile, frameRate, readPose });
		case "portrait-angel":
			return portraitAngelGraph({
				...options,
				profile,
				frameRate,
				readFace,
				mesh: assets.mesh,
			});
		case "body-wave":
			return bodyWaveGraph({
				...options,
				profile,
				frameRate,
				readFace,
				readPose,
			});
		case "body-mount":
			return bodyMountGraph({
				...options,
				profile,
				readPose,
				readFace,
				frameRate,
			});
		case "body-shoulder":
			return bodyShoulderGraph({ ...options, profile, readPose });
		case "body-clone":
			return bodyCloneGraph({ ...options, readPose });
		case "body-beam":
			return bodyBeamGraph({ ...options, profile, readFace, readPose });
		case "body-path":
			return bodyPathGraph({ ...options, readPose, profile });
		case "body-pair":
			return bodyPairGraph({ ...options, profile, readPose });
		case "body-emitter":
			return bodyEmitterGraph({ ...options, profile, readPose, frameRate });
		case "body-scene":
			return bodySceneGraph({ ...options, profile, readPose, frameRate });
		case "body-title":
			return bodyTitleGraph({ ...options, profile, readPose });
		case "body-tech":
			return bodyTechGraph({ ...options, profile, readPose });
		case "body-trigger":
			return bodyTriggerGraph({ ...options, profile, readPose });
		case "body-anchor":
			return bodyAnchorGraph({
				...options,
				profile,
				readFace,
				readPose,
				frameRate,
			});
		default:
			return;
	}
}
