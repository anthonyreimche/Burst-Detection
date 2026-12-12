// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// The Library panel: find bursts, then see each one with the suggested frame
// marked, choose another, and select, flag or stack it.

import type { MouseEvent } from "react";
import type { Burst } from "./engine";
import type { KeeperReason } from "./keeper";
import { effectiveKeeper, suggestion } from "./model";
import { React, api } from "./rt";
import type { CatalogPhoto } from "./safelight";
import type { Session } from "./session";

const PAGE = 40;

export function burstTime(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19).replace("T", " ");
}

export function burstSpan(burst: Burst): string {
  return `${((burst.endMs - burst.startMs) / 1000).toFixed(1)}\u00a0s`;
}

const SUGGESTED: Record<KeeperReason, string> = {
  pick: "Suggested keeper: the frame you flagged pick",
  rating: "Suggested keeper: your highest rated frame",
  score: "Suggested keeper: the sharpest, best exposed frame",
};

interface TileProps {
  session: Session;
  burst: Burst;
  frameId: string;
  photo: CatalogPhoto;
  isKeeper: boolean;
  /** What decided the suggestion; null when the keeper is the person's own choice. */
  reason: KeeperReason | null;
}

function Tile({ session, burst, frameId, photo, isKeeper, reason }: TileProps) {
  const { Thumbnail } = api.components;
  const t = api.i18n.useT();
  const title = isKeeper ? `${photo.filename}\n${t(reason ? SUGGESTED[reason] : "Your choice of keeper")}` : `${photo.filename}\n${t("Click to keep this frame instead")}`;
  // A double-click opens the frame. Its first click has already chosen the
  // frame, so its second puts back the choice from before.
  const before = React.useRef<string | undefined>(undefined);
  const onClick = (_id: string, e: MouseEvent) => {
    if (e.detail >= 2) {
      session.choose(burst, before.current);
      return;
    }
    before.current = session.choiceOf(burst);
    session.choose(burst, frameId);
  };
  return (
    <div title={title}>
      <Thumbnail photo={photo} size={64} selected={isKeeper} active={isKeeper} onClick={onClick} onDoubleClick={(id) => session.openInDevelop(id)} />
    </div>
  );
}

function BurstCard({ session, burst, photos }: { session: Session; burst: Burst; photos: ReadonlyMap<string, CatalogPhoto> }) {
  const { Card, Badge, Button, Row, Stack, Text } = api.ui;
  const t = api.i18n.useT();
  const keeperId = session.store((state) => effectiveKeeper(burst, state.choices));
  const chosen = session.store((state) => state.choices[burst.id] === keeperId);
  const reason = chosen ? null : suggestion(burst, (id) => photos.get(id)).reason;
  return (
    <Card>
      <Stack gap={6}>
        <Row gap={6} align="center">
          <Badge>{t("{count} frames", { count: burst.frames.length })}</Badge>
          <Text tone="secondary" truncate title={t("{time}, over {span}", { time: burstTime(burst.startMs), span: burstSpan(burst) })}>
            {burstTime(burst.startMs).slice(5)} · {burstSpan(burst)}
          </Text>
        </Row>
        <Row wrap gap={5}>
          <Button size="sm" variant="ghost" title={t("Select every frame of this burst in the grid")} onClick={() => session.select(burst)}>
            {t("Select")}
          </Button>
          <Button size="sm" variant="ghost" title={t("Flag the kept frame as a pick and the others as rejects. Nothing is deleted.")} onClick={() => void session.keep(burst)}>
            {t("Keep best")}
          </Button>
          <Button size="sm" variant="ghost" title={t("Show the burst as one stack in the grid, covered by the kept frame")} onClick={() => void session.stack(burst)}>
            {t("Stack")}
          </Button>
        </Row>
        <div role="listbox" aria-label={t("Frames of this burst")}>
          <Row wrap gap={5}>
            {burst.frames.map((frame) => {
              const photo = photos.get(frame.id);
              return photo ? <Tile key={frame.id} session={session} burst={burst} frameId={frame.id} photo={photo} isKeeper={frame.id === keeperId} reason={reason} /> : null;
            })}
          </Row>
        </div>
      </Stack>
    </Card>
  );
}

// A scan reports progress many times a second; only these controls read it, so
// the burst cards and their thumbnails don't render again on every tick.
function ScanControls({ session }: { session: Session }) {
  const { Button, ProgressBar, Text } = api.ui;
  const t = api.i18n.useT();
  const busy = session.store((state) => state.busy);
  const progress = session.store((state) => state.progress);
  const status = session.store((state) => state.status);
  const scannedAt = session.store((state) => state.scannedAt);
  const stale = session.store((state) => state.stale);
  return (
    <>
      <Button variant="primary" full disabled={busy} title={t("Group frames shot in quick succession, from the capture times already in your Library")} onClick={() => void session.scan()}>
        {busy
          ? progress && progress.total > 0
            ? t("Measuring {done}/{total}…", { done: progress.done, total: progress.total })
            : t("Reading capture times…")
          : scannedAt
            ? t("Find bursts again")
            : t("Find bursts")}
      </Button>
      {busy ? (
        <Button size="sm" title={t("Stop the scan and keep nothing from it")} onClick={() => session.stop()}>
          {t("Stop")}
        </Button>
      ) : null}
      {busy ? <ProgressBar value={progress && progress.total > 0 ? progress.done / progress.total : 0} indeterminate={!progress || progress.total === 0} label={t("Finding bursts")} /> : null}
      {status ? (
        <Text tone="secondary" role="status" selectable>
          {t(status.key, status.values)}
        </Text>
      ) : null}
      {stale && !busy ? (
        <Text tone="secondary" selectable>
          {t("The Library has changed since this scan.")}
        </Text>
      ) : null}
    </>
  );
}

export function BurstPanel({ session }: { session: Session }) {
  const { Button, Row, Stack } = api.ui;
  const t = api.i18n.useT();
  const bursts = session.store((state) => state.bursts);
  const onlyBursts = session.store((state) => state.onlyBursts);
  const canUndo = session.store((state) => state.canUndo);
  const photos = api.stores.useCatalogStore((state) => state.photos);
  const byId = React.useMemo(() => new Map(photos.map((p) => [p.id, p])), [photos]);
  const [shown, setShown] = React.useState(PAGE);
  const live = React.useMemo(() => bursts.filter((b) => b.frames.every((f) => byId.has(f.id))), [bursts, byId]);
  const cards = React.useMemo(() => live.slice(0, shown).map((burst) => <BurstCard key={burst.id} session={session} burst={burst} photos={byId} />), [live, shown, byId, session]);

  return (
    <Stack gap={8} style={{ padding: 12 }}>
      <ScanControls session={session} />
      {live.length > 0 || onlyBursts ? (
        <Row wrap gap={5}>
          <Button size="sm" active={onlyBursts} aria-pressed={onlyBursts} title={t("Hide every photo that is not in a burst")} onClick={() => session.setOnlyBursts(!onlyBursts)}>
            {t("Only bursts")}
          </Button>
          <Button size="sm" title={t("Sort the grid by time with each burst's frames together")} onClick={() => session.sortByBurst()}>
            {t("Sort by burst")}
          </Button>
          <Button size="sm" title={t("Flag the kept frame of every burst as a pick and the rest as rejects. Nothing is deleted.")} onClick={() => void session.keepAll()}>
            {t("Keep best of all")}
          </Button>
          <Button size="sm" disabled={!canUndo} title={t("Put back the flags these buttons changed")} onClick={() => void session.undo()}>
            {t("Undo flags")}
          </Button>
        </Row>
      ) : null}
      {cards}
      {live.length > shown ? (
        <Button size="sm" onClick={() => setShown(shown + PAGE)}>
          {t("Show more ({count} left)", { count: live.length - shown })}
        </Button>
      ) : null}
    </Stack>
  );
}
