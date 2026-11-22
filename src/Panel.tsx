// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// The Library panel: find bursts, then see each one with the suggested frame
// marked, choose another, and select, flag or stack it.

import type { CSSProperties } from "react";
import type { Burst } from "./engine";
import { effectiveKeeper } from "./model";
import { React, api } from "./rt";
import type { CatalogPhoto } from "./safelight";
import type { Session } from "./session";

const PAGE = 40;

export function burstTime(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19).replace("T", " ");
}

export function burstSpan(burst: Burst): string {
  return `${((burst.endMs - burst.startMs) / 1000).toFixed(1)} s`;
}

function styles(t: typeof api.ui.tokens) {
  const tile: CSSProperties = { position: "relative", width: 64, height: 64, borderRadius: 3, overflow: "hidden", background: t.surface3, cursor: "pointer", border: "2px solid transparent", padding: 0, display: "block" };
  return {
    root: { display: "flex", flexDirection: "column", gap: 8, padding: 10, fontSize: 11, color: t.textPrimary } satisfies CSSProperties,
    row: { display: "flex", flexWrap: "wrap", gap: 5 } satisfies CSSProperties,
    status: { color: t.textSecondary, lineHeight: 1.4 } satisfies CSSProperties,
    cardHead: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" } satisfies CSSProperties,
    cardMeta: { color: t.textSecondary, flex: 1 } satisfies CSSProperties,
    strip: { display: "flex", flexWrap: "wrap", gap: 5, marginTop: 6 } satisfies CSSProperties,
    tile,
    tileKeeper: { ...tile, borderColor: t.accent } satisfies CSSProperties,
    img: { width: "100%", height: "100%", objectFit: "cover", display: "block" } satisfies CSSProperties,
    keeperTag: { position: "absolute", top: 2, left: 2, background: t.accent, color: t.white, fontSize: 9, fontWeight: 700, lineHeight: 1, padding: "2px 4px", borderRadius: 3 } satisfies CSSProperties,
    open: { position: "absolute", top: 2, right: 2, background: "rgba(0, 0, 0, 0.55)", color: t.white, border: "none", borderRadius: 3, fontSize: 10, lineHeight: 1, padding: "2px 4px", cursor: "pointer" } satisfies CSSProperties,
    rejectDot: { position: "absolute", bottom: 3, right: 3, width: 8, height: 8, borderRadius: "50%", background: t.labelRed } satisfies CSSProperties,
  };
}

interface TileProps {
  session: Session;
  burst: Burst;
  frameId: string;
  photo: CatalogPhoto;
  isKeeper: boolean;
  suggested: boolean;
  position: number;
  s: ReturnType<typeof styles>;
}

function Tile({ session, burst, frameId, photo, isKeeper, suggested, position, s }: TileProps) {
  const hasPreview = photo.thumbnailUrl !== null;
  React.useEffect(() => {
    if (!hasPreview) api.catalog.requestThumbnail(photo.id);
  }, [photo.id, hasPreview]);

  const title = isKeeper
    ? `${photo.filename}\n${suggested ? "Suggested keeper: the sharpest, best exposed frame" : "Your choice of keeper"}`
    : `${photo.filename}\nClick to keep this frame instead`;
  return (
    <button type="button" style={isKeeper ? s.tileKeeper : s.tile} title={title} aria-label={`Frame ${position}, ${photo.filename}`} aria-pressed={isKeeper} onClick={() => session.choose(burst, frameId)}>
      {photo.thumbnailUrl ? <img src={photo.thumbnailUrl} alt="" draggable={false} style={s.img} /> : null}
      {isKeeper ? <span style={s.keeperTag}>★</span> : null}
      {photo.flag === "reject" ? <span style={s.rejectDot} /> : null}
      <span
        role="button"
        style={s.open}
        title="Open in Develop"
        onClick={(e) => {
          e.stopPropagation();
          session.openInDevelop(photo.id);
        }}
      >
        ↗
      </span>
    </button>
  );
}

function BurstCard({ session, burst, photos, s }: { session: Session; burst: Burst; photos: ReadonlyMap<string, CatalogPhoto>; s: ReturnType<typeof styles> }) {
  const { Card, Badge, Button } = api.ui;
  const keeperId = session.store((state) => effectiveKeeper(burst, state.choices));
  return (
    <Card>
      <div style={s.cardHead}>
        <Badge>{burst.frames.length} frames</Badge>
        <span style={s.cardMeta} title={`${burstTime(burst.startMs)}, over ${burstSpan(burst)}`}>
          {burstTime(burst.startMs).slice(5)} · {burstSpan(burst)}
        </span>
        <Button size="sm" variant="ghost" title="Select every frame of this burst in the grid" onClick={() => session.select(burst)}>
          Select
        </Button>
        <Button size="sm" variant="ghost" title="Flag the kept frame as a pick and the others as rejects. Nothing is deleted." onClick={() => void session.keep(burst)}>
          Keep best
        </Button>
        <Button size="sm" variant="ghost" title="Show the burst as one stack in the grid, covered by the kept frame" onClick={() => void session.stack(burst)}>
          Stack
        </Button>
      </div>
      <div style={s.strip}>
        {burst.frames.map((frame, i) => {
          const photo = photos.get(frame.id);
          return photo ? <Tile key={frame.id} session={session} burst={burst} frameId={frame.id} photo={photo} isKeeper={frame.id === keeperId} suggested={keeperId === burst.keeperId} position={i + 1} s={s} /> : null;
        })}
      </div>
    </Card>
  );
}

export function BurstPanel({ session }: { session: Session }) {
  const { Button, ProgressBar } = api.ui;
  const s = React.useMemo(() => styles(api.ui.tokens), []);
  const { busy, progress, status, scannedAt, bursts, onlyBursts, canUndo, stale } = session.store();
  const photos = api.stores.useCatalogStore((state) => state.photos);
  const byId = React.useMemo(() => new Map(photos.map((p) => [p.id, p])), [photos]);
  const [shown, setShown] = React.useState(PAGE);
  const live = React.useMemo(() => bursts.filter((b) => b.frames.every((f) => byId.has(f.id))), [bursts, byId]);

  return (
    <div style={s.root}>
      <Button variant="primary" full disabled={busy} title="Group frames shot in quick succession, from the capture times already in your Library" onClick={() => void session.scan()}>
        {busy ? (progress && progress.total > 0 ? `Measuring ${progress.done}/${progress.total}…` : "Reading capture times…") : scannedAt ? "Find bursts again" : "Find bursts"}
      </Button>
      {busy ? (
        <Button size="sm" title="Stop the scan and keep nothing from it" onClick={() => session.stop()}>
          Stop
        </Button>
      ) : null}
      {busy ? <ProgressBar value={progress && progress.total > 0 ? progress.done / progress.total : 0} indeterminate={!progress || progress.total === 0} label="Finding bursts" /> : null}
      {status ? <div style={s.status}>{status}</div> : null}
      {stale && !busy ? <div style={s.status}>The Library has changed since this scan.</div> : null}
      {live.length > 0 || onlyBursts ? (
        <div style={s.row}>
          <Button size="sm" active={onlyBursts} title="Hide every photo that is not in a burst" onClick={() => session.setOnlyBursts(!onlyBursts)}>
            Only bursts
          </Button>
          <Button size="sm" title="Sort the grid by time with each burst's frames together" onClick={() => session.sortByBurst()}>
            Sort by burst
          </Button>
          <Button size="sm" title="Flag the kept frame of every burst as a pick and the rest as rejects. Nothing is deleted." onClick={() => void session.keepAll()}>
            Keep best of all
          </Button>
          <Button size="sm" disabled={!canUndo} title="Put back the flags these buttons changed" onClick={() => void session.undo()}>
            Undo flags
          </Button>
        </div>
      ) : null}
      {live.slice(0, shown).map((burst) => (
        <BurstCard key={burst.id} session={session} burst={burst} photos={byId} s={s} />
      ))}
      {live.length > shown ? (
        <Button size="sm" onClick={() => setShown(shown + PAGE)}>
          Show more ({live.length - shown} left)
        </Button>
      ) : null}
    </div>
  );
}
