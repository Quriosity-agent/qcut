# Changelog

All notable changes to QCut will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2027.01.01.2] - 2027-01-01

### Improved

- QCut for macOS, Windows and Linux now ships with FFmpeg and FFprobe 9.1 for media inspection and export. (#589)

### Fixed

- Keep the full video and audio duration when exporting timelines with images or stickers. (#589)
- Keep animated clips and stickers visible while scaling or rotating them, and support longer filter graphs in complex exports. (#589)

## [2027.01.01.1] - 2027-01-01

### Improved

- Keep a recorded camera layout and its timing when you move a transition between the timeline, preview and export. The CLI can replay the same camera moves. (#587)
- Check that a recorded flash effect fits the chosen duration and frame rate before applying or exporting it. If the recording does not fit, the editor keeps the original cut and undo history. (#587)

### Fixed

- Reduced bright edge artifacts on rotating panels, particle dissolves and animated masks. Corrected the timing of several camera moves and refreshed cached previews when their source files change. (#587)
- Included the leg adjustment data required by the CLI container build. (#586)

## [2026.12.31.5] - 2026-12-31

### Added

- Adjust leg slimming and length directly on a video clip in the independent portrait editor. Mark both hips, knees and ankles on the first visible frame, or import a reviewed track. Change either slider without rendering a replacement clip.
- Save left and right leg motion with the project. Tracking follows the source time through trims and seeks, and stops applying the adjustment when a leg is lost.

### Improved

- Keep leg adjustments aligned with stabilized footage and preserve transparent edges. For clips using only tracked legs and stabilization, paused previews use the export renderer once motion analysis is ready.
- Keep the clip’s leg track when applying a face preset.

## [2026.12.31.4] - 2026-12-31

### Fixed

- Multi-screen spins, rising tiles and space collages keep the same layout when you revisit a cut or export the timeline. Each cut retains its own arrangement. (#582)
- Reduced stray pixels along overlapping panels, rotating cards and animated masks. Lightning flashes and particle dissolves now follow the source footage more closely. (#582)

### Improved

- Reproduce a camera layout with a seed or recorded random values in `qcut transition render --engine independent`. Supported presets can also replay animation start times. (#582)
- Reduced CPU rendering time for several projection, lighting and mask effects. (#582)

## [2026.12.31.3] - 2026-12-31

### Fixed

- Keep the selected export size and frame rate across mixed camera clips. Apply each clip’s orientation, keep rotated portrait shots filled and avoid mixing the original sound twice.
- Match paused previews to the exported frame at title boundaries. Show the selected export engine and the saved project’s actual location.

### Improved

- Check an exported video from the CLI with `editor:export:check`. Inspect the file’s dimensions, timing, picture and audio. Optionally compare it with paused preview frames or a reference mix.
- Review short ranges and export a WAV master. Reuse unchanged picture and audio on compatible repeat exports with `--reuse-render`.
- Distinguish library items from timeline clips and the edit range from the finished cut. Preview batch edits before applying them and reject changes against an outdated timeline.

## [2026.12.31.2] - 2026-12-31

### Added

- Browse sticker thumbnails in Sticker Lab with authorized access. Select a sticker to download its files, verify them and reuse the cached copy on later visits.

### Improved

- The editor and CLI can reuse a portrait worker between compatible effects after resetting its tracking state. Face tracking now reports startup and frame processing separately.
- Sticker Lab discards pending imports when access is lost and announces download progress to screen readers.

## [2026.12.31.1] - 2026-12-30

### Fixed

- On Mac, 16 standard transitions now use the matching Transition Lab renderer at their default settings. Preview and export keep custom settings when you edit a preset. Three presets need Metal support and three need locally installed media. (#577)
- Page turns, dissolves and animated masks now follow the reference timing more closely. Improved antialiasing reduces bright edges on translucent cards. QCut refreshes affected cached previews automatically. (#577)

## [2026.12.29.3] - 2026-12-29

### Added

- Install and verify 147 private font files from Font Lab or with `qcut text-lab install-fonts`. The first download requires access to the private font repository. The editor and CLI share the same local cache, so you can use installed fonts offline. Search them with `qcut text-lab fonts --query "黑体"`. (#575)

### Fixed

- Automatic exports now load private fonts used by visible text before rendering. When the preview canvas can render the whole edit, exported titles keep the same glyphs as the preview. Missing fonts are reported before encoding. (#575)
- Font Lab distinguishes a permissions error from a missing offline font pack. Reopening the panel after a failed check refreshes the list of readable fonts. (#575)

## [2026.12.29.2] - 2026-12-29

### Added

- Choose **21:9** in the preview ratio menu or use `qcut editor project update-settings --ratio 21:9` (also accepts `7:3`). The new 2520 x 1080 preset keeps ultrawide footage such as 1470 x 630 at its exact ratio. The 2.35:1 preset remains available separately. (#573)

### Fixed

- Timeline batches that identify clips by media ID now use the file name from the media library instead of labeling each clip "Media". Explicit clip names and source names still take precedence. (#573)

## [2026.12.29.1] - 2026-12-28

### Added

- After a sync, the cloud dialog in **Media** lists AI Studio results by canvas node, with every synced version of each one. Choose the version you prefer for each node. Your choice is kept after another sync or a restart. (#570)
- Source and translated subtitles appear with the video they belong to. Subtitles that could match several videos, or none, are listed separately. (#570)
- Use `qcut studio assets list` and `qcut studio assets select` to inspect and choose versions while the local project is open. Both work offline from the last sync, and the open dialog shows choices made from the command line. (#570)
- A choice is saved only in QCut on this computer, not in the project folder. It does not change the timeline, apply subtitles or update the cloud canvas. (#570)
- If a chosen file is removed or its content changes, QCut marks it unavailable instead of switching to another version. (#570)

## [2026.12.28.4] - 2026-12-28

### Added

- The macOS editor and `qcut effect-lab` now support 1,010 effects through the independent renderer, including 花瓣消散, 卡通脸 and 轮廓扫描. Install the matching effect materials and any required model packs before working offline. The 16 AI portrait effects that require a server remain unavailable offline. (#568)
- Authorized users can install additional packs from **Local Models** for facial expressions, head segmentation, scene depth, tracked makeup and age effects. (#568)

### Improved

- In 日系大头贴 and 氛围大头贴, decorations follow each face separately when multiple people enter the frame. 花瓣消散 now renders with more accurate petal motion and softer translucent edges. (#568)

## [2026.12.28.3] - 2026-12-28

### Added

- In the Media panel, choose **Sync from AI Studio** to link a cloud canvas to the open local project. Sign in with a separate `wzrd` CLI that supports `wzrd project sync`. QCut checks for changes when you link or reopen the project and once a minute while it stays open. (#566)
- Images, video and audio appear in the media library without adding clips to the timeline. Open the download folder to find original uploads, generated files, subtitles, documents and an offline canvas index. Sync is one-way and skips duplicate media. (#566)
- Use **Sync now** to verify downloaded files and recover missing or damaged copies. Pausing sync or unlinking a canvas keeps the local files. (#566)
- Control the same workflow from `qcut studio sync` with `bind`, `status`, `now`, `pause`, `resume` and `unbind`. Use `--wait-ready` with `bind`, `status`, `now` or `resume` to wait for imports and detect incomplete results. (#566)

## [2026.12.28.2] - 2026-12-27

### Added

- The macOS editor and `qcut effect-lab` now support 85 more effects through the independent renderer, bringing the catalog to 944. New choices include 粒子消散, 循环开门, 对焦DV and VHS. Each effect requires matching local resources. (#562)
- Authorized users can install Video Portrait Masks for Effects and 3D Face Fitting for Effects through Local Models. Once installed, these models work offline for effects such as 高光时刻 and 鼻血. (#562)

### Improved

- 空间扰动 now keeps the previous subject mask through brief gaps in detection, reducing flicker during movement. (#562)

## [2026.12.28.1] - 2026-12-27

### Added

- Open AI Studio from Home or Projects to work on a QCut Web canvas inside the desktop editor. Return to your local projects and reopen Studio to resume where you left off. (#563)
- Use `qcut studio open` and `qcut studio current` to open and identify the visible canvas. With the separate `wzrd` CLI installed and signed in, use `qcut studio node` to list, inspect, create, edit and connect nodes without starting generation. (#563)
- Preview the cost of a node with `qcut studio run --node <id>`. Submitting a run requires explicit confirmation, the matching cloud project ID and a request ID. (#563)
- Bring an existing result into a local project's media library with `qcut studio import --node <id> --project-id <local-id>`. This does not add a clip to the timeline. (#563)

## [2026.12.27.1] - 2026-12-26

### Added

- The independent renderer on macOS now lists 859 effects, up from 691. The 168 additions include face reactions, animated accessories, body trails and portrait overlays. Rendering requires matching effect resources. Tracking and segmentation also need local models, available to authorized users through Model Manager. (#560)
- Use `qcut effect-lab list-independent --catalog-only --json` to browse effects before installing resources. Omit `--catalog-only` to check which ones are ready on this computer. (#560)
- Use `--effect-input` to supply additional images or clips to a multi-input effect. Choose an `.mkv` output for lossless FFV1 video with transparency and the original audio streams. (#560)

### Fixed

- Improved face tracking during quick turns and corrected animation timing when a tracked subject leaves the frame and returns. (#560)
- Preserved the original still-photo body renderer when updating face tracking for video effects. (#560)

## [2026.12.26.1] - 2026-12-25

### Added

- QCut’s independent renderer on macOS now recognizes 132 more effects, including audio-reactive overlays, animated layouts and face accessories. Matching effect packages are required. Portrait and face effects also require the appropriate local models. (#559)
- Angel halo and devil horns can follow two faces in the same shot. (#559)

### Fixed

- Reduced startup time for tracked effects and corrected the animation frame used when a face reappears. (#559)
- Improved audio-reactive effects during long seeks. Cancelling a preview no longer makes it wait for a shared audio mix to finish. (#559)
- Restored the shutter fade when a clip has no frame rate. (#559)

## [2026.12.25.1] - 2026-12-24

### Added

- Use more installed Lumi and Seek effects in QCut’s independent renderer on macOS, including animated photo layouts, camera moves, light trails, and glitch effects. The matching effect packages are still required. (#558)

### Fixed

- Improved frame selection when seeking or changing speed in effects that use image sequences or video textures. (#558)
- Reduced visible seams around moving panels and improved the timing of glow, blur, and camera motion during preview and export. (#558)
- Reused static layers across frames to speed up multi-layer photo effects. (#558)

## [2026.12.24.1] - 2026-12-24

### Added

- Choose QCut independent rendering in Effect Lab or the CLI. The editor saves the renderer and slider settings with each effect. Available effects depend on the platform and installed resources. (#557)
- Apply an effect to a single clip before compositing other tracks, or apply it to the whole frame. Effects that use earlier frames can now rebuild their history after a seek or a settings change. (#557)

### Fixed

- Foreground overlays stay clear of effects applied to a background clip. Switching preview segments no longer forces a full replay of continuous footage. (#557)
- On Macs without accelerated OpenGL, the effects renderer can use software rendering. Five noise effects use the CPU to keep repeated frames consistent. (#557)
- Text rendering on Windows now retries brief file access conflicts when another process releases the cache lock. (#557)

## [2026.12.23.2] - 2026-12-23

### Added

- On compatible Macs, use Local Models to install the v5.1 Core ML skin masks and the portrait and sky models. Downloads require access to the private model repository. Verified packs work offline. (#556)
- Apply more filters locally, including portrait looks, vinyl grain, polarizer and atmospheric blur. Export a portrait or sky mask as a PNG or a lossless FFV1 video from the CLI. (#556)

### Fixed

- Preview discards queued frames when you seek and resets the portrait mask on the first decoded frame, including on stabilized clips. (#556)
- Automatic Core ML selection now checks the full set of landscape and portrait shapes. Cancelling the last active download leaves the previous installation available. (#556)
- Corrected saturated green pixels in the Old Paradise filter. (#556)

## [2026.12.23.1] - 2026-12-23

### Added

- Install and check local model packs for shot detection, photo and video body shaping, and v5.0 filter masks from the desktop menu or CLI. Downloads require access to the private model repository. Installed packs work offline. (#555)
- On compatible Macs, install the independent beauty runtime and video tracking policy together. Open editors pick up the new runtime without a restart. (#555)

### Fixed

- The preview keeps the source video visible and explains how to recover when a face effect cannot identify a single subject. Export still stops if the subject is ambiguous. (#555)
- v5.0 filters keep their existing mask provider during installation and only switch automatically when both models and an executable Python are available. (#555)

## [2026.12.22.2] - 2026-12-22

### Added

- On macOS, the independent filter renderer now supports film and edge soft light, paper textures, and an animated steam overlay that follows the playhead. (#554)
- The filter library identifies which skin mask provider a dual-LUT filter uses. Experimental ONNX and Core ML options require local models. Model weights are not bundled with QCut. (#554)

### Fixed

- Preview and export now keep the selected skin mask provider. Draft export checks that the provider matches the saved filter. (#554)
- The experimental v5.0 worker reports unsupported frame proportions and keeps running for the next supported frame. Use 16:9 or 9:16 footage with the current models. (#554)

## [2026.12.22.1] - 2026-12-22

### Added

- QCut now has independent CLI renderers for 520 transition presets on macOS, including 38 additions in this release. 519 can route automatically when the host and matching assets are available. Convergence is experimental in the CLI and keeps the native renderer on the timeline. (#553)
- Batch up to 32 background clicks and field edits in one pointer sequence. Named cursors share a single input session per window. Use the new keyboard hold option for immediate key release in automation. (#553)

### Improved

- Accelerated Arc Flash and several blur effects. Refined highlights, palette sampling and frame timing in Gold Spots, Box Zoom and Spring Flare. Reimport the local palette assets for the updated Box Zoom and Spring Flare effects. (#553)
- Reduced repeated preview work during audio edits. Batch operations check focus and accepted text, report partial completion and stop on an invalid edit. Recordings and failure screenshots follow the selected window. (#553)

## [2026.12.21.2] - 2026-12-21

### Added

- Automate repeated editor clicks with `--hold-ms`. Set both `--duration-ms 0` and `--hold-ms 0` for immediate clicks, or batch several named cursors in one `editor:pointer:sequence` command. (#551)
- Record timestamped Electron test videos and compare multi-track audio, color grading and subtitle workflows with the new desktop tests. (#551)

### Fixed

- Apply a basic color grade to all eligible clips even when color wheels are disabled. Each destination keeps its masks and keyframes. Locked tracks and audio are skipped. (#551)
- Match static ellipse and rectangle mask feathering more closely between preview and export, including near frame edges. (#551)
- Accept the `2k` and `4k` recording presets. On supported systems, UHD screen recording uses H.264 to keep the final actions in the video. (#551)
- Handle repeated stop requests and stalled writes without finalizing a recording twice. If MP4 conversion fails, the pointer CLI reports the failure and preserves the original capture. (#551)

## [2026.12.21.1] - 2026-12-21

### Added

- On supported Macs, QCut can render transitions locally in the timeline preview and during export. Choose adjacent clips on the same track to apply a transition. (#552)
- Use `qcut transition doctor --engine independent` to check which transitions are available. To render two clips from the command line, use `qcut transition render --engine independent` with a preset and input paths. (#552)

### Changed

- The independent renderer streams frames through one process across multiple cuts. It checks the preset ID and resource version so a different local asset cannot silently replace a selected effect. (#552)
- With Metal available, the macOS build includes 248 effects. Compiling the repository recipes adds 14 more. Another 220 require media prepared locally from matching assets. Those assets are not included in the release. (#552)

## [2026.12.20.1] - 2026-12-20

### Added

- Up to 12 named virtual cursors can appear in each editor window. Each cursor has its own color, label, position and drag trail. Use `editor:pointer:swarm` to move several cursors together to coordinates or snapshot references. (#550)
- Use `--pointer-id` to move a cursor, click, drag a clip, scroll, inspect its state or hide it. A sequence can assign different steps to different cursors. Omitting the name on `editor:pointer:hide` clears all cursors in the selected window. (#550)

### Changed

- QCut sends clicks, drags and keystrokes in order within each window. The recorder follows the last cursor that sent input. Moving a group of cursors together sends no clicks or keystrokes. (#550)
- The CLI checks that the editor supports named cursors before sending a command. Expired input requests leave the queue without sending late clicks or keystrokes. (#550)

## [2026.12.14.1] - 2026-12-13

### Changed

- A filter effect's 3D LUT is kept once per project instead of once in every clip. In `timeline export` a clip's `filterStack` holds `{"sharedCubeId": "cube64-…"}` where the cube was, and the cubes are in a new top-level `sharedCubes` table. `timeline apply`, `element patch` and a batch add or update take that shape and, as before, a cube written in place. A project saved with a copy of the cube in every clip opens and draws the same, and keeps each cube once from its next save. (#549)

### Fixed

- `editor:element:filter` on a whole track no longer takes the editor down. Every clip got its own copy of the filter's LUT (for 电影柔光 a 64³ cube, about 15 MB as JSON), one clip per request, and every request copied the whole timeline for undo: on a 47-clip track the editor's renderer process ran out of memory at about the 20th clip, 50 seconds in. The command now sends the cube once and the whole track in one request, which takes about 3 seconds, and the timeline of those 47 clips exports as 15 MB. (#549)
- QCut notices when the editor window's renderer process is lost. The main process logs it with the reason and the exit code, and `editor health` answers `status: degraded` with the loss under `window.renderer`; it used to keep answering `ok` with `hasWindow: true`. A command that is waiting on the editor fails at once with `The editor window crashed (reason: …, exit code …)` instead of a timeout, and commands sent while the window is down are refused with the same reason. The window is reloaded by itself, on the project that was open. If the renderer is lost again within ten minutes the start page is loaded instead, so a project that keeps exhausting the renderer is not opened again and again, and after three losses within a minute QCut stops reloading and says to restart it. A window that could not be loaded again is reported as that, and a reload from the View menu brings the editor back for commands in either case. A request that was failed by the loss can no longer add its clips to the reloaded window after its caller has retried. (#549)
- A project whose timeline cannot be read when it is opened is no longer saved over. The editor showed an empty timeline in its place, and the next save (an edit's autosave, hiding the window, switching scenes) wrote that empty timeline over the stored one. The editor now refuses to save a timeline it could not load and says so in the auto-save status; the stored timeline stays as it was, and reopening the project loads it again. The same held while a project was still being opened: hiding the window or pressing save before its timeline had been read wrote the empty timeline a load starts from over the project. A project's timeline is now saved only once the project has finished opening. (#549)
- A filter's 3D LUT that cannot be read from the project no longer fails the whole timeline's load: the timeline opens and only that filter is not drawn. The preview says so, `timeline export` lists the ids under `missingSharedCubes`, and a video export stops with the id instead of writing a file without the filter. A LUT sent with an `id` of its own is stored under the project's key for it and is found again after a restart. (#549)
- A result too large to write as JSON is reported as that, with where its bulk is, for example `tracks[].elements[].color.lut.cube.values: 47 of them`. `editor:timeline:export` printed a bare `Invalid string length` once the indented text of a timeline passed 512 MB: the CLI now prints such a result on one line when that fits. When it does not fit either, the editor API answers with the error; it used to send the headers and no body, so the caller waited for its own timeout. (#549)
- A batch update the editor does not answer in time says how long it waited, for how many updates, and that they may still be applied. `editor:element:filter` and `editor:element:color` add how many clips had been updated before the request that failed. (#549)

## [2026.12.13.1] - 2026-12-13

### Added

- A clip's `crop` and its `flipHorizontal` and `flipVertical` are in the timeline: `timeline export` shows them, and `element patch`, `timeline apply` and a batch add set them. `crop` is `{top, right, bottom, left}`, the fraction of the canvas cut from each side (0 to 0.95, two facing sides under 0.99 together; a side left out is not cut). They could be set in the editor's panels only, and a timeline written out and applied again lost them. (#548)

### Fixed

- The native export draws a clip's crop and its flips, on the main track and on an overlay, in the order the preview does: cut in the clip's own frame, then mirrored, then scaled, rotated and moved. It used to write the whole picture, unflipped, with no warning. (#548)
- The native export fades a main-track clip that has opacity keyframes. A fade to black made with two linear keyframes exported at full brightness, with no warning, while the preview and the renderer engine faded. Every output frame now has the level the preview shows on it, a still, a held frame of a screen recording, the last frame of a source that ends early and the frames of a clip whose rate is not the timeline's included. (#548)
- An export no longer leaves out, without a word, what the native engine cannot draw. A timeline with a masked, keyed or perspective-warped clip, a clip's in, out or combo animation, a reversed clip, a freeze frame, a speed curve, a main-track clip with keyframes other than straight-line position and opacity ones, or an effect layer is now exported by the editor window, with the engine its own export dialog would use. The native engine wrote the file as if none of it were there: the timeline snapshot it draws from has no field for most of these, and the rest it never read for the picture. `timeline export` lists the first group per clip in `rendererOnlyVisuals`. The editor's engines take no range, bitrate or `--keep-temp`, so an export that passes one of them on such a timeline is refused, naming the setting, where it used to finish with the wrong picture. (#548)

## [2026.12.01.1] - 2026-11-30

### Fixed

- Linux x64 desktop packages now rebuild and check the native terminal addon used by the Agent panel. A package missing the addon previously left **Start Agent** at **No agent running**. (#544, #546)
- The Codex plugin updater can read available-plugin catalogs up to 32 MiB, including entries from custom marketplaces. Large catalogs previously stopped the update check with `stdout maxBuffer length exceeded`. (#545, #547)

## [2026.11.17.1] - 2026-11-17

### Fixed

- The editor notices a media file that was written over in the project folder. It keeps a copy of its own of every file it imports, and the preview and the in-editor export play that copy; the native export reads the file in the folder. A file rendered again under the same name left the two apart, so the preview went on showing the old shot while the exported file held the new one, and nothing said so. The editor now compares each file's size and modification time with what it copied and reads the ones that changed: when its window is looked at again, once a project's media has loaded, before `editor:timeline:apply` and a batch add, and before every export. A file from before this was recorded is compared by size. `editor:media:refresh` asks for the check outright and lists what was read again; `POST /api/claude/media/:projectId/refresh` does the same. An export through the renderer engine is refused while a changed file that the timeline plays could not be read, or while the check has not answered, since it would draw the old copy; a native export does not wait for the check. A file is the item's when its path is spelled as the item's is; another spelling (`Logo.png` for `logo.png`) counts only where the folder's file system takes the two for one file. A check goes on past an item that is removed while its file is read (it stopped there and answered as if every file had been looked at), lists that item with the failures, and fails outright when the project is closed or another one opened before it is through, also while its folder is still being scanned. A thumbnail, a size or a length still being measured from the old file when the new one is read no longer lands on the item, and a look at the window that comes within three seconds of the last check is made up for once the three seconds are over. Whoever asks for a check while one is under way gets the run that follows it, not the answer of the one that had listed the folder before.
- `editor:media:rename` takes the clips along. A media id is made from the file's name, so a renamed file had a new id while its clips kept the old one: the preview still played them, and the native export left them out and reported success. The editor's item now gets the new id, name and path, every clip that played the old id plays the new one (in every scene, on locked tracks too), and so do the stickers. The undo and redo steps are pointed at the new id too, so undoing an earlier edit does not bring the old id back. The rename is all or nothing: if the editor cannot follow (a scene that cannot be saved, a copy that outlasts the wait, the project closed or another project or scene opened meanwhile), it takes back what it had changed and the file is put back under its old name; another project that is open by then is left alone, though its media can bear the same ids. A file is never moved onto one that appeared under the new name meanwhile: it takes the next free name, or is refused when that very name was asked for (on a volume without hard links the file is copied to the new name, which takes as long as the file is large, and a symbolic link is made again under it; a copy that breaks off is taken away again, and where it cannot be, the part that is left keeps the file's restricted metadata and the command says that the file is under both names). When the editor's answer does not come in time, or says that not everything could be taken back, the editor is asked to end on the old id before the file goes back. When the file cannot be put back (its old name was taken meanwhile), the editor is asked to follow it under the new name instead, and the rename then stands: the command succeeds with a `warning`. The desktop app notes every rename before it moves the file, does not make a rename it cannot note, and keeps the note until the editor is known to be where the file is, so a request that never reaches the editor (it was reloaded, its window is gone) or an app closed in the middle of a rename leaves nothing apart for good: what is not settled then is settled from the name the file has when the project is next opened, and the renamed file is told from another file that has taken its old name by its size and the time it was changed. While the app is at work on a rename the editor leaves it alone, however long that takes (a large file copied on a volume without hard links): the app says which renames it is at work on, and nothing is read off the age of a note. A second request does not begin a rename between two names while another is making one. An item is brought over to the renamed file only when the editor held it before the rename began and it was copied from a file of that size and time, and it is taken for another file's only when the editor came to hold it after the rename began, from a file of another size or time. So another file that has taken the old name and become a media item of its own keeps its item and its clips, also when it is as long and as old as the renamed file (the same clip brought in twice); and an older copy of the renamed file itself (the file was written over shortly before it was renamed) is not given up to the other file. Where nothing tells the two files, or whose an item is, nothing is changed and the note is kept. Until a rename is settled, the check of changed files leaves its items as they are and lists them as not read; when the notes of renames cannot be read at all, the check changes nothing and fails saying so. The rename saves the open scene with the tracks it holds, under its own project and scene, so a project opened in that moment is not written to. A restricted file's metadata goes with it without touching another file's: metadata that a file of the new name already has is neither written over nor removed when the rename gives up, also when the two are changed from different processes of the app at once (the HTTP API and the app's own media handlers). A change the HTTP API has stopped waiting for leaves nothing behind: one whose turn comes too late is not made, and metadata that is written too late (the disk held it up while an import gave up and took its file away again) is removed again. Renames of one project are done one after the other, and the answer goes out the moment the rename stands, before the tidying up, so that a slow removal of the old entry cannot make the answer late and have the file put back under a rename that was kept. The answer gives the new and the old id and name; renaming a file to its own name changes nothing (it used to come back as `name_1`).
- A native export stops when a clip's media is not in the project, instead of leaving the clip out. The error names every such clip, picture and sound, with its track and time, and nothing is exported (HTTP 409). A hidden clip, a hidden track and a muted sound track do not stop it.
- `editor:media:info` and `editor:media:rename` answer `Media not found` (404) for an id the project does not have. `media info` used to answer success with no data, and `media rename` success with `false`.
- `editor:media:replace` leaves a file with the old item's name under that name. It was imported beside the old item as `name_1.ext` and stayed there after the old one was removed, so a script that finds media by file name lost it. It is now given the name back once the old item is gone, which also gives it the id the old item had. When that request fails, the command asks which name the file has before it reports one: the rename can have landed while its answer was lost.
- An adjustment layer under a media overlay exports natively. Such a timeline (a vignette track over a whole-film grade) was sent to the renderer engine, which takes no range, bitrate or `--keep-temp`. The layer is now graded inside the overlay pass, at its own track's place: it grades the tracks below it and leaves the overlays above it alone. A layer that is under an overlay and over text or a sticker (above every text and sticker track, or with one of them under it at the same time) still goes to the renderer: those are drawn after the overlays.
- The refusal of an override the renderer engine does not take says what can be done. It always ended "Drop them, or pass --engine muxer", and muxer is that same engine, so a range was refused again in the same words. It now says to drop them, names the one case where `--engine` alone was the trouble, and no longer writes "a adjustment layer".
- A paused preview shows the frame of `editor:timeline:seek`. With the pointer resting on the timeline the preview shows the hovered frame, and a seek (from the command line, the keyboard or a click elsewhere) moved the time and left that frame on screen until playback. A seek now ends the hover preview until the pointer moves again, also when the timeline scrolls or its zoom changes under the resting pointer.
- `editor:windows:focus` reports the window as it is once the focus has landed. It read the state straight after asking, and on macOS answered `focused: false` for a window it had just brought to the front.

### Changed

- A range export (`--start-time` / `--end-time`) is faster. The clips outside the range, which are encoded as black frames with their sound for the mix, are encoded several at a time, and the overlays, grades and text are drawn on the clips around the range only, not on the whole film. A 2-second range of a 300-second timeline of 150 clips with an overlay track, 100 sounds and the limiter on took 33 s and takes 17 s; the full export of it takes 98 s. The picture still matches the full export frame for frame (52 dB or better on every frame of four test timelines), and the sound is still the full mix cut to the range, which is most of what a short range now costs. With a transition, a drawn cursor or a keyframed grade in the timeline the whole picture is drawn as before.

### Added

- `editor:media:refresh` (see above).

## [2026.11.15.3] - 2026-11-15

### Added

- Added an opt-in macOS controller for mounting an APFS local-asset image at a checkout’s original `.local` path. It validates volume identity and permissions, guards the offline mountpoint, and refuses conflicting or busy attachments (#541).

### Fixed

- Native beauty audits now preserve bounded debugger failure details before host protocol validation and through process cleanup, making intermittent failures easier to diagnose (#542).

### Known limitation

- The intermittent native beauty debugger stop is still under investigation. This release improves diagnostics; it does not claim to resolve that stop. Local-asset mounting remains explicit and does not automatically move or delete user data.

## [2026.11.15.2] - 2026-11-15

### Fixed

- A long `editor:timeline:apply` no longer fails with `Track not found`. Every change to the timeline made the editor read every clip again, whole, to tell listeners what had changed; with a 3D LUT on sixty clips each added clip re-read tens of megabytes, so the apply ran past the 30 seconds its transaction lasts, QCut rolled the timeline back under it, and the next request found its track gone. A clip is now read once, when it changes. A 30-track, 213-clip manifest with an 18-point LUT on 60 clips held the transaction for 52–61 s before and takes 15–20 s now; a 22 MB manifest (216 clips, 63 LUTs of 25 points) that could not be applied at all takes 6 s. The apply also asks for a transaction that lasts as long as its manifest needs (it grows with the clips, the tracks and the size, up to QCut's 5 minutes), and `POST /api/claude/transaction/begin` takes `timeoutMs`.
- A failed `editor:timeline:apply --atomic` says what the timeline is now. `rolledBack` used to be `false` whenever the rollback request was refused, which is what happens when QCut has already ended the transaction and restored the timeline itself, so a script could not tell an intact timeline from a broken one. The apply now reads the timeline back and compares its whole contents with what it read before it started; `rolledBack` is the result, and `rollback` says how it is known (`by: "requested"`, `"timeout"` or `"none"`, with the transaction's state). When the transaction ran out, the error says so in front of the request that failed after it.
- `editor:timeline:apply` checks the whole manifest before it changes anything. A track colour the editor does not have (`"colorLabel": "cyan"`), an unknown track type, a clip with no length, a blend or fit mode that does not exist, and a 3D LUT of the wrong size were each found by the editor one request at a time, seconds into the write, and the timeline was then rolled back. A malformed entry in `updates` is found the same way, where it used to fail after a `--replace` had already cleared the timeline. They are now all listed at once, the error starts "The manifest has N problems; nothing was changed", and nothing is imported, opened or written.
- `editor:timeline:apply` imports a manifest's media 20 files at a time. A manifest that named more than 20 new files failed with `Batch size … exceeds maximum of 20`.
- A custom 3D LUT written without `domainMin` / `domainMax` no longer breaks the export. The write was accepted and `editor:export:start` then failed with `Cannot read properties of undefined (reading 'join')`. A cube without a domain is a 0..1 cube, as in a `.cube` file: it is stored with the default domain, and a cube already stored without one previews and exports as one. A cube whose `values` do not fill its `size` (`size³ × 3` numbers) is refused when it is written, by `element patch`, `element color`, a batch add and `timeline apply` alike, with the count it holds and the count it needs; an export that still meets one names the clip.
- A patch that names a LUT `cube` replaces the clip's cube. It used to be merged into the old one field by field, so new values could keep the old cube's domain.
- A project's "last modified" time follows its contents. Only a change to the project's own settings moved it, so a timeline edited all day, in the editor or with `editor:timeline:apply`, still showed the day before in the project list and in `editor:project:list`. It now moves when an edit to the timeline is saved and when a file is imported or removed. Opening a project does not move it.
- `editor:project:info` without `--project-id` describes the project the editor has open, as the timeline, track and element commands do; it answered `Missing --project-id`. Its result says whether the project is the open one (`isActive`).
- `editor:navigator:open --wait-ready` answers `readiness: { ready: true, opened: true }` with the time the navigation and the wait took together. It answered `opened: false` beside `navigated: true`, with the few milliseconds of the readiness check alone.
- `editor:element:patch` takes `blendMode` and `blendEnabled` on a clip; they were refused as "No supported field for a media element". The refusal of a patch the element cannot use lists the fields its type takes.

### Added

- `editor:element:color --lut-file <file>` puts a 3D LUT on one clip, several clips or every clip of a track: a `.cube` file, or a `.json` file holding the cube. `--lut-name` names it, `--lut-intensity` sets its strength, and `--lut-clear` removes the LUT and its data. Setting or removing a LUT this way takes a built-in preset off the clip, as the colour panel does: a preset is drawn in the LUT's place. A large cube is sent to fewer clips per request so the request stays inside the editor's limit. The fields `--set` takes, and the layout of a cube, are in the command's help.
- `editor:windows:focus` brings a QCut window in front of the other apps, restoring it when it is minimized or hidden (`--window-id` for a window other than the first). `POST /api/claude/windows/focus` does the same.

### Documentation

- The native-cli skill describes custom LUTs (the cube's layout, its default domain, what reads back), how a `timeline apply` fails and what `rolledBack` means, `project info` without an id, and `windows focus`.

## [2026.11.15.1] - 2026-11-15

### Fixed

- Packaged desktop builds can persist and reuse portrait beauty preview frames again. Cache identities now bind to the installed ASAR archive and its relevant entries, while rejecting replaced archives, changed runtime dependencies and unsafe paths. Development builds retain their existing file identity checks.

## [2026.11.11.1] - 2026-11-10

### Fixed

- In a native export the picture no longer runs later than the sound after clips that are not a whole number of frames long. Each main-track clip was rounded up to whole frames on its own and the clips were joined end to end, so the picture of every clip after it moved later by the remainder while the sound stayed put: eleven such cuts left the end of a trailer 5 frames late. Every clip and gap is now cut to the frames and samples of its span on the timeline, counted from the timeline's start by the preview's frame rule, and the picture and the sound are joined from two lists, each giving every file its own stream's length.
- A mono source exports at the level it plays at. The preview and the in-browser export put a one-channel file into both channels at full level; FFmpeg's own conversion to stereo keeps the power instead and writes each channel at 1/√2. So every FFmpeg export of a mono clip came out 3.01 dB quieter than the preview and than the in-browser export of the same timeline: the native export the CLI uses, the Export dialog's FFmpeg export, the MP3 export, clip audio processed locally, and `compose` renders. Its compressors, gates, ducking and limiter also worked 3 dB lower than in the preview, and a track panned hard to one side came out 3 dB under. Every source is now made stereo first, a mono one at full level, in all of them; measured on a −21.08 dB mono tone, both engines write −21.08 dB in both channels (the native one wrote −24.09). Mono material therefore enters the mix 3 dB higher than before, the level the editor always played it at: an export is 3 dB louder from it where nothing holds it back, and less under a compressor or the limiter. Stereo sources are not lifted, and a one-channel export keeps its sources as they were.
- A clip whose in-point lies between two frames of its file starts on the frame on screen at that point, on the main track and as an overlay. Cuts made by time leave such in-points (the right half of a split, a ripple delete on bar lines), so does `timeline snap --to frames` when a trim takes up the difference, and so does any 30 fps file on a 24 fps timeline. FFmpeg drops the frame on screen at a seek point, so the clip began on the next one: its first frame was held for two, or the whole clip ran a frame ahead of the preview. Every output frame now shows the source frame on screen at its time, by the preview's rule (a frame that starts within 1 ms counts as on time); a clip that starts between two output frames is read from where its first frame falls, and its sound still starts at the in-point, to the sample. A source frame held for more than a quarter of a second before the in-point (a still stretch of a variable-rate recording) is still missed.
- Media overlays, text rasters and stickers keep their first frames when the clips under them come from files with different colour tags (a clip tagged `tv, bt709` after an untagged one). FFmpeg rebuilt the pass's filter graph at the change, and every overlay that appeared after it started 2–5 frames into itself, with its last frame held to make up the length. The graph is now kept, and the picture is read with one set of tags throughout.
- A native export has one colour description: BT.709, limited range, on the file and on every frame, as the in-browser export writes it. Each clip used to keep whatever its file said, a PNG or JPEG still was written BT.601 with no tags at all, and so was a recording with a drawn cursor. A timeline that mixed them came out as one file that changed description from clip to clip under its first clip's tags, and a player showed the other clips in shifted colours where the preview and the in-browser export showed them right. Worst error on colour bars (8-bit levels), before → after: a BT.601 clip 40 → 4, an untagged SD clip 40 → 4, a PNG 40 → 3, a JPEG 40 → 4, an untagged HD overlay 24 → 3; a full-range clip stayed full range inside a file tagged limited. A source is now read the way the preview reads it (by its own tags; one that has none as BT.601 below 720 lines and BT.709 from there up, limited range) and converted once, where its clip is encoded; a BT.709 clip passes through bit for bit. An untagged file whose coding does not match its size still comes out shifted, as it shows in the preview. An HDR source (PQ, HLG) is left as it was.
- A clip with frame interpolation (blend or motion-compensated) reaches its last source frame in a native export. Its last output frame or two used to hold the blend before that frame whenever the frame did not fall exactly on an output frame: the interpolation was given the length of two output frames to look ahead, which is one frame of a 12 fps source on a 24 fps timeline, and it needs two of the clip's own.
- A transition drawn by the local runtime (the 剪映 catalogue, in the in-browser export and in previews) no longer comes out with frames of the wrong moment. The engine draws on a Metal queue of its own, and the bridge read each frame back as soon as the seek returned: what it got was whatever the output texture's pooled storage held, one of the two clips alone, an earlier frame of the transition, or half of this one. It showed while another job kept the GPU busy: with a render running in another app, 20 to 30% of the frames of a dissolve were wrong (141 of 552 frames in 23 renders), where a quiet machine, or one with only its CPU busy, gave none in 480. The bridge now waits for the engine's renderer to finish before it reads, and 432 frames in 18 renders beside the same render were all the right ones. A bridge built before this is no longer used wherever it is found: the app asks each one whether it waits, and a release cannot be packaged with one that does not.
- An overlay no longer darkens the whole export. With one overlay anywhere on the timeline every frame went from YUV to RGBA and back with FFmpeg's default rounding, which lowered the picture's luma by 1.2–1.6 levels (8-bit) in the export this was measured on. The picture now stays in its own format and each overlay is converted to it; a layer with a blend mode is blended in RGB with exact rounding.
- An overlay that is not cropped, masked, cut out or faded is no longer filtered pixel by pixel. Every overlay went through two `geq` passes whether it needed them or not: eight plain overlays over a 30 s, 1470×630 picture took 13.9 s to draw, and now take 2.1 s.
- `editor:timeline:apply --replace` gives the project's main track to the manifest track marked `"isMain": true`, as `timeline export` marks it, and `--verify` checks that it reads back as the main one. The first media track of the manifest used to take it, so a timeline exported with an overlay track above its main track came back with the overlay track as the main one. An unmarked manifest still gives it to its first media track; more than one mark, or a mark on a track that is not a media track, is refused before anything changes.
- A `bitrate` the export cannot read is refused with the forms it takes (`"24Mbps"`, `"24M"`, `"8000kbps"`, `"8000k"`). A bare number or a string without its unit used to export at 8 Mbps without a word.
- An export without `--preset` takes the bitrate of the size it exports. A `width` and `height` given with the request kept the bitrate of the project's own size.
- A sticker on a hidden track, and a hidden sticker, are no longer drawn by the native export.
- `editor:timeline:info` and `editor:timeline:export` without `--project-id` read the project the editor has open, as the `track`, `mix` and `element` commands do. They answered `Missing --project-id`.

### Added

- `editor:editing:insert-gap --at <seconds> --duration <seconds>` opens empty time, the reverse of `delete-range`: clips from the point on move later, a clip the point falls inside is split there, and level and pan automation opens with them (bus and master curves too when every unlocked track moved; `--keep-automation` leaves them). Every unlocked track by default, or the tracks named with `--track-id`; one undo step. Making room for a title sequence used to mean exporting the timeline, adding the seconds to every clip in a script and applying the whole thing back.
- `editor:timeline:snap --to frames` puts clip edges on whole frames without moving what the clips show: the trim on each side takes up the difference, and two clips that meet at a cut keep meeting. An edge with no unused source to move into goes to the frame on its inner side; a cut with none on either side, a clip with a speed curve or a freeze frame, and a clip that would be left shorter than a frame stay and are listed in `skipped` with the reason. Visual clips by default (`--frame-align all` snaps sound too), narrowed with `--track-id` and `--element-ids`; `--dry-run` reports the changes without making them.
- `--snap-frames` on `editing delete-range`, `editing insert-gap`, `timeline split`, `timeline move` and `timeline trim` rounds the command's times to the nearest frame of the project's rate, and the answer carries the times that were used as `snapped`.
- `editor:timeline:export` reports `frameAlignment`: how many clips start or end between frames, how many of those are on the main track, and the first twenty of them.
- `editor:media:replace --media-id <id> --source <file>` puts a newly rendered file in a media item's place: the file is imported, every clip that played the old item plays the new one in one undo step (place, length, trims and settings kept), and the old item is removed. A clip that cannot take the new file refuses the whole replace, and the import is taken back out. It sits in the confirm tier (`--force`).
- `editor:export:start --exclude-tracks <id,…>` exports without the named tracks, picture and sound, and leaves the project as it is; the engine is chosen from the tracks that are left. Native exports only.
- `editor:export:start --keep-temp` keeps the export's intermediate files and writes every FFmpeg command it ran, whole, to `ffmpeg-commands.sh` beside them; the job reports the folder as `intermediates`. The log line of the media overlay pass also holds its whole command now, inputs included, where it had only the filter.
- A native export checks its own length and colour description. A joined picture or a finished file with another number of frames than the timeline gives it, a filter graph FFmpeg rebuilt part-way through a pass that reads several inputs, and a finished file that does not say BT.709, limited range, are named in the job's `warnings`, with the clips or gaps that came out another length than planned.

### Documentation

- `editor-output.md` documents `--exclude-tracks`, `--keep-temp` and the kept files, the forms of `bitrate`, the export's own checks, how a source's colour is read and the one description an export is written in, and what the timeline's gaps and off-frame clips become: a gap on the main track is black and silent, a leading one included. `editor-timeline.md` documents `insert-gap`, `snap --to frames`, `--snap-frames` and the frame report; `editor-media.md` `media replace`, what a same-name import does (a second item, `name_1.ext`) and the array payloads of `media list` and `media batch-import`; `editor-tracks-stickers-search.md` the manifest's main-track mark and that `--verify` compares numbers as numbers (`2.0` reads back as `2`); `editor-core.md` the payload shapes and which commands take the open project.

## [2026.11.10.2] - 2026-11-09

### Fixed

- A native export with the master limiter on no longer runs its sound on in silence past the end of the picture. The mix counted every separate audio clip's source length, before its trims and speed, as time it plays, so a clip trimmed at its start or end (or played faster than 1×) stretched the limited mix with digital silence: a 281 s programme whose ambience bed was trimmed 204 s at its start exported 418 s of audio under 281 s of picture. The sound now ends where the last clip stops playing, as it does with the limiter off; the unlimited export was never affected.

## [2026.11.10.1] - 2026-11-09

### Added

- `editor:export:start` without `--preset` exports the project's own picture: its canvas size and frame rate, as MP4, at the bitrate of the YouTube preset of that size (5 Mbps up to 720p, 8 Mbps up to 1080p, 45 Mbps above), and the job reports `presetId: "project"`. A 1470×630, 24 fps project used to come out at 1920×1080, 30 fps unless `--data` said otherwise. A named preset, or values given with the request, still win.
- `editor:export:start --start-time <seconds> --end-time <seconds>` writes only that part of the timeline, as it plays in the full export. Every clip, overlay, transition and the mix keep their timeline timing; clips whose picture cannot show in the range are not decoded for their picture (their sound still is, so a limiter, ducking or fade reaching into the range hears what plays before it), overlays outside the range are not drawn, and the finished picture and the whole-programme mix are cut to the range. Both ends snap to the export's frames; a range outside the timeline is refused before anything is queued. Native MP4 and MOV exports only. The job reports the `range` it wrote and the file's `duration`.
- `editor:mix:loudness --start-time/--end-time` measures a stretch of the native rendering. The whole mix is still rendered, so the stretch reads as it plays in the export, and the result names it in `range`.
- `editor:timeline:replace-media --match-loudness` keeps the clip as loud as it was: the old and the new file are measured with FFmpeg's EBU R 128 meter over the stretch the clip plays (from its in-point, its timeline length times its speed), and the difference goes into the clip's gain, `audio.volumeDb` and every volumeDb keyframe with it, in the same change as the new media. The answer adds `loudness` (`previousLufs`, `replacementLufs`, `gainChangeDb`, `volumeDb`, and `clamped` when the −60..12 dB range cut the change short). A clip whose file is silent over the clip is refused before anything is imported; a silent replacement has its import taken back.

### Fixed

- `--start-time` and `--end-time` are read as numbers of seconds: `2:35` used to be read as 2 s, and text that is not a number was dropped as if the flag had not been given. Every command now refuses it with the reason.

### Documentation

- `editor-output.md` documents the project-picture default and range exports, `editor-mix.md` the measured stretch, `editor-timeline.md` `--match-loudness`, and `editor-core.md` the `--preset` default.

## [2026.11.09.1] - 2026-11-08

### Fixed

- A trimmed clip added by the CLI or the editor API (`add-element`, `batch-add`, `timeline apply`) takes the length it was given, or is refused with the reason. A clip's `duration` is its source span before its trims, but `timeline export` writes the span after them, so a clip written the way the export reads (8.5 s, cut from a 15.04 s file by trimEnd 6.54 s) went onto the timeline 1.96 s long, without an error. Every add now reads lengths both ways: beside `timelineDuration` (the length on the timeline), `duration` is the span after the trims, as the export writes it, and an `endTime` alone is where the clip ends. Without `timelineDuration`, a trimmed video or audio clip's `duration` must be its file's whole length; a shorter one is refused, and the message gives both ways to write the clip.
- A clip with nothing left after its trims is refused. Such clips used to be placed at 0 s, and a refused clip in `timeline apply --atomic` rolls the whole apply back, named by its alias.
- `timeline apply --verify` checks where each clip ends on the timeline even when the manifest gives no `endTime`, and compares a `timelineDuration` the manifest gives with the clip's length on the timeline. It used to check only lengths worked out from the manifest's own `duration`, so it passed clips that were placed at the wrong length.
- An export given only `--output-dir`, or no location at all, is named after its project: `<project name>-<YYYY-MM-DD-HHMMSS>.<format>`. It used to be `export-<time>.mp4` with `--output-dir` and the project id without one. Names keep their Chinese and other letters; only characters a file name cannot hold become `-`. A name already in the folder gets `-2`, `-3`…, so two exports within one second no longer write over each other.
- `editor:media:batch-import` returns each file's length, size and frame rate, as `media list` does, so a script can work out its trims without listing the media again.
- CLI commands that look for FFprobe, such as `project create --match-media`, no longer print `[FFmpeg] Using staged FFprobe binary…` on stderr; the line shows with `--verbose`, but never under `--stream`, whose stderr carries JSONL events.

### Documentation

- `editor-timeline.md` explains which length is which for a trimmed clip, with an example. `editor-output.md` documents `--output`, `--filename`, `--stems` and the default file name for `editor:export:start`. `editor-core.md` points scripts at `--json --flat`, which prints a command's payload without the two `data` wrappers.

## [2026.11.06.1] - 2026-11-06

### Fixed

- Secondary timeline actions remain accessible in narrow editor panels through compact tool and option menus. Playback, common editing actions and zoom stay visible.
- Switching between Default and Audio layouts restores each preset's saved panel sizes, including after custom resizing and reloading the project.
- Preview controls wrap within narrow panels so portrait projects keep their fullscreen and playback controls accessible.
- Long project names and compact header labels no longer overlap the project menu or push Export off screen in small windows.

### Verified

- PR #534 passed Ubuntu, Windows and macOS CI, coverage checks, and 40 targeted unit tests.
- Real macOS Electron acceptance covered six layouts at 1280x800, 1440x900 and 1920x1080, plus 24 localized header cases, layout persistence, keyboard interaction and playback.
- Four narrow-window timeline editing flows passed. The P1 editor flow passed twice, including effects, transitions, compact tracks and cutout quality controls.

### Limitations

- Desktop visual acceptance used macOS at DPR 1. This layout release does not add Windows desktop screenshots, multi-monitor or system-scaling acceptance, or repeat video-export parity tests.

## [2026.11.05.1] - 2026-11-05

### Fixed

- Exporting one project twice gives the same sound, sample for sample. FFmpeg reads each sound on its own thread, and two things depended on which one got there first: a ducked clip's last moments could lose their ducking, and after the first sound of a mix ended a level or pan curve could lose track of the time, which can come out silent. In a 170-second trailer the mix came out five different ways in 24 tries, and those tiny differences could send the AAC encoder down another path from there to the end, with true peaks 0.6 dB apart. It now comes out one way.
- Text and caption colours work as documented in every export: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`, `hsl()`, `hsla()` and the CSS names such as `red` (#532). A name used to come out black or white from the native export and wrong from the Export dialog's FFmpeg export. A colour with its own alpha replaces its opacity field, as in the preview, and the preview now applies the opacity field to a name or an `rgb()` colour as well. Any other form (`oklch()`, a typo) draws white, or black for a shadow; the native export names it in `warnings`.
- The native export draws a text element's background: its own colour, opacity, size and corner radius, under the text. It used to draw a box in the outline colour, tight around the letters, or none at all when the text had no outline. A rotated text element now turns about the centre of its box, as in the preview.
- The Export dialog's FFmpeg export draws text elements at the size and position the preview and the native export draw them. In fonts such as Arial and Helvetica they came out 10–15 % smaller.
- Captions that overlap in time are stacked by the Export dialog's FFmpeg export as they are by the preview and the native export. They used to draw over each other.
- The Export dialog's FFmpeg export scales text and captions with the export's resolution when it differs from the project canvas, as the native export does. A 1470×630 project exported at 1080p used to draw them at their project size on a 2520×1080 frame, so about 40 % too small; an export smaller than the project drew them too large.
- In the Export dialog's FFmpeg export, a text element's outline keeps its own opacity, and Chinese, Japanese or Korean text in a font that cannot draw it falls back to the same font as captions and the native export.

- Canvas and WebCodecs exports now scale text, captions, outlines, shadows and animated text from the project canvas to the output resolution. Animated text rasterized for FFmpeg uses the same mapping and keeps the edges of its cropped frames.
- Captions use the preview's padded, rounded background across the native, canvas and FFmpeg exports, including bilingual and wrapped lines. Measured browser ASS sidecars include the background as well. The FFmpeg composition preserves background opacity instead of applying it again on a transparent intermediate.
- Native and FFmpeg text placement uses the font's metrics to match Canvas baselines and line spacing. Arial text previously sat about 9 project pixels too low at a 52 px font size.
- Standard MP4 exports now use the existing Canvas/WebCodecs pipeline with timeline frame timestamps and the project audio mix. The former canvas-only MediaRecorder path could silently omit audio and stretch a 3-second project to 4.91 seconds. Missing encoders now produce an error instead of a silent video-only fallback. The legacy WebM path is unchanged.

## [2026.11.02.1] - 2026-11-01

### Added

- With `QCUT_EXPORT_KEEP_TEMP=1` in QCut's environment, a native export keeps its intermediate files (its segments, the video before the audio mix, the mixed master, and the limiter's audio before and after each correction) and logs where they are, so two exports of one project can be compared step by step. It is off by default: a kept folder holds a full-size intermediate video.

### Fixed

- Media deleted moments after it was imported no longer stays in the project. After an import QCut reads the file's thumbnail and duration in the background and then saves the item again; a delete that ran in the meantime failed or had the item written back, so a `replace-media --source` that was refused kept the file it had just imported in two of six tries. A delete now waits for a save already under way and drops later saves of the removed item, and a deleted item no longer reappears in the media panel when the background read finishes.
- When a refused `replace-media --source` still cannot take back the file it imported, the error says so, names the file and gives the `qcut editor:media:delete` command that removes it; it used to report a clean refusal. A failed removal is retried once.
- `editor:snapshot:check` no longer reports `check_failed` for a switch that did change: it read the switch the moment it clicked it, before QCut had redrawn it. It now waits up to a second for the change and answers with `checked`, the state the control settled on, and `changed`, which is false when the control already held that state and was left alone.
- The native export draws a text element's shadow blurred by its `shadowBlur`, as the preview does. A shadow without an offset was not drawn at all, and the blur was ignored. A shadow colour with its own alpha (`#rrggbbaa`, `rgba(…)`) uses that alpha instead of the shadow opacity, also as in the preview.
- The Export dialog's FFmpeg export draws captions at the size and position the preview and the native export draw them. In fonts such as Arial and Helvetica they came out 10–15 % smaller. QCut now measures each caption font, as the native export already did; the still preview frame QCut renders with FFmpeg uses the same sizes.
- Text and captions in a font that can draw Chinese, Japanese or Korean (Songti SC, for one) keep that font in the Export dialog's FFmpeg export. Any such character used to switch the font to the platform's CJK font, so a serif caption exported in a sans. A font that cannot draw the text still gets the platform's font; for captions, an installed font that covers the text counts as well, as in the native export.

### Limitations

- Text elements, unlike captions, are still drawn 10–15 % small by the Export dialog's FFmpeg export in fonts such as Arial and Helvetica; the native export draws them at the preview's size.
- Captions that overlap in time are stacked differently by the Export dialog's FFmpeg export than by the preview and the native export.
- A text shadow colour given by name (`red`) exports as black from the native export; hex, `rgb()` and `rgba()` colours export as set (#532).
- Exporting one project twice can still give slightly different audio. Of four native exports of one project, two had identical audio; one differed over 40 ms near 20 s, the other from 20 s to the end with a true peak 0.6 dB higher. The cause is not found yet; `QCUT_EXPORT_KEEP_TEMP` is there to find it.

## [2026.10.30.2] - 2026-10-30

### Added

- `editor updates pause` holds QCut's own updates back while a project is under way: nothing downloads by itself, and an update already downloaded does not install when QCut quits (on macOS, the install set up for the next quit is withdrawn). `editor updates resume` lets them go again and sets a downloaded update to install at the next quit; `editor updates status` says whether updates are paused and which version is on offer or downloaded. Settings → Updates has the same switch, and the update prompts stay quiet while paused. The pause lasts across launches until it is resumed.
- The first launch after an update opens the project that was open when QCut quit. Other launches open nothing by themselves, as before. The version that brings this first notes the open project when it quits, so the reopening starts with the update after it.
- An undo or redo answer counts elements that kept their place but not their settings (a replaced media, a trim, a grade) as `changed`, and names the `fields` that differ on a moved or changed element.

### Fixed

- Quitting QCut no longer leaves it running without a window, its editor API answering 401 and a downloaded update not installing, until a second quit. When the Beauty Lab cleanup on quit had nothing to wait for (QCut idle in the background), the quit it resumed was marked cancelled while the window still closed.
- An editor command QCut refuses (a replace-media whose media is too short or of the wrong kind, a delete that finds nothing, an add or update that cannot land) no longer adds an empty undo step or empties the redo stack.
- The editor's own Replace (a clip's context menu) no longer puts a sound in place of a picture clip, or a picture in place of a sound; video and stills still replace each other, as with `replace-media`. In both, a clip on an audio lane counts as a sound, so one split off with Separate Audio (it keeps the video's media) takes another sound.
- `editor:timeline:arrange` measures a speed-ramped clip at the project's frame rate. It measured it at 30 fps, so on other frame rates the next clip either landed on the ramp, and the arrange was refused, or left a gap.
- The Export dialog's FFmpeg export draws captions 28 px from the frame edge, where the preview and the native export draw them, instead of at `position.y` (90 px by default).
- Text shadows and glows blur as wide as in the preview: the Export dialog's FFmpeg export drew them about 70 % wider, and the native export's glow about 15 % narrower.
- The changelog page opens on the newest release. It compared only three parts of QCut's four-part versions and opened on 2026.10.29.1 while 2026.10.29.3 was out.
- The app's GitHub links and star count point at Quriosity-agent/qcut; the old address answered the star count with 0.
- Unit tests no longer write to QCut's own log (`~/Library/Logs/qcut/main.log`); their log lines stay on the console.

## [2026.10.30.1] - 2026-10-30

### Added

- `export start --peak-correction local|whole|check` (`peakCorrection` in the request) chooses what a native export with the master limiter on does when encoding pushes the true peak over the ceiling. `local` (the default) lowers only the moments around the overshoot. `whole` lowers the whole mix by the overshoot, as before 2026.10.29.3, which keeps the mix's level relationships. `check` lowers nothing, publishes the first encode and reports `exceeded` with a warning.
- `audioValidation.limiting.corrections` lists each stretch an export lowered (its ramps included), with its start, end and depth, next to `peakCorrection`, `correctedSeconds` (now their total, ramps included) and `maxCorrectionDb`. `editor mix loudness` with the native engine also returns this (`audioValidation`), so the stretches a default (`local`) export would lower are known before exporting; it measures with `local` whatever correction the export will use.
- `editor timeline replace-media --element-id <clip> --source <file>` (or `--media-id`) gives a media clip another file in one step. The clip keeps its track, start, length, in-point and every setting; only its source and the out trim that follows from the new file's length change, as one undo step. Media that ends before the clip's out-point is refused and the clip stays as it was; `--trim-start` reads the new media from another point. The same swap is an `update-element` patch with `mediaId`.
- Caption styles take film-subtitle looks: `fontWeight` 100–900 (a SemiBold 600 face), `letterSpacing` and `fontWeight` of the second-language line's own, `shadows` (up to four soft shadows with colour, opacity, blur and offset, drawn under both lines) and `fadeInFrames`/`fadeOutFrames` (fades counted in frames at the project rate). The preview, the canvas export, the native export and the Export dialog's FFmpeg export draw them alike, so a cue's look follows it when its time changes.

- `editor health` reports `releaseVersion` (the version as releases name it) and `lastUpdate`: the version QCut updated from, the one it updated to, when the new one first ran, and its release notes. The first editor command after an update says so once on stderr, so a silent overnight update no longer goes unnoticed.

### Changed

- Read-only editor commands read a project the editor does not have open as it was last saved, instead of answering 409 or switching what is open: `timeline export`, `mix export`, `project stats` and the timeline summary and report. They used to answer with the open project's numbers whatever id they were given. A timeline read from storage says `readFromStorage: true`.
- The native export draws Chinese in an installed font that covers it, such as Source Han Serif CN, instead of only in a fixed list of families; other fonts still get the platform's CJK font.

## [2026.10.29.3] - 2026-10-29

### Fixed

- A native export with the master limiter on no longer turns the whole mix down when encoding pushes the true peak over the ceiling. Only the moments around the overshoot come down (each 100 ms block within 0.75 dB of the ceiling, to 1.25 dB under it), and the rest of the mix keeps its level. The encoder's peaks move by tenths of a dB with any change to the file, and the whole export used to follow the worst of them: a trailer exported 0.42 dB quieter everywhere after one silent clip was replaced. A mix that needs the correction now exports louder than before, closer to the mix as heard in the editor (that trailer: about 0.5 LU). `audioValidation.limiting` reports `correctedSeconds` and `maxCorrectionDb` in place of `attenuationDb`; an export whose first encode passes is unchanged.
- Duplicating a project on macOS clones its media (APFS copy-on-write) instead of copying every file in full: the duplicate takes almost no disk space until a file changes in one of the two projects, and either can change without the other (512 MB of media: no space and 5 ms, where it took 512 MB and 0.4 s). Node cannot clone files on macOS (its `COPYFILE_FICLONE` copies in full), so the copy goes through the system's `cp -c`, which copies in full itself across volumes or on a file system without clones.
- A stored project whose complete JSON is followed by stray characters loads again; such files were left by two saves that overlapped before v2026.09.28.1, when saves still rewrote the file in place. The JSON before the stray characters is read after the file is copied aside as it was (`….json.damaged-<hash>`), and the file itself is left for the next save to replace. A file damaged any other way is reported with its path. Saves already write a temporary file and rename it, one at a time per file.

## [2026.10.29.2] - 2026-10-29

### Changed

- `"collision": "insert"` moves the later clips only as far as the new one needs: a clip put back into the gap a delete left (to within half a frame) moves nothing, where it used to push everything after it by its whole length. Where a clip starts at the insert point, or is split there, they still move by the whole length.
- `timeline export` lists each track's elements in time order.

### Fixed

- `project:rename` and moving a project to a folder no longer put back an older copy of the project: the master curve, buses and other settings changed since the project list was last read survived on disk only until a rename, and in the editor too. A duplicate of the open project copies it as the editor holds it. A mixer command whose change could not be saved answers with an error instead of ok, and a track's mixer change is saved before the command answers.
- Ripple deletes (the main-track magnet's too), ripple moves, ripple trims and `track:delete --ripple` close up a clip that starts a rounding error before the edit point; the gap stayed open where a clip ended 0.1 ms after the next one started.

## [2026.10.29.1] - 2026-10-28

### Added

- `editor transaction list|status|rollback`: see timeline transactions, including one only the editor still holds, and end it (an orphan is discarded without restoring anything).
- `editor transcribe start --to-captions` puts a finished transcript on captions tracks (with `--style`, `--preset`, `--replace`); `captions import --preset film` (电影字幕: no box, thin outline, soft shadow), also in the captions panel presets.
- `editor track move --above <trackId>` / `--below <trackId>` puts a track directly over or under another one; the answer has the resulting index and order.
- Bilingual captions: a caption can carry a second-language line (`secondaryContent`) in its own font, size, colour, weight and slant (`style.secondary`), drawn under its text by the preview and both exports at the same places; `captions import --secondary-file` takes the second lines from another subtitle file by time, and SRT/VTT/ASS/TTML exports write the line as the cue's second line.

### Fixed

- `add-element` with a `trackId` that no longer exists fails with `Track not found` instead of putting the clip on a new track; the answer names the track used. A delete removes only the track it emptied (a new, unfilled track survives deletes elsewhere) and says when it removed one.
- A `captions import` whose transaction begin timed out no longer leaves a transaction that blocks every later import; commit/rollback timeouts stay recoverable, and the utility API waits the full 25 s for `navigator open`.
- Caption style accepts the text element's field names and top-level style fields, and names every field it cannot use instead of dropping it.
- Bold captions in families outside `/System/Library/Fonts/Supplemental` (e.g. Avenir Next) export upright: libass gets a per-export folder with just the used fonts from every macOS font folder (also ~420 MB less memory per text export).
- `--provider elevenlabs` transcription uses `ELEVENLABS_API_KEY` directly, else the signed-in QCut account, else a FAL key; test placeholder keys are skipped and the error names what is missing. E2E runs no longer write the user's credential files.
- Explicit line breaks in captions are drawn by the preview and the canvas export too, and stacked captions make room for every line.
- `delete-element` answers once the editor's timeline no longer has the element (`confirmed`), and a `timeline export` right after it can no longer get the late answer of an older, timed-out read (each read is matched to its own request).
- `media:batch-import` answers once the editor has loaded the copied files (`editorReady` per file), so an `add-element` right after finds them; a single add waits up to 25 s for a busy editor and, if it still times out, says the element may yet be placed.
- Multi-line captions keep the preview's line spacing in the native export, and captions in fonts whose two line-height metrics differ (e.g. Songti SC) sit where the canvas export draws them.
- `transcribe start --to-captions` checks `--style` and `--preset` before transcribing, and Gemini transcripts no longer run their segments together.
- The native export applies a main-track clip's own volume, mute (`audio.enabled: false`), volume keyframes and fades (it played the clip as imported), and gives audio-track and overlay clips their full audio settings, as the muxer export does; main-track clips whose other audio effects only the muxer export applies are listed in the export's warnings.
- `timeline batch-delete` accepts `--cuts` as well as `--elements`, and without `--ripple` keeps every gap, on the main track too; a single `add-element` honours `collision` (`insert`, `overwrite`, `reject`) as `batch-add` does.
- `editor undo` / `redo` answer the step they took back or redid (`label`) and what it changed (`changes`), and fail when nothing changed instead of printing ok.
- A ripple delete, a ripple move and `editor:track:delete --ripple` no longer move clips they do not ripple, and an overlap under half a frame (which a placement accepts) stays where the ripple puts it: two sound effects that overlapped a neighbour by a few milliseconds were nudged.

## [2026.10.27.1] - 2026-10-27

### Added

- Sticker Lab can keep compatible private reference catalogs on an external drive through a persisted root shared by the desktop app and CLI. `sticker-lab root`, `set-root` and `reset-root` inspect or manage the setting; explicit roots and environment overrides retain priority.

### Fixed

- A missing or invalid private catalog reports a local error without hiding the public sticker grid. A configured unavailable drive fails explicitly instead of silently selecting another library. Reference containment, symlink rejection and resource checksum checks remain enforced.

### Verified

- PR #524 passed Linux, macOS and Windows CI, including platform-native path and Windows temporary-directory canonicalization coverage.
- A signed, notarized macOS build of the same functional code passed real GIF, static PNG, atlas-animation, PNG-sequence and alpha-video preview, import, save and reopen checks. A normal-profile test also verified three animation formats with the former local library unavailable and preserved the existing project's timeline contents.

### Limitations

- The setting selects an existing compatible catalog; it does not move files automatically. The external drive must be mounted to browse or import its library. Private-reference restrictions remain in effect.
- Desktop playback acceptance above was performed on Apple Silicon macOS; Windows and Linux coverage comes from CI and packaging checks. Private test artwork, local configuration and validation captures are not included in the release.

## [2026.10.26.1] - 2026-10-26

### Fixed

- Native MP4, MOV and MP3 exports now apply the enabled master true-peak limiter and verify the encoded audio before publishing the output. AAC and MP3 overshoot is corrected from the same lossless intermediate, without raising quiet audio. Failures and cancellation before publication preserve an existing destination file.
- Timeline batch commands share a duration-aware deadline across the CLI, HTTP server and renderer. Explicit caller timeouts remain authoritative; uncertain mutation outcomes are reported without automatic retries.
- Custom export settings retain their custom preset identity. Authenticated desktop project snapshots synchronize the internal project file after saving.

### Verified

- PR #522 passed Linux, macOS and Windows CI. The local regression run passed 317 tests across 25 files; real audio limiting, encoded peak enforcement and project snapshot tests also ran in platform CI.
- A private 32-source desktop workflow imported media in two batches, appended all 32 timeline elements in one command, played, saved, reopened and exported 805 frames at 1470 x 630 and 24 fps. Sources remained unchanged.
- With the same +12 dB gain, the 33.54-second export measured +10.6 dBTP without limiting and -1.4 dBTP with a -1 dBTP ceiling; video packets remained identical. Separate 84-second audio checks measured -1.1 dBTP for AAC and -1.3 dBTP for MP3.

### Limitations

- True-peak export verification covers the native export path with the master limiter enabled. These results do not establish identical behavior for every codec, browser export path or third-party playback system.
- Private test footage, beauty models, native reference libraries and local validation captures are not included. Reported measurements describe the tested inputs and configurations.

## [2026.10.24.1] - 2026-10-24

### Added

- Select the opt-in macOS CoreML profile in the editor's independent video engine. Preview, export, undo, save and reopen preserve the selection; existing independent-engine projects keep the CPU default. Unavailable CoreML resources are reported before export encoding.

### Fixed

- Body-video processing now receives decoded source timestamps when source and timeline frame rates differ. Cache and history identities include the source clock and execution resources, while every timeline frame still advances the required processing steps.
- Overlapping requests for the same frame wait for cache publication, avoiding duplicate inference. Resource contents remain validated on every request. Completed route journals survive checkpoint cleanup and support consistent seeking, cancellation and worker recovery.
- Prepared playback fills the initial three-segment window without increasing its cache or decoded-frame memory limits. Accepted cancellation remains effective during cache writes and cleanup.
- JianYing draft export preserves inactive CoreML preferences and explicitly requires baking when CoreML body effects are active.

### Verified

- PR #520 passed Linux, macOS and Windows CI, plus Linux/macOS body execution contracts.
- On one silent, single-person, six-second clip at 1080 × 1920 and 30 fps, all 180 independent paused previews matched their pre-encode export pixels. All three comparison videos fully decoded. Fourteen smart/manual control cases verified 168 effect frames and 42 paused previews.
- Seven complete 36-frame operation exports covered parameter changes, cold seeks, pending cancellation, actual inference-worker termination and normal editor reopen. Recovery reproduced the baseline output.
- After preparation, lightweight cached playback took about 6.003 seconds, presented 179/180 frames and started no new inference. Both 180-frame playback caches matched their corresponding exports.

### Limitations

- General native parity remains incomplete: the latest 180-frame comparison averaged 4.169/255 RGB error against the native reference. These results do not establish identical startup scheduling or identical output for other footage.
- Initial computation and preparation are not realtime. Long-video throughput and memory growth, audio sync, multi-person/occlusion scenes and complex multi-clip timelines still need separate acceptance.
- This CoreML path requires macOS, Python and externally supplied private models. It uses owned helpers and Apple system CoreML without loading JianYing rendering libraries. Private models, native libraries, videos, captured tensors and validation images are not included in this release.

## [2026.10.23.1] - 2026-10-23

### Improved
- Beauty Lab opens the standalone V3 CPU photo editor in its own Electron window, with 21 still-photo body controls, local shaping, background protection, automatic/manual glute contours, before-and-after comparisons and original-size PNG export.
- The independent Python API and resident worker offer an explicit macOS `swing-coreml-v1` execution profile. Separate resident coarse/refine hosts follow the pinned native per-detector CPU-to-CoreML readiness rules, cold-start refinement, two graph updates per source frame and parameter timing between updates.
- Completed frames record the engine's own backend decisions for replay and checkpoint recovery. Checkpoint identities bind the execution generation, source closure, external models, helper and system/backend configuration.

### Fixed
- Photo-window cancellation, stale results, renderer crashes, close and reopen preserve process ownership and prevent an outdated render from replacing the current edit.
- In-memory snapshots and active video-engine state are scoped to their session, execution profile/generation and checkpoint directory, preventing one batch or directory from reusing another history. Failed initialization and incomplete frames cannot become reusable completed state; activated CoreML fails explicitly instead of silently falling back to CPU.

### Verified
- PR #518 passed Windows, macOS and Linux CI. The full independent Python suite ran 1,050 tests with 9 explicit private-fixture skips and no failures; targeted regressions include execution and checkpoint-directory isolation.
- Photo acceptance includes 40 real-image comparisons with identical PNG and RGBA against standalone V3, plus real Electron import, render, export, cancellation and crash/reopen checks. This establishes standalone parity for the tested photos.
- Three matched native/independent backend histories each produced four identical 1080 x 1920 RGBA frames, using three unique source images and documented scheduling waits. Separately, 32 consecutive source-rate frames (about 1.33 seconds) matched the independent engine's own replay on 32/32 frames and checkpoint recovery on 16/16. Real helper termination and in-flight cancellation recovered identical output.

### Limitations
- The 21 added photo controls remain still-photo controls. The new CoreML profile is opt-in at the Python/worker boundary; the editor keeps its existing warm CPU default. UI selection, project-persisted execution generations and this profile's full editor preview/export acceptance remain pending.
- Matched backend histories do not establish equal asynchronous startup timing: the natural independent run still differs from the unmodified native schedule. The 32-frame test adds self-consistency evidence, not further native parity. Real-time throughput, long videos, broad multi-person/occlusion coverage and Windows/Linux CoreML parity remain unverified.
- Original private model weights remain external dependencies. The new host uses owned code and Apple system CoreML without loading Jianying libraries; private models, native libraries, compiled research helpers and captured validation assets are not added by this release.

## [2026.10.21.1] - 2026-10-21

### Improved
- Effect playback prepares bounded segments around the playhead, retaining the previous, current and next windows instead of requiring the whole timeline to fit in the preview cache. Seeking reprioritizes work; parameter edits hide stale frames and automatically rebuild the current window.
- Native body rendering reuses verified source-window frames while preserving the existing pre-roll and tracking rules. Independent rendering retains its checkpoint and replay history. Segment boundaries introduce no additional tracking resets.

### Fixed
- Cancelling preparation prevents late frames from being presented and supports a clean restart. Export suspends background prefetch, while unchanged clips can reuse eligible backend frames after edits elsewhere.
- Accepted video-face points outside the image retain native float32 coordinates instead of being clipped or rejected by the photo-only bounds check.
- Valid independent PNGs whose compressed bytes contain an SVG marker now decode correctly without weakening integrity checks. Native disk caching retries its lease after transient contention instead of remaining disabled.

### Verified
- PR #516 passed Windows, macOS and Linux CI. Native and independent 1080 x 1920 editor runs each passed all 13 acceptance gates, including parameter changes, forward/backward seeking, in-flight cancellation and recovery.
- Each engine's 720 cached frames matched its own pre-encode export RGBA exactly. The observed playback frames also matched: 719 native and 717 independent. All 360 edited-clip cached frames matched the changed export; the unchanged clip retained identical export pixels.
- Cumulative preview PNG output exceeded 2.55 GB while sampled active preview storage stayed below 698 MB. Three locations on a six-clip 72-second timeline passed sparse pixel and cache-bound checks. The native baseline retained identical raw RGBA hashes across all 720 frames before and after the cache fixes.

### Limitations
- Native and independent outputs still differ visibly. Initial inference remains slower than real time; this release does not establish arbitrary continuous Jianying-history equivalence.
- The 72-second checks are sparse samples, not a complete long-video export. Long-term process memory growth, broader multi-person footage and unrestricted audio/video synchronization remain unverified.
- Two Minor performance follow-ups remain deferred. Automated reviews did not cover every final commit: CodeRabbit paused and Devin skipped for unavailable credits.
- Private beauty model weights, original native libraries and local research captures remain external and are not added by this release.

## [2026.10.19.2] - 2026-10-19

### Fixed
- Independent body-video processing now follows the verified native tracking and reset lifecycle through missing detections, timestamp jumps and retained-face recovery. Five face slots keep their own histories and suppress duplicate detections; the body still tracks the original package's default single target.
- A worker pipe closing before its exit event now enters the existing frame replay path. Cancellation, timeouts and unrelated I/O errors keep their original failure behavior.
- Relinking media detects content changes anywhere in the file, including equal-length edits in the middle. Full-file hashing releases each chunk as it advances and shares concurrent requests.
- A valid transient frame after a source-size change is no longer rejected by an extra steady-frame size check. Cold and steady frames still enforce their network limits without advancing state after validation failure.

### Improved
- The research body engine supports native warm image resets, ordered parameter-reset events, live size changes and explicitly supplied shoulder-protection masks. Version 5 checkpoints preserve the corresponding state and reject older incompatible snapshots before mutation.

### Verified
- PR #511 passed Ubuntu, macOS and Windows CI. Targeted regressions cover worker recovery, bounded hashing, resize validation, checkpoint continuation and portable test prerequisites.
- Scoped native audits match 177 original-image frames across controlled multi-face/crossing, resizing, irregular aspect ratios and explicit shoulder-mask inputs. See the body research notes for exact source snapshots and evidence boundaries.

### Limitations
- Native parity evidence is limited to the pinned upright modern-CPU configuration, default single-body target and explicitly supplied shoulder mask. Automatic matting, appearance re-identification, other orientations and full editor reset/mask event transport remain unverified.
- The earlier 180-frame editor preview/export comparison belongs to the previous engine snapshot; it has not been rerun on this native-lifecycle revision. Long-video memory, audio synchronization and real-time throughput are not established by these engine tests.
- Independent execution still needs locally installed private model weights. This release adds no model weights, original native libraries or captured research assets to the repository.

## [2026.10.19.1] - 2026-10-19

### Improved
- Independent engine, smart body on video: the body geometry now follows the person through the clip. The session's persistent composition ran in the photo mode that keeps the anchors of its first frame, so on a walking clip the leg-stretch band stayed at one height and the slimming amplitude never changed while the person moved and approached the camera; the anchors are now refreshed every frame, matching the native path's trajectory (band top within about 10 px, slimming within half a pixel on a 1080×1920 clip).
- The first frame of a body-video clip is processed too: the frame whose coarse pass seeds tracking is refined in the same frame, and the first body frame converges its geometry like a still before it is drawn, so the effect no longer fades in over the first half second.
- An export whose engine worker dies mid-frame now finishes by itself: the frame is resubmitted once and the engine replays from its last checkpoint instead of failing the export.
- Reopening a project keeps a body-video clip's session: the clip is named by its media bytes (length plus a head-and-tail fingerprint) and the edit's canonical shape rather than by the rebuilt File object, so the frame cache and checkpoints survive a restart (post-restart cached export 224 s → 24 s), and relinking a clip to a different file of the same length still starts a new session.

### Fixed
- Colour grades: `color.basic` now wins over a stale legacy `adjustments` mirror on write as well as on read, and the mirror is regenerated from the final grade; timeline apply with `--verify` now reads back colour and adjustment layers and rolls back on a mismatch, naming the field.
- Out-of-range grade values (basic, HSL, colour wheels, LUT intensity) are refused by every API entry (element patch, element colour, batch, timeline apply) with the allowed range, instead of being rendered.
- The editor-API native audio export honours `audio.volumeDb` (including mute and the −60 dB floor) instead of the legacy linear `volume`; patching audio settings mirrors the legacy fields immediately.
- Colour-wheel directions are documented as measured: x+ red/magenta, x− green; y+ blue, y− yellow.

### Verified
- Single-person body closure on one real 6 s walking-and-turning clip (1080×1920, 30 fps, 180 frames, slim 40 + long leg 30), untouched / native / independent through the real export: the paused preview canvas and the pre-encode export frame are identical (max level difference 0) on both engines; both engines change the body region on all 180 frames; native↔independent per-frame mean 3.7 levels (9.99 before the fix), with the only frames above 5 levels being the native path's own momentary stretch drop-outs. Six operation-invariance checks (sequential export, reverse seeks, cache cleared, cancel mid-export, worker killed mid-export, restart with and without cache) reproduce the same 180 frames; a separate project's export matched byte for byte.
- A cold-started native tracker produces the same frames as a warm one on every sampled frame.

### Limitations
- Steady-state geometry sits 5–60 px below the native band top and 0.2–0.4 px under its slimming amplitude; the native path's momentary stretch drop-outs are not reproduced. With anchors refreshed every frame, a second person entering the frame can now influence the tracked body's mesh; multi-person identity and background protection remain future work.
- Not real time: about 1.4 s per 1080p frame in the app's export (native path about 3.9 s).

## [2026.10.18.3] - 2026-10-18

### Improved
- Independent engine, smart body on video: a video clip with any of the ten smart body controls set now renders from the clip's own history instead of frame by frame as a photo. Body tracking, the face and the ten-part geometry carry from the clip's first frame, so the paused preview and the export show the same result, and seeking back or forward replays only the frames the engine lacks. The engine keeps a checkpoint every twelve frames in the project cache and resumes from it, so a restarted engine process or a second export reproduces the same bytes.
- The paused preview and the export decode a clip's frames the same way and share the frame cache: frames rendered while scrubbing are reused by the export, and an unchanged timeline exports from the cache alone.
- A tracked body is not disturbed by a second person entering the frame. A frame where the first detection sees several people, or where the person is lost, is shown as it is and tracking resumes on the next frame; a face kept through a re-detection is detected again instead of failing the clip.

### Fixed
- The independent engine's resident worker plans a clip's frames once instead of starting the planner for every frame.

### Verified
- A 1080×1920 clip in the app: the preview's four rendered frames were reused by the export unchanged (15 frames, exactly 15 cache entries); a second export matched the first frame for frame and took 3.6 s instead of 15.6 s; after killing the engine process and emptying the frame cache, a seek to frame 13 reproduced the exported pixels from the frame-12 checkpoint, and a seek to frame 5 replayed from the clip's start. Snapshot and restore are byte-identical on real footage, in one process and across two engine processes.
- 240 frames in one session: 0.6 s per frame in the engine (0.41 s in the body stage), memory 335→396 MB, twenty checkpoints, no failures. Composited scenes with two people on the first frame, a second person entering and a person leaving behave as described.

### Limitations
- Not real time: about 0.6 s per 1080p frame in the engine and about 1.4 s per frame in the app's export. Body intensity cannot be keyframed yet.
- An export at a different resolution than the project canvas starts its own history. A cut inside one clip is not detected: split the clip first. Clips that also use skin or face controls replay more slowly. The body and face networks are still the extracted ones.

## [2026.10.18.1] - 2026-10-17

### Improved
- Transparent overlays: a video with an alpha channel on a media track above another clip is drawn over it in the preview and in both export engines, lowest track first and only on the clip's own frames, with its position, scale, rotation, opacity, fit, trims, speed and blend mode. VP9 WebM with alpha, ProRes 4444, QuickTime Animation and PNG MOV keep their transparency; an opaque clip covers what is under it as picture-in-picture, and an overlay's sound goes through its own track in the mix. The preview and the editor engine play ProRes, QuickTime Animation and PNG MOV from a VP9 alpha copy that QCut writes into the project's cache.
- `qcut editor media info` reports a video's codec, pixel format, alpha mode and `hasAlpha`, and `timeline export` marks each media clip with `hasAlpha`. `element patch`, batch adds and `timeline apply --verify` take a clip's `blendMode` and `blendEnabled`, so an overlay track round-trips.
- The independent engine adds the other nine smart body controls (small head, swan neck, slim arms, square shoulders, shoulder width, slim body, slim waist, bust and hip shape) beside the long leg, all ten in one smart-body stage after makeup.

### Fixed
- Native export: clips on an upper media track that played over the main track were appended after it, so a 15.04 s timeline exported as 25.75 s of full-screen clips on black. They are now composited over the picture. Stacks the native engine cannot draw (a transition on an overlay, neural frame interpolation on one, or a text, sticker, adjustment or effect layer below one) export through the editor engine, and `--engine native` says why.
- Editor engine: a VP9 clip with alpha decoded onto black, and ProRes, QuickTime Animation and PNG MOV clips were left out without a word. A clip that cannot be decoded now fails the export with its name, file and reason. The editor's export button keeps VP9 alpha too.
- FFmpeg layer compositing dropped a clip's last frame when its file ended inside the clip (a WebM lost one more); this affected the editor's CLI export and native transitions.
- Native export: audio limiters delayed the sound by their 3–5 ms lookahead, and a clip limiter raised the level up to its ceiling. The editor engine's compressor and limiter added Chromium's makeup gain (+0.57 dB for a −1 dB limiter, +0.91 dB for the default compressor), so it exported louder than native. Both engines now keep the timeline's timing and level.
- Native export: a moving sticker started wherever its loop had got to instead of on its own first frame, and a clip with its blend section switched off kept its opacity.

### Verified
- In the app, one clip with the same transparent card in all four formats above it exports from both engines with 144 of 144 frames, the card on exactly its frames and the picture showing through its clear pixels; the two engines agree at 58 dB. `timeline export` → `apply --replace` keeps every overlay field, and a broken MOV fails both exports by name. The requester's four test files (native): the transparent area is 45–48 dB against the plain picture and the text 39.8–41.5 dB against FFmpeg's own overlay. Real title cards composited onto the original clip match the version baked by hand at 44–45 dB.
- Clicks through a track compressor and a −1 dB master limiter land on time in both engines (native was 3.02 ms late), and the level matches the source within 0.07 dB in both (the editor engine was 1.48 dB louder).
- Smart body: the port is byte-identical to the research implementation on 138 cases, its accepted meshes and both face frames. A 1080×1920 export with long legs, slim waist and small head follows the engine's render on the moved pixels (2.7–3.0 grey levels, against 43–45 from the photo).

### Limitations
- The editor engine decodes transparent videos frame by frame through the video element, so long overlays export more slowly there.
- The two engines read untagged media differently (BT.709 in the editor, BT.601 in FFmpeg), so coloured overlay text can differ slightly between them; white text does not.
- Smart body stills use eight updates of the pose, fitted to native renders rather than reproduced; one person, upright frames, and no smoothing across video frames.

## [2026.10.17.2] - 2026-10-17

### Improved
- Manual body edits now run on the independent engine for timeline clips: stretch, slim and zoom follow rules measured from native renders (stretch moves each side of the band 5 % of the frame height outward, or 2 % inward; slim moves along the box's own horizontal axis, rotated boxes included, from a measured 41×41 displacement table; zoom is a radial displacement measured on the frame's short side). They run in the native order (stretch, slim, zoom) after skin and before face shaping. An engine that cannot render a tool names it in the portrait panel instead of switching to native, and Beauty Lab lists the tools the installed engine renders.
- The independent engine adds the smart body long leg (长腿, 0–100), applied after makeup. It finds the person with QCut's own port of the two body-keypoint networks (a coarse pass on the frame scaled to 640 px on the long side, then two refinement passes) and stretches the legs with a mesh warp drawn in Metal, taking about 0.3–0.5 s a frame.

### Fixed
- Native export: the main track's sound no longer drifts later at every cut. Each clip was 40–60 ms later than the one before it, because every segment's AAC start-up delay and end padding survived the concat. Segments and gaps now carry PCM sound in the export's format and the joined sound is encoded once; picture-only and silent clips get silence, frame-interpolated clips keep their own sound, and the cursor pass keeps the segment's trimmed sound.
- Editor export: a timeline that ends less than 1 ms past a frame no longer gains a frame (212.250301 s at 24 fps is 5094 frames), and a cut a fraction of a microsecond after a frame start no longer shows the outgoing clip for one extra frame.
- Master level and pan automation now applies in the editor export, so a master fade-out fades the file.
- An API export on auto sent clips whose only portrait edits were makeup, manual body, manual retouch or per-face settings to the native engine, which dropped those edits; any portrait edit that changes the picture now routes the export to the renderer.

### Verified
- Eight hard cuts from a 32 kHz source drifted 0/62/115/151/197/247/306/340 ms before the fix and 0.04 ms after. In the app, both engines export a 204-frame, eight-cut project frame for frame, with clicks within 0.06 ms and the master fade at about −48 dB; native stems match within 0.06 ms.
- Manual body against native on coordinate-coded frames: slim within 1.85 px and zoom within 1.27 px; timeline exports of stretch, slim and zoom match the engine's render with a 0.3 px median error.
- Long leg: both networks reproduce native inputs and outputs bit for bit and the two refinement boxes match native exactly. Against native renders the mean difference is 0.86–4.65 grey levels, where the effect itself changes 5–10. A 1080×1920 export at 100 differs from the engine's render by 2.63 on the legs (encoding noise 2.28) and from the original by 24.55.

### Limitations
- Manual body: the whole-frame sub-pixel resample native applies (up to 1.2 px horizontally) is not reproduced, and most of the remaining difference on photos comes from it.
- Long leg: the still-frame body measurement is fitted to native renders rather than reproduced, one person only, with no smoothing across video frames; a small person in a landscape frame is not detected (native does not detect one either). Native's second refinement pass can run in floating point, which moves 11 of 18 joints by 1–5 px. The other smart body controls remain native only.
- The long leg needs the body networks in the external runtime. They are extracted on the machine from the installed model and are not distributed, so existing independent-engine installations need the updated runtime.

## [2026.10.17.1] - 2026-10-17

### Improved
- Smart shot split: `qcut editor timeline shot-split` finds a clip's cuts with the bundled local shot model (ONNX or FFmpeg scene detection when it is unavailable, `qcut editor analyze engines` says which), takes manual cut points, a minimum shot length and dry runs, and splits on the timeline as one undo step; the same split is in the clip's context menu. `qcut editor analyze shots` reports cut times.
- Colour: `qcut editor element color` sets the 15 basic controls on a clip or a whole track as one undo step, `qcut editor element filter --resource-id` applies a filter preset, and `element patch` accepts `color` and `adjustments`. Adjustment layers export through the native engine; layers with masks or multi-pass effects, clips with a filter stack, GL transitions and animated grades that use the tonal controls export through the editor engine automatically, and `--engine native` says why it is refused.
- Captions: `qcut editor captions import` puts an SRT, VTT or ASS file on captions tracks (overlapping cues get their own lane and stack upward in the preview and both exports; `--replace` swaps the old tracks in one transaction). Caption placement and stacking are the same in the preview, the editor export and the native export.
- Beats: `qcut editor beats mark` reads a clip's tempo and beats from the periodicity of its onsets (no threshold to tune), marks them in the editor's beat store and can bookmark the downbeats; `qcut editor timeline snap --to beats` moves clips onto the nearest beat (`--edge start|end|onset` — onset puts a sound effect's first attack on the beat — `--frame-align`, `--max-distance`, `--downbeats-only`, `--dry-run`), with visual clips landing on whole frames.
- Timeline round trip: `qcut editor timeline export` carries the mix (buses and master), each track's colour, mute, hidden, lock and audio settings, and `qcut editor timeline apply --replace --verify` restores all of it, trims included, in batches sized to the project (a 132-clip, 26-track project in one command). Ripple `delete-range` moves level and pan automation with the clips (`--keep-automation` leaves it).
- `qcut editor project duplicate` copies the media (into the copy's own folder), media folders, every scene's timeline, stickers and the mix, and names the copy "原名（副本）". `qcut editor track update --lock|--unlock|--hide|--unhide`; `add-element` text accepts `anchor` (e.g. `bottom-center`) instead of pixel offsets; transition refusals name the failing check.
- Text and captions render the same from both export engines: the native pass sizes each font to the preview's em, draws the glow as a blurred copy of the glyphs, honours letter spacing and the text box, and uses the preview's caption insets.

### Fixed
- Native export timing: timeline gaps are kept as black and silence, so text, stickers, adjustment layers and audio tracks after a gap stay where the timeline has them; the picture and sound start at zero (they ran 21–40 ms late after the concat, plus a third of a frame per text, sticker or adjustment pass); an untrimmed clip no longer loses its last frame; both engines end the file where the timeline ends (the editor engine cut its last frame to the remainder instead of adding a whole frame).
- Native colour grades match the preview: a static basic grade is rendered through a cube of the preview's own pixel maths, so shadows, highlights, whites, blacks, fade, saturation, vibrance and exposure come out as shown (FFmpeg's eq could not lift black and clipped above about +1.5 exposure).
- A trimmed clip restored by `timeline apply` kept its trims (the export's duration was trimmed already); `timeline apply` aborts before touching the mixer when the mix cannot be read; the master patch no longer tries to solo the master.
- Routes that change the open project refuse another project with 409 (batch cuts, shot split and the rest); a cut list is bound to its project; `project duplicate` rewrites media paths on Windows too.
- GL transitions were silently dropped on write and reported as added; a transition request without a numeric `duration` is refused with that reason.
- A range delete at a half-frame boundary left a zero-length sliver; a split clip keeps its transition on the half that still touches the next clip; the editor export creates its output folder first.

### Verified
- The drill film (212.25 s, 12 clips, 24 fps) exports natively with 5094 frames = the timeline, no frame gaps at the seams, cut points within 0.11 frame of the timeline and the picture starting at 0; the 26-track, 132-clip project round-trips through `timeline export` → `apply --replace --verify` with 0 field differences; text measured from both engines agrees within 4 px and the stacked captions sit at the same offsets; the trailer cue reads 142.4 BPM against a 144 BPM reference.

### Limitations
- Both export engines' files run up to two AAC frames (about 21–43 ms) longer than the timeline because sound is written in whole AAC frames; the picture ends on the timeline.
- Beat strength measures attacks, not loudness: a held note or a rest on a beat reads 0 even when it is loud.
- The shot model runs only where the local runtime is installed; elsewhere shot split uses ONNX or FFmpeg scene detection.

## [2026.10.16.2] - 2026-10-16

### Improved
- Mixer jobs: `qcut editor mix loudness` and `qcut editor mix stems` start a job and poll it, so a long programme no longer breaks the connection. `--timeout` (default 30 min) only bounds the wait and names the job when it runs out, `--no-wait` returns the job id at once, and `qcut editor mix job-status` follows a job from any terminal.
- `qcut editor mix loudness --engine native|browser`: the default renders the mix through the FFmpeg export pipeline and reports what FFmpeg's EBU R 128 meter reads on the exported file; `browser` measures the editor's own graph (the preview, the muxer engine and the mixer panel's Measure).
- Command line tool: `qcut cli install` writes a `qcut` launcher (`~/.local/bin/qcut`; Windows `%LOCALAPPDATA%\QCut\bin\qcut.cmd`) that runs the command bundled with the installed app, so it follows app updates; the same "Install command line tool" button is in About & updates and in Settings. `qcut cli status` says which qcut a terminal runs and what shadows it on PATH; `qcut --version`, `qcut --help` and `qcut editor health` report the command's QCut version, with a warning when it differs from the app's; `qcut update` says whether the command it ran will follow the update.
- `qcut editor export cancel` stops a running native export and removes its partial output; `--poll --json` keeps stdout to one JSON document (the job announcement goes to stderr).
- `qcut editor ui switch-panel --panel mixer`; `timeline export` media clips carry `name` and the same `audio` shape the write commands take (volumeDb, fades, pan).
- Stems are written as 48 kHz 32-bit float WAV, so a bus that passes full scale is not clipped.

### Fixed
- Exporting to another disk (an external drive) failed with EXDEV and left a 240 MB intermediate file; files now move across volumes by copying, and a failed mix leaves nothing behind.
- Stems and the preview lifted sub-bass: the pass-through low- and high-cut filters in the clip chain and in every strip carried Web Audio's default resonance (+1 dB at the cut), and four in a row gave 25 Hz +7.8 dB, 40 Hz +4.7 dB, a shotgun clip +2.2 dB and clipped 16-bit stems. Unused cuts now sit at exact identity (0 Hz / Nyquist) and active ones are Butterworth, like FFmpeg's.
- Loudness and stems no longer stop after 120 s with a false "Cannot connect to QCut"; a closed connection, a connect timeout and an unreachable editor each get their own message.
- Export audio defaults to 48 kHz (export dialog, native export, MP3), and an export is no longer two frames short when a clip's AAC audio ends a frame before its picture.
- Finished mix jobs are pruned past the 50-job limit; cancelling the export behind a loudness measurement ends the job instead of polling forever; a cancel that lands after the last FFmpeg step still removes the file.
- Windows launcher paths escape `%`; paths with `"` are refused.

### Verified
- On the 233.5 s, 26-track test programme: `mix loudness` reads −20.2 LUFS / −1.9 dBTP, identical to FFmpeg's ebur128 of the export; the picture lane's stem matches its source within 0.07 dB with no clipping; export with stems to an external disk completes in 349 s with no intermediate files; cancelling an export at 21% ends both FFmpeg processes and removes the temp folders and the partial output.

### Limitations
- The mixer panel's Measure shows the editor's rendering; the FFmpeg export can differ by a few tenths of an LU when the master limiter works hard. `qcut editor mix loudness` (default engine) gives the exported number.
- Exports that run in the editor window (the muxer engine) cannot be cancelled from the CLI.

## [2026.10.16.1] - 2026-10-16

### Improved
- Mixer: a new Mixer panel in the media panel and a mix button on every audio track header. Each track has a level fader, pan, output bus, mute, solo, EQ/compressor/limiter and ducking; buses can be created, renamed and removed, and a track is sent to a bus by dragging it there; the master shows live momentary, short-term and integrated loudness and can measure the whole mix as exported (integrated LUFS, loudest 3 s, true peak).
- Level and pan automation: tracks, buses and the master can follow curves over timeline time, edited from each strip's A button or from the CLI. The preview and every export engine follow them.
- Stems: "Export stems per bus (WAV)" in the export dialog and `qcut editor export start --stems` write one WAV per bus beside the export; `qcut editor mix stems` writes them into a folder.
- CLI: `qcut editor track audio-get|audio-set|audio-automation|mute|solo` and `qcut editor mix export|bus-list|bus-create|bus-set|bus-remove|bus-automation|master-set|loudness|stems`. Every setting is range-checked and read back from the editor, and `timeline export` includes each track's mix settings and the project's buses.
- Track and clip colours: audio clips, and every other clip type, show their colour label; a track can carry a default colour its clips inherit; `qcut editor track create|update --color`, `qcut editor timeline color-label` and `qcut editor timeline select --color`.
- Electron E2E suite: each spec runs against an isolated QCut instance with its own data and a chosen locale, a smoke set (`bun run test:e2e:smoke`) covers 42 specs, and the specs are type-checked with the rest of the code.

### Fixed
- Exports apply the project mix (track levels, pan, buses, master, solo and ducking) in all three engines (in-browser, FFmpeg and the native CLI export) and in standalone MP3 exports; before, only the preview did.
- A direct-copy FFmpeg export no longer drops a video clip's own audio when audio tracks or a mix are present.
- A mix that silences every track exports silence instead of falling back to the raw audio.
- Ducking in FFmpeg exports reaches exactly the set depth.
- Keyboard crop and crop reset are saved as crop edits.
- The error shown when the editor is not ready within the allowed wait no longer varies with machine load.

### Verified
- Real exports from all three engines measured with FFmpeg: music −8.0 dB, SFX through a −4 dB bus and a −2 dB master −6.0 dB, picture audio −12.0 dB and −32 dB after its level curve, ducking 11.6–11.7 dB, soloed-out tracks below −66 dB. Stems are the programme's length and line up with the mix. Measured loudness matches FFmpeg's EBU R 128 meter within 0.1 LU.

### Limitations
- Automation curves are edited as point lists in the mixer, not drawn on the timeline lanes.
- Stems leave each bus before the master, so the master's level and limiter are not in them.
- The E2E suite runs locally only; it is not part of CI yet.

## [2026.10.15.1] - 2026-10-15

### Fixed
- Native manual body shaping now participates in the same source-history replay used by export, including combinations with intelligent body shaping and paused reverse seeks. Intelligent body shaping can also recover after a cold start.
- Manual body region controls stay aligned when a clip is rotated, mirrored or scaled.
- Filter CLI render and pipeline commands preserve full Windows file IDs when comparing input and output files, so different files are not mistaken for the same source. Hard-link, symlink and overwrite protections remain in place.

### Verified
- A 1080×1920, 30 fps, six-second moving-person fixture covers original, intelligent, manual and combined body paths with scale/crop keyframes, a dissolve and reverse seeks. All 64 sampled paused-preview/pre-encode export comparisons differ by at most one RGB level with identical alpha. All four exported videos decode to 180 frames with matching presentation timestamps.

### Limitations
- Acceptance covers sampled paused previews and the native runtime integration. Continuous real-time preview consistency, independent body rendering, a separate Jianying UI comparison, multi-person tracking, occlusion recovery, long-session stability and audio synchronization remain unverified.
- Native body processing remains slow: the six-second intelligent/manual/combined exports took approximately 15.4/37.6/53.1 minutes on the test machine. Body warps can also move the surrounding background; these tests do not establish background protection or visual quality across body types and clothing.

## [2026.10.14.2] - 2026-10-14

### Improved
- Clips can change volume over time through the editor API and CLI, for example to duck music under speech. `editor timeline update-element` accepts `audio.keyframes.volumeDb`, and `batch-add` accepts the same object on new media clips. Compose manifests take `volumeKeyframes` on clips and sounds; headless renders and editable projects play the same envelope.
- `qcut compose schema` prints every compose manifest field with its type, default and meaning, plus a worked example. The `--config` help points to it, and the bundled CLI skill documents the manifest format.

### Fixed
- Muxer exports no longer start audio about 56 ms late. This covers web and iPad exports, and desktop timelines with local color or portrait edits, filter stacks, shader transitions or stabilization. The measured offset is now 0.04 ms, the same as the source. If the encoder's start-up delay cannot be measured, the export still completes with the previous offset.
- `editor navigator open` reports success only after the project has finished loading, and fails for a project that does not exist.
- Project settings changed through the CLI or API while the project is closed, such as the aspect ratio, now take effect when the project opens.
- Rejected editor API element updates report the reason instead of "Element not found". Audio settings sent through the API are checked for unknown names and wrong value types.
- Headless compose renders place stickers the way the editor does: `transform.x`/`y` set the sticker's centre, and `scale` sets its width relative to the canvas's shorter side. Stickers in existing manifests move accordingly, and stickers centred near an edge are no longer rejected as outside the canvas.

### Limitations
- Exported audio can still run up to about 30 ms past the last video frame. The latency of pitch-corrected clips is not measured, and the start-up delay measurement has only been verified on macOS.
- `compose project --target editor` still rejects manifests that contain stickers.
- A fixed manifest `volume` above 1 only applies to headless renders; use volume keyframes (up to +12 dB) to boost audio in editor projects.

## [2026.10.14.1] - 2026-10-14

### Improved
- Supported paused timeline previews now use the export compositor with the same source frame, animated transforms, crop, background and transitions. A 1080×1920, 12-second fixture combines face shape, eye adjustments and lip makeup with keyframes, crop and dissolve; 33 sampled native, independent and original paused-preview/pre-encode export Canvas pairs differ by at most one RGB level with identical alpha.
- Independent compound beauty uses four real neighboring source frames to confirm ambiguous face selection and preserves the selected identity through later makeup stages.

### Fixed
- Stop hidden DOM previews from repeating portrait work while the canvas composition preview is active; restore the existing preview fallback if canvas rendering fails.
- Isolate preview compositor settings and lifetime from exports, so previewing speed regions cannot leave stale settings in the next preview or export.
- Copy only visible frame/evidence bytes after validating dimensions and memory budgets, and retain usable source evidence when decoder errors have an empty message.
- Decode export audio from source presentation timestamps. The measured 12-second AAC fixture now retains its full duration instead of losing about 0.49 seconds.

### Limitations
- This verifies sampled paused previews and the Muxer export path. Continuous playback, true multi-person/occlusion acceptance, long-session memory and temporal flicker remain separate work. Native and independent rendering are not claimed to be algorithmically identical.
- The measured speech MP4 still has a fixed approximately 56 ms audio offset; compensation for processing-graph and AAC priming delays, and full three-mode speech acceptance, remain unfinished.

## [2026.10.13.1] - 2026-10-13

### Improved
- Independent beauty keeps its renderer and CPU model sessions ready between frames. Measured warm renders of a 541×640 portrait on Apple M4 Pro are 4.75–7.38 times faster than restarting the same engine for every frame, with identical output bytes and without reusing rendered frames.
- Independent photo and video processing supports up to 4096 pixels on the longest edge and 8,294,400 pixels total. Updated smoothing and whitening profiles support vertical portraits, including 9:16 frames.

### Fixed
- Cancelling an independent render or encountering a worker crash stops the current export, reports the failure, and allows the next request to start a fresh worker. Failed exports no longer save black frames; unrelated decoder and effect errors retain their existing retry and fallback behavior.
- Cancelled cache operations and stale preview requests no longer publish a result after a newer request takes over.

### Runtime update and limitations
- The independent engine currently requires macOS. Existing independent-engine installations require the updated external runtime with four additional model and contract files. Private models and native binaries are supplied separately.
- A non-square-pixel video case still differs from native smoothing and whitening by up to 5 RGB levels. Real-time playback, long-video stability, full-effect 4K photo acceptance, and preview/export pixel parity remain unverified.

## [2026.10.11.3] - 2026-10-11

### Improved
- Timeline clips can now process their portrait edits with the independent beauty engine. Each clip picks 原生 (Native) or 自研 (Independent) in its portrait panel, and Native stays the default. A paused preview shows the independent result while playback shows the original frame. Export processes every frame with progress and cancel, and keeps processed frames in a disk cache so a second export reuses them. The engine can be chosen and configured on a machine without the native runtime.
- Edits the independent engine cannot run are never rendered natively instead: the panel names them, the preview explains why and shows the original frame, and export stops before the first frame.
- Tighten access to the account and licensing database so that only QCut's own servers can read or change account, session, license and credit records.

### Limitations
- The independent engine takes about 3–12 s a frame, slower with more edits, and processes at up to 1280 px on the long edge, so 1080p exports are processed at 720×1280 and scaled up.
- Smoothing and whitening do not support 9:16 vertical frames yet; face shaping, acne and lip makeup do.
- The independent engine applies one set of edits to every face, so per-person settings, manual retouch and manual body edits are not supported on it.

## [2026.10.11.2] - 2026-10-10

### Fixed
- Beauty Lab native results no longer depend on what you rendered before. Each native comparison now starts from a fresh face tracker. Before, re-rendering the same photo after an edit could drift by up to 56 RGB levels in face-shaping areas, which showed up as differences against the independent engine that were not real.
- Beauty Lab's independent smoothing now matches native smoothing pixel for pixel. It brings in three upstream fixes from the standalone engine, so all 124 cases of the photo comparison matrix are within one RGB level, 95 of them identical.
- The Beauty Lab photo matrix tool now starts every case from a cold native render. It also refuses to resume older runs recorded the other way.

## [2026.10.11.1] - 2026-10-10

### Changed
- Add an end-to-end test for Beauty Lab's independent photo engine. It renders a real portrait with both engines and checks three things: zero settings leave the photo untouched, the two results match within one RGB level, and the exported comparison ZIP carries the engine's own image. Five oversized Beauty Lab test files were also split into shared fixtures and smaller files. Beauty Lab itself behaves exactly as before.

### Fixed
- A Beauty Lab research test fixture hard-linked the candidate frame to its baseline. Two tests that corrupt the candidate were therefore rejected on the baseline instead. The fixture now copies the frame, so those tests check the candidate itself.

## [2026.10.10.3] - 2026-10-10

### Changed
- Reorganize the source tree so it is easier to find your way around: the properties panel's 114 files are now grouped into audio, color, media, portrait, sticker, text, caption, Beauty Lab and settings folders; 117 Jianying and Beauty Lab files in the desktop main process moved from one flat folder into per-feature folders; and 31 files were renamed to the project's kebab-case convention. Files only moved, so features are unchanged.

### Fixed
- Give five person-cutout tests that compile native C++ code enough time to finish, so a busy CI machine no longer fails them.

## [2026.10.10.2] - 2026-10-09

### Fixed
- Include the AI Content Pipeline (AICP) binary in the published Windows, macOS and Linux installers. Installers built since AICP bundling began in February had shipped without it, so the legacy pipeline (`QCUT_NATIVE_PIPELINE=false`) and running the app with `set-key`, `check-keys` or `delete-key` reported that the binary was missing. The default AI pipeline was not affected. Each installer carries only its own platform's AICP binary, adding about 45 MB.
- Make the release build's AICP check tolerate a slow first launch of the freshly signed binary: it now allows 90 seconds, retries once only after a timeout, and fails if the binary reports a different version than the one QCut pins.
- Fix a timing-dependent search test that could fail on a busy CI machine.

## [2026.10.10.1] - 2026-10-09

### Changed
- Remove about 9,400 more lines of unused code, tests and configuration, found by checking what the production build actually loads: the old toast notification system, unused Moyin library modules, editor components that were no longer shown, duplicate re-export files and four unused pipeline helpers. None of it was reachable from the app, so features are unchanged.
- Remove the web app's duplicate database configuration and migrations (`packages/db` remains the single source), the old Next.js Docker web service with its Redis services, and 10 unused dependencies.

### Fixed
- Update the contributor guide and technical docs to describe the current desktop development flow and the single-row media panel navigation.

## [2026.10.09.1] - 2026-10-08

### Changed
- Remove about 27,000 lines of unused code and 24 unused dependencies, including abandoned editor experiments (the old Nano-edit tools, effect templates, Zip export, the WebCodecs/GIF export path and an old Remotion timeline element). None of it was reachable from the app, so features are unchanged.

### Fixed
- Fix the README's build-from-source steps, Node.js/Bun requirements and broken DeepWiki badge.
- Make a debounce test deterministic so it no longer fails intermittently on slow CI runners.

## [2026.10.08.3] - 2026-10-08

### Changed
- Remove the unused QAgent development tool (`packages/qagent`) and its scripts from the repository. It was never part of the QCut app, so installed builds are unaffected.

### Fixed
- Main-process, script and platform tests run in the Node test environment again; a Vitest 4 upgrade had silently moved them into a browser-like environment.
- Make a Beauty Lab live-candidate test robust on slow Windows CI runners.

## [2026.10.08.2] - 2026-10-08

### Fixed
- Fix Beauty Lab PNG decoding in production packages by including its required codec dependency.

### Improved
- Verify photo rendering through both native and independent engines, pixel comparison, and comparison ZIP export from the signed macOS app window.
- Add a local installer for the independent engine's external resources and a fresh Python environment, with source preservation, integrity checks, and rollback after failed installation.
- Check Python image-processing dependencies, Bun, and Swift/Metal before independent rendering. Cache successful environment probes while rechecking resource hashes and executable access on every request.

### Limitations
- Fresh installation is verified on the current Mac; installation on a different clean Mac remains unverified and still requires local developer tools. Private runtimes and models are not bundled.
- Independent/native parity remains incomplete: 19 of 124 tested photo cases exceed the 1-RGB-level comparison threshold. Production video, timeline export, and multi-face processing remain unfinished.

## [2026.10.08.1] - 2026-10-07

### Improved
- Beauty Lab can now render a photo through a separate independent engine alongside the native runtime, keep both results, compare their pixels, and export a verified comparison ZIP. Independent rendering never falls back to the native provider.
- The independent engine supports 32 numeric face controls and 28 makeup cards, with source-hash verification, cancellation, process-tree cleanup, and stale-result protection.
- Add a real-provider comparison matrix for research, with original/native/independent/difference images, parameter and hash receipts, and resumable checkpoints that re-verify saved pixels.
- Add a bounded research API for processing frame sequences with the independent engine (not yet part of timeline or video export).

### Fixed
- The signed native beauty host now resolves its libraries next to the executable instead of relying on DYLD environment variables, and rejects tampered cache entries or redirected links.
- Python bytecode is no longer written into packaged source resources when the independent worker runs.

### Limitations
- The independent engine handles one opaque still photo (max edge 1280). It matches the native result within 1 RGB level in 105 of 124 tested cases; extreme settings can still differ noticeably, so native parity is not established.
- Rendering and export from the packaged app window remain unverified.
- Private runtimes, models, and the Python environment are not bundled; the independent engine needs them provisioned externally.

## [2026.10.06.1] - 2026-10-06

### Improved
- Add a cancel button to Beauty Lab candidate verification. A cancelled or cleanly failed audit can be retried without restarting QCut, but only when its own cleanup receipt proves every task was reaped; any other failure still requires a restart.
- Classify candidate process failures (not started, cancelled, timeout, output limit, process error, exit code, signal) and record whether a forced kill was needed.
- Add a bounded video session protocol and stable, never-reused multi-face track IDs for Beauty Lab candidates, with in-order export backpressure and frame-gap-aware track retirement.
- Extend the Beauty Lab native research tools with opt-in reshape and mesh-matrix hardware diagnostics that fail closed on incomplete evidence.

### Limitations
- The live candidate backend remains development-only and is not a production timeline backend; no verification gate was loosened.
- The new live candidate interaction end-to-end test is written but has not been run.
- Small-face point consumption, 3D takeover, and independent geometry are unchanged in this release.
- Private reference models, vendor runtime binaries, and effect packages are not bundled in this release.

## [2026.10.05.1] - 2026-10-05

### Improved
- Extend the Beauty Lab native/ONNX research tools with audited makeup and render-stage consumer evidence, opt-in Extra landmark refinement heads, isolated comparison matrices, and bounded real-video A/B probes.
- Add read-only face-mesh and face-reshape diagnostics whose strict audits still reject incomplete ownership or consumption claims.

### Fixed
- Report a research filter render as failed when its final frame is suppressed, instead of returning success without an output file.
- Write a durable probe report when the Extra landmark model root is missing, and hash the same resolved root in the probe and its worker so identical models pass the provenance check.
- Let the launcher diagnostics tests run on a fresh checkout that lacks the local model directory.

### Limitations
- No user-facing app changes in this release. The live ONNX candidate remains development-only and is not a production timeline backend.
- Highlighter and freckle makeup (6 of 84 portrait/card results), small-face point consumption, minute-level video, multiple faces, and cross-platform parity remain unverified.
- Private reference models, vendor runtime binaries, and effect packages are not bundled in this release.

## [2026.10.04.2] - 2026-10-04

### Improved
- Align skin-tone controls, original-frame portrait sampling, and preview/export settings across Beauty Lab and the editor.
- Add bounded live native/ONNX comparison tools with cold-frame checks, owned-point consumption evidence, grayscale differences, and portable result exports.

### Fixed
- Validate comparison pixels, request identity, cancellation records, and dependency inventories before accepting local research results.
- Use portable catalog paths and cover Windows cross-drive rejection behavior without weakening filesystem validation.
- Bound portrait preroll decoding and handle missing tracks, invalid durations, exhausted history budgets, and late decoder results.

### Limitations
- The live ONNX candidate remains development-only and explicitly opt-in on macOS ARM64. It still relies on the native reference runtime for detection and rendering; dynamic, multi-face, makeup, and production cross-platform parity are not complete.
- Private reference models, vendor runtime binaries, and effect packages are not bundled in this release.

## [2026.10.04.1] - 2026-10-03

### Added
- Add Beauty Lab controls, local presets, original/native/candidate comparisons and portable PNG/JSON/ZIP evidence exports.
- Add bounded local face-model research tools for ONNX sampling, landmark alignment, temporal replay and native-renderer comparisons.

### Improved
- Validate Beauty Lab research records against source hashes, image integrity and candidate ownership before importing evidence.
- Reduce comparison validation overhead with exact row-level RGBA checks and a bounded PNG decode fast path.

### Fixed
- Restore timeline portrait settings after importing read-only research cases and replace stale comparison ZIPs during export.
- Isolate inherited native-probe environment settings and contain C++ exceptions at the Espresso C ABI boundary.

### Limitations
- Arbitrary-frame independent ONNX beauty processing remains unavailable. Historical research evidence requires recapture after source changes; private reference models, effect packages and vendor binaries are not bundled.

## [2026.10.01.1] - 2026-10-01

### Improved
- Complete portrait face-shape, contour, nose, eye, mouth and brow controls with per-face editing and resets.
- Align makeup categories, thumbnails and intensity controls with the Jianying reference workflow while retaining saved legacy selections.
- Verify portrait rendering, project reopening and exports on multiple real-person reference images.

### Fixed
- Commit pending makeup intensity edits to the correct category when switching tabs, including equal-intensity and per-face cases.
- Preserve partial portrait E2E reports and failure screenshots without hiding failed assertions.
- Run backend model-routing tests in Node and use platform-native makeup cache paths in cross-platform tests.

## [2026.09.29.1] - 2026-09-29

### Improved
- Keep timeline navigation responsive by coalescing hover previews, bounding visible ruler and caption work, and reducing redundant zoom updates.
- Align portrait skin controls and improve blemish-removal and jawbone processing consistency between preview and export.

### Fixed
- Preserve quarter-second ruler labels and avoid stale or blank cached preview frames.
- Retry transient Windows file locks when publishing verified FFmpeg binaries without hiding permanent failures.
- Bind portrait comparison evidence to file hashes and make export cleanup and cross-platform regression tests more reliable.

## [2026.09.12.1] - 2026-09-12

### Added
- Edit position, scale, rotation and opacity across multiple video clips, with mixed values, relative adjustments, keyframe support and one undo step per field change.
- Run `qcut edit deflicker` with the local FFmpeg backend by default. The explicit Jianying reference backend remains available. Deflicker is intended for individual shots, not across scene cuts.

### Improved
- Reduce frame-transfer overhead in the independent Metal filter host while preserving shader output.
- Verify deflicker frame counts, video/container duration and audio tails, including MKV files without video-stream duration.

### Fixed
- Prevent duplicate editor actions after StrictMode remounts, restoring single-step toolbar undo and redo.
- Protect deflicker source files against directory/case aliases and cancellation during output publication; cover directory junctions in Windows CI.

## [0.3.58] - 2026-02-09

## [0.3.57] - 2026-02-09

## [0.3.56] - 2026-02-09

## [0.3.55] - 2026-02-09

## [0.3.54] - 2026-02-08

### Added
- AI content pipeline skill with 51 models across 8 categories
- Speech-to-text transcription with ElevenLabs Scribe v2
- Project folder organization skill
- Virtual folder system for media management

### Changed
- Improved media import with symlink support
- Enhanced error handling in IPC handlers

### Fixed
- Media import error handling for unexpected symlink failures
- Path validation in list-files and ensure-structure handlers

## [0.3.52] - 2025-01-31

### Added
- Skills system with default skills bundled in resources
- FFmpeg skill for video/audio processing
- Organize-project skill for project structure management

### Changed
- Simplified execWithTimeout using promisify in AI pipeline
- Improved documentation for organize-project skill

### Fixed
- Various bug fixes and stability improvements

## [0.3.0] - 2025-01-15

### Added
- Electron desktop application
- Timeline-based video editing
- Media panel with drag-and-drop support
- FFmpeg WebAssembly integration for client-side processing
- Auto-update functionality

### Changed
- Migrated from Next.js to Vite + TanStack Router

## [0.2.0] - 2025-01-01

### Added
- Initial project structure
- Basic video playback
- Project management system

## [0.1.0] - 2024-12-15

### Added
- Initial release
- Core video editor framework
- React-based UI components

[Unreleased]: https://github.com/qcut-team/qcut/compare/v0.3.52...HEAD
[0.3.52]: https://github.com/qcut-team/qcut/compare/v0.3.0...v0.3.52
[0.3.0]: https://github.com/qcut-team/qcut/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/qcut-team/qcut/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/qcut-team/qcut/releases/tag/v0.1.0
