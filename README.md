# Burst Detection

Finds the bursts in your Library, the frames you shot in quick succession, and suggests which frame of each to keep. It reads the capture times Safelight already has and measures the stored previews. It never opens a RAW and never deletes anything.

## What counts as a burst

Frames from the same camera body (make, model and serial) where each one was taken within a second of the one before it, at least three in a row. A RAW and its JPEG count as one frame. Frames stamped with the same second go in file-name order. Virtual copies are left out: the master photo is the frame. If two neighbouring frames look very different, such as a quick change of scene, the burst splits there. A run of more than 120 frames is left alone, because it is more likely a time-lapse.

All of this is in **Preferences ▸ Extensions ▸ Burst Detection**: the longest gap, the fewest and most frames, and how readily a scene change splits a burst.

Safelight doesn't keep the drive mode or the camera's image number, so detection goes by capture time (including the sub-second digits when the camera writes them) and what the frames look like.

## Using it

Open the **Bursts** panel in the Library and press **Find bursts** (or Ctrl+Alt+B). It groups the whole catalogue from the EXIF alone, then measures only the frames that could be in a burst, a few at a time, so the window stays usable on a large catalogue. **Stop** cancels a scan. If photos are imported or removed afterwards, the panel says the Library has changed; find bursts again to bring it up to date.

- Each burst shows its frames, with a ★ on the suggested keeper. Click another frame to keep that one instead. ↗ opens a frame in Develop.
- **Only bursts** hides every photo that isn't in a burst. Choose **Burst** in the Library sort menu, or press **Sort by burst**, to put each burst's frames together in time order.
- Every burst frame has a small badge in the grid with its place in the burst (★ marks the keeper).
- Right-click a burst photo for **Select burst**, **Keep this frame, reject the rest of its burst** and **Stack burst behind its best frame**.
- **Keep best** flags the kept frame as a pick and the others as rejects. **Keep best of all** does it for every burst, after asking. **Undo flags** reverses the last keep, leaving any flag you have changed since. Nothing is deleted, and rejects stay in the catalogue until you remove them yourself.
- **Stack** uses Safelight's own stacks, so the grid shows the burst as its best frame alone. Open the stack to see the rest.

## How the best frame is chosen

If you've already picked a frame, that one. A rejected frame is never suggested while another remains. Otherwise the highest rated frame, if any is rated. Otherwise the sharpest frame: the variance of the Laplacian of the preview, shrunk to a fixed size so frames compare, less a penalty for blown highlights and, more lightly, crushed shadows. A frame that couldn't be measured scores zero. A tie goes to the earlier frame.

## Install and develop

```bash
npm install
npm run check    # typecheck, build, then test
```

Needs Safelight 3.2.9 (`api.library.isRawName`, which tells a RAW from its JPEG, and `api.library.captureTimeMs`, which reads when each frame was taken; thumbnail badges came in 3.2.6). Install **Developer Tools** from the Extensions store to load it from this folder; Safelight reads `dist/index.js`.

GPL-3.0-or-later.
