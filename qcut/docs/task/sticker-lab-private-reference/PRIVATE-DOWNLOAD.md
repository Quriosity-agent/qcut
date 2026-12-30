# Sticker Lab internal gallery and click-to-download

**Status: planned.** Nothing on this page has shipped until the acceptance list below is checked off.

An optional desktop mode for authorized internal members. It shows small thumbnails of the internal sticker library and downloads a sticker only when it is clicked. The stickers live in a private GitHub Release. This repository holds only the code and the expected digest of the index.

It does not change local imports, the three frozen remote catalogs, web mode or QCut login.

## Access

- Access follows read permission on one fixed private repository, checked through the member's own GitHub CLI sign-in. This is the same transport used for private models and fonts (`electron/model-manager/release.ts`).
- Before anything is shown, the main process confirms the repository ID, name, private visibility, non-fork status and read permission, and that the release still holds the expected index.
- The check runs before each network download and before opening the gallery.
- The renderer never receives a token, URL, file path, pack location or the full index. It can ask only for a category or a sticker by ID.

## How it works (planned)

1. The member opens `内部贴纸库` in the sticker sidebar.
2. QCut checks access, then loads the index from its verified cache or downloads it. The index must match the size and SHA-256 built into QCut.
3. The sidebar lists categories. Each category loads its own thumbnails, at most 96×96.
4. One click downloads that sticker, verifies its SHA-256, stores it in the local cache and adds it to the timeline through the existing Sticker Lab import.
5. The next click on the same sticker uses the cache and needs no network.

| Situation | Behavior |
|---|---|
| Downloading | Progress on the card; other cards stay usable |
| Failed | Short reason and a retry on the card; nothing partial is kept |
| Offline at start | Gallery stays locked, with a retry |
| Connection lost later | Browsing and downloaded stickers still work; other stickers show an offline message |
| No access, signed out or GitHub CLI missing | Reason shown, no thumbnails |
| Web | Mode is not available |

## Restrictions

- Reference stickers are internal only. They are imported with the existing metadata: `referenceOnly`, `internal-reference-only`, redistribution `prohibited`, original batch, item ID and checksum. The authorized private release is a narrow exception to the local-only storage rule in [README](./README.md). The frozen catalog and redistribution rules still apply.
- QCut originals are imported as they are today, without reference metadata.
- Artwork, thumbnails, the index and release links must not be added to this repository, logs, test fixtures or installers. Tests use synthetic files only.

## Release format

`index-v1.json.gz` is gzipped UTF-8 JSON, `version: 1`, with `packs` and `items`. Packs are named `pack-0000.bin` onward, at most 64 MiB each, with files stored back to back. Every file has a pack number, offset, length and SHA-256.

- `reference` items have a numeric ID and the original `batchId`.
- `qcut` items have a lowercase ID, no `batchId`, and are static.
- Only `reference` items may include a `runtimePackage`. Its resources keep the order and names of the local manifest.

A new index needs a new size and SHA-256 in QCut. Until both are set, the mode is hidden.

## Acceptance (planned)

- [ ] With access, the gallery opens and shows thumbnails; no sticker file is downloaded before a click.
- [ ] One click adds the sticker once, with progress, and the second use works without a network.
- [ ] A reference imported here has the same restriction metadata as the same local reference.
- [ ] A reference with a runtime package plays after import.
- [ ] No access, signed out, GitHub CLI missing and offline each show their own message and no thumbnails.
- [ ] A changed index, pack or sticker is refused and leaves no file behind.
- [ ] Logs contain no catalog content. Renderer messages contain no credential, download URL, filesystem path or full index.
- [ ] Local references, remote catalogs, other sticker lists and web mode behave as before.
