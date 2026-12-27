# Independent body photo sources

Curated from `donghaozhang/qcut-beauty-standalone` commit
`0c790e219f857baaa19ea77e8cc6be4a8db6ab97` (PRs 17–21). This directory contains
owned photo algorithms, HTTP UI, tests, source and model identity manifests, and
the PP-HumanSeg license. It contains no model weights, fixture photographs,
native Jianying libraries, installers, or portable ZIP payloads.

`stageBodyPhotoSources` checks all 107 engine files against the original upstream
manifest. It reuses matching QCut sources and reads the pinned versions listed
in [the source manifest](source-manifest.json) from `engine-overrides`. This
keeps photo rendering independent of changes to video frame sampling, detector
resizing, face detection, landmark alignment, session caching, face fitting and
skeleton tracking.

QCut hosts the full upstream web UI in its own window. The service uses the
portable CPU path on macOS, Windows and Linux. This photo route does not claim
native geometry equivalence or video temporal validation.

Set `QCUT_BODY_PHOTO_RUNTIME_ROOT` to an external private runtime directory
containing `body/research` and `body-portable`. The latter contains the 26 ONNX
skeleton networks and `models/human_segmentation_pphumanseg_2023mar.onnx`.
The former contains the three face networks and alignment constants. All 31
model/constant files are hash-verified; none are copied by source staging.

In the desktop app, a managed body-photo pack supplies only the 26 skeleton
files. Select the local V3 bundle as usual for Python, the face data and
PP-HumanSeg. The host passes the pack as `QCUT_BODY_PHOTO_SKELETON_ROOT` to
both verification and rendering. If no pack is installed, the app uses the
bundle's skeleton files. A damaged pack fails verification. Setting
`QCUT_BODY_PHOTO_RUNTIME` explicitly selects the complete legacy bundle.

Use a Python environment with the exact pins in `body/requirements.txt`:

```sh
python -B /absolute/staged/body/qcut_host.py --verify
python -B /absolute/staged/body/qcut_host.py --state /absolute/owned/state --instance 0123456789abcdef0123456789abcdef --parent-pid 12345
```

The host prints one JSON readiness record with an ephemeral loopback port and
instance identifier. SIGTERM closes active renderer process trees; a parent
watch also stops the host when Electron exits. Each isolated render watches its
host so abrupt host termination does not leave render groups behind. Windows
additionally retains the upstream kill-on-close job ownership.

The source manifest records every imported file's original hash and all plumbing
adaptations. Geometry, pose, masks, skin, crop safety, control ranges and web UI
retain upstream bytes. Adaptations resolve an external runtime root, select CPU
for this managed photo route, attach process ownership, and restrict image
decoders to the documented PNG/JPEG/WebP import contract. The source stager
pins the manifest hash and rejects tampering, extra files, models and symlinks.
