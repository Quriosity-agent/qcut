# Font Lab private fonts

QCut can install the team's versioned TTF and OTF pack without installing Jianying. The editor and the CLI share one per-user cache. Projects store a content ID and font metadata. They do not contain the font files.

## Install from the editor

1. Install GitHub CLI and run `gh auth login --hostname github.com` with an account that can read `Quriosity-agent/qcut-fonts`. Access to QCut or the model repository alone does not grant access to the font pack.
2. Select a text clip. In its properties, open **字体实验室** beside the font selector and click **安装私有字体**. The first installation needs about 273 MB of transfer and 741 MB of temporary free space.
3. Wait for **校验通过**. The picker switches to **QCut 自有缓存**. Search for a font and click it to apply. The picker checks the glyphs in the current text before it changes the project.

Opening the picker only scans local files. It does not ask GitHub for credentials or start a download. Click **校验私有字体** to verify the installed files. Restoring a project on a second machine requires its own authorized installation or the original local fonts. The pack can coexist with other project fonts.

## Use the CLI

```sh
qcut text-lab install-fonts --json
qcut text-lab fonts --query "黑体" --limit 10 --json
```

From a source checkout, replace `qcut` with `bun run qcut`. The command `fonts` only searches QCut's private font directory. It supports family, full name, PostScript name, ID and file format. It returns sanitized metadata without local paths or font bytes. In JSON mode, read `.data.data.privatePack.cached`, `.data.data.total` and `.data.data.fonts`. The install result reports `tag`, `count` and `downloaded`. A second install verifies the local files first.

To prepare a title, select a font by its full ID. The following example uses jq in a POSIX shell. Set `FONT_ID` to the complete `sha256:…` value from a previous search. It writes only the title definition and leaves the timeline unchanged.

```sh
qcut text-lab fonts --query "${FONT_ID:?Choose a font ID}" --json |
  jq -e --arg id "$FONT_ID" '
    .data.data.fonts[] | select(.fontId == $id) |
    {
      type: "text", content: "QCut 26", startTime: 0, duration: 4,
      fontFamily: .cssFamily,
      fontAsset: {
        kind: "local-font", source: "jianying-cache",
        assetId: .fontId, cssFamily, familyName, fullName, postscriptName
      }
    }' > title.json
```

With the intended project open in QCut, add the title using `qcut editor timeline add-element --project-id "$PROJECT_ID" --data @title.json`. Keep both `fontFamily` and `fontAsset` so reopening the project restores the same file. Check that the chosen font contains the characters in the title.

Use automatic export with the project open. Visible private titles need the editor to draw the actual glyphs. When private text alone requires the renderer, QCut uses its preview canvas. Other rendering requirements, such as clip masks and speed changes, keep their existing engine selection. An explicit native-only engine or incompatible native export flags can be refused. The canvas export checks for missing fonts before encoding.

## Offline use and recovery

- Set `QCUT_FONT_OFFLINE=1` in the process environment to prohibit downloads. An intact installation works without GitHub CLI or a network connection. If verification fails, restore the files or run the installer online with authorized access.
- The directory is `PrivateAssets/JianyingFonts` under QCut user data. This defaults to `~/Library/Application Support/QCut` on macOS, `%APPDATA%\QCut` on Windows, and `$XDG_CONFIG_HOME/QCut` or `~/.config/QCut` on Linux. Set the same absolute `QCUT_USER_DATA_DIR` for the app and CLI to use another profile. Keep private files outside Git worktrees.
- If access fails, check `gh auth status --hostname github.com` and `gh repo view Quriosity-agent/qcut-fonts --json visibility`. Ask a repository administrator for read access if needed. Never paste a token into QCut, a script, a project or a bug report.
- If the file exists but a letter is missing, try another family. Some files contain individual layers of a composite typeface. The private catalog records their layer positions. This pack supplies glyphs only. Flower-text styles and animation packages have separate dependencies.

## Release maintenance

The [private inventory](https://github.com/Quriosity-agent/qcut-fonts) records the filenames, font names, hashes and layer metadata. For a new pack, publish a fresh private Release, verify its archive with the private verifier and pin the tag, name, sizes, SHA-256, file count and sorted filename digest in [private-font-pack.ts](../../electron/jianying-font/private-font-pack.ts). Never commit the ZIP, extracted fonts, credentials, private inventory or test media to QCut.

The main process checks the exact repository ID, private visibility, read permission, non-fork status, tag, upload state, size and digest. Files are checked in a staging directory before they reach the font cache. The installer keeps unrelated local fonts and removes its temporary ZIP. The renderer cannot supply a repository, download URL or destination.
