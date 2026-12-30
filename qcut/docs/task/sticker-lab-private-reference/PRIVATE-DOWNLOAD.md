# Sticker Lab internal gallery and click-to-download

In the desktop editor, open the sticker panel and select **内部贴纸库** below **最近**. If the gallery is locked, sign in with `gh auth login` using an account with read access and select **重试**.

This optional mode shows small thumbnails of the internal sticker library and downloads a sticker only when it is clicked. The stickers live in a private GitHub Release. This repository holds only the code and the expected digest of the index.

It does not change local imports, the three frozen remote catalogs, web mode or QCut login.

## Access

- Access follows read permission on one fixed private repository, checked through the member's own GitHub CLI sign-in. This is the same transport used for private models and fonts (`electron/model-manager/release.ts`).
- Before anything is shown, the main process confirms the repository ID, name, private visibility, non-fork status and read permission, and that the release still holds the expected index.
- The check runs every time the gallery is opened, and again for every download that needs the network. If access is gone, for example after signing out, the gallery locks and shows no thumbnails.
- The renderer never receives a token, download URL, file path, pack location or the full index. It can ask only for a category or a sticker by ID.

## How it works

1. The member opens `内部贴纸库` in the sticker sidebar.
2. QCut checks access, then loads the index from its verified cache or downloads it. The index must match the size and SHA-256 built into QCut.
3. The sidebar lists the categories in two groups, `内部参考` first and then `QCut 原创`. Each category loads its own thumbnails, at most 96×96.
4. One click downloads that sticker, verifies its SHA-256, stores it in the local cache and adds it through the existing Sticker Lab import.
5. The next click on the same sticker uses the cache and needs no network.

| Situation | Behavior |
|---|---|
| Downloading | Progress on the card; other cards stay usable |
| Failed | Short reason on the card, and a click tries again; only files that passed verification are cached |
| Offline when opening | Gallery stays locked, with a retry |
| Connection lost while it is open | Browsing and downloaded stickers still work; other stickers show an offline message |
| Signed out, no access or GitHub CLI missing | Reason shown, no thumbnails |
| Web | Mode is not available |

## Local files

The index and downloaded stickers are kept in `private-stickers` inside QCut's user data folder. Stickers are stored under their SHA-256, without names or IDs, and are verified again before every use. QCut refuses to write there if one of its folders has been replaced by a link.

Signing out locks the gallery but does not delete these files. The folder is not trimmed automatically, and it is safe to delete.

## Restrictions

- Reference stickers are internal only. They are imported with the existing metadata: `referenceOnly`, `internal-reference-only`, redistribution `prohibited`, original batch, item ID and checksum. See [internal storage authorization](./README.md) for the scope of this private backup. The existing remote registry stays frozen.
- QCut originals are imported as they are today, without reference metadata.
- Artwork, thumbnails, the index and release links must not be added to this repository, logs, test fixtures or installers. Tests use synthetic files only.

## Release format

`index-v1.json.gz` is gzipped UTF-8 JSON, `version: 1`, with `packs` and `items`. Packs are named `pack-0000.bin` onward, at most 64 MiB each, with files stored back to back. Every file has a pack number, offset, length and SHA-256.

- `reference` items have a numeric ID and the original `batchId`.
- `qcut` items have a lowercase ID, no `batchId`, and are static.
- Only `reference` items may include a `runtimePackage`. Its resources keep the order and names of the local manifest.

A click asks for the byte range that covers one sticker. If the range is ignored on the way, QCut reads that one pack, checks its digest and keeps only the sticker.

A new index needs its new size and SHA-256 in `electron/native-pipeline/stickers/release-gallery/pin.ts`.

## Verification

- The desktop integration test used the real private repository, the Electron gallery handlers, preload, desktop adapter and React components. Opening the gallery fetched only the pinned index. A rapid double click resulted in one range request and one import callback. A subsequent click used the cache.
- The live data check opened every category and validated primary and auxiliary file checksums against downloaded packs. The atlas, image sequence and alpha video passed runtime package preparation.
- Synthetic tests cover malformed indexes, invalid byte ranges, corrupt media, rejected access, cache directory links, offline reuse, and loss of permission. The Electron UI check also injected an access denial and then retried with a real authorized account.
- The desktop harness uses an isolated project stub and verifies the payload handed to the editor. Check playback and save/reopen in a complete editing project before release.
