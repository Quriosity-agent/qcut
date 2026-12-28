# Control AI Studio from QCut Desktop

Use a matching desktop and QCut CLI build. Start the built desktop with
`bun run electron` from the `qcut/` package. In a second terminal in the same
directory, these examples use the built CLI without replacing an installed one:

```sh
studio() { node dist/electron/native-pipeline/cli/cli.js studio "$@"; }
studio open
studio current --json
```

Sign in to AI Studio and open the intended Web canvas. To navigate directly,
use `studio open --cloud-project-id "$CLOUD_ID"` with a Web project UUID.
Wait for `current` to report `visible: true`, `status: ready`, `page: canvas`
and the expected `cloudProjectId`. Leaving Studio clears the active canvas
for CLI operations. Opening Studio without an ID resumes the previous page.

Node, run and import commands use the separate **wzrd** CLI from
`~/.wzrd/bin` or PATH. Use `wzrd login` with the intended account. The CLI
does not use Electron cookies. It must have access to the same cloud project.
Requests target the visible canvas at command start, never the CLI working
directory. For scripts, pass `--cloud-project-id` to reject a different canvas.

## Inspect and edit

```sh
studio node list --json
studio node get --node "$NODE_ID" --json
```

The following commands **write to the cloud graph** but do not start
generation. Use IDs from the list or a unique node label. Check that the
source and destination have compatible ports before connecting them.

```sh
studio node create --kind Image --label "Shot 1" --prompt "A quiet pier at dawn" --cloud-project-id "$CLOUD_ID"
studio node update --node "Shot 1" --prompt "A quiet pier in morning fog" --cloud-project-id "$CLOUD_ID"
studio node connect --from "Shot 1" --to "$VIDEO_NODE_ID" --cloud-project-id "$CLOUD_ID"
```

Use `--params` with a JSON object for additional settings. Explicit `--prompt`
and `--model` take precedence. Confirm the saved graph with `studio node list`;
these operations do not automate clicks or edit unsaved browser state.

## Preview and import

```sh
studio run --node "$NODE_ID" --dry-run --json
studio import --node "$NODE_ID" --index 1 --project-id "$LOCAL_ID" --cloud-project-id "$CLOUD_ID"
```

`run` defaults to a cost preview. Review upstream work, too: a single target
can require generation of missing inputs. To **submit a potentially billable
run**, omit `--dry-run` and supply all three flags: `--confirm`,
`--cloud-project-id "$CLOUD_ID"`, and `--request-id "$REQUEST_ID"`. Use a
unique request ID (8-128 letters, digits, periods, underscores, colons or
hyphens); reuse it only to retry the same submission.

`import` downloads one existing result (1-based index, default 1), opens
the local QCut project and copies the file into its media library. It does
not add a timeline clip. Reopen Studio before the next canvas operation.
Use `--project-id` only for the local destination, not the cloud UUID.

## Link a canvas to a local media library

Open the **local** project in QCut. In **Media**, choose the cloud download
button next to the folder refresh button, select a recent canvas or paste its
UUID, then **Link and sync**. The cloud button also shows progress, last
import counts, a folder shortcut, an auto-sync switch and **Unlink**.

This workflow uses the signed-in `wzrd` CLI (`wzrd project sync --help`).
It does not need an open AI Studio tab or browser cookies. Unlike the
single-node commands above, it never navigates the editor. With the local
project open, an agent can use:

```sh
wzrd project list --json
studio sync bind --project-id "$LOCAL_ID" --cloud-project-id "$CLOUD_ID" --wait-ready --json
studio sync status --project-id "$LOCAL_ID" --json
studio sync pause --project-id "$LOCAL_ID" --json
studio sync now --project-id "$LOCAL_ID" --wait-ready --json
studio sync resume --project-id "$LOCAL_ID" --json
studio sync unbind --project-id "$LOCAL_ID" --cloud-project-id "$CLOUD_ID" --json
```

- One cloud canvas per local project, stored in this QCut profile. A different
  binding requires an explicit unlink first. Pass `--cloud-project-id` on
  subsequent actions to reject a different canvas.
- Binding starts a pull, then checks again 60 seconds after each pass while
  the project stays open. Leaving the project cancels work. Reopening resumes
  automatic sync unless paused. **Sync now** also verifies saved mirror files
  and works while paused. It does not enable automatic sync. During a running
  download, `now` queues one verification and returns its new `syncId`.
  Subsequent `now` calls join that verification.
- Commands normally return immediately. With `--wait-ready`, bind, resume,
  now and status wait for that pass (default 300 seconds, `--timeout` up to
  1800). A timeout stops waiting, not the download. Check status before
  retrying. An incomplete or superseded pass is not successful.
- Inspect `status`, `autoSync`, `syncId`, `lastSync`, `downloaded`, `imported`,
  `media`, `sidecars` and `issues`. A partial pass keeps usable results and
  retries on the next pull. For `login`, `install` or `access`, check the
  local Web CLI version, sign-in and canvas access.
- The returned `directory` is the mirror under
  `Documents/QCut/Projects/<local-id>/ai-studio/<cloud-uuid>/`. Open
  `index.html` to find originals, generated outputs, subtitles and documents.
  The graph and inventory are `canvas.json` and `manifest.json`. The media
  library gets independent copies of images, videos and audio in `media/`.
  Copies may require additional disk space. Subtitles and documents stay in
  the mirror. No generation, cloud edits or timeline changes are made.
- Unlinking and pausing preserve downloaded files and existing edits. This
  is a one-way import, not a deletion mirror.

### Verify with an existing canvas

After building Electron and the desktop renderer, set
`QCUT_STUDIO_SYNC_TEST_CANVAS` to a small, accessible cloud UUID with
completed media and run `bunx playwright test ai-studio-sync.e2e.ts`.
The opt-in test uses an isolated profile and temporary Documents folder.
It checks the UI, CLI, a timer-driven repair of one missing local copy,
reload, rebind, deduplication and the untouched timeline.
