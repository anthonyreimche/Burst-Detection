// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// Which contents of its file a photo shows. Another program can save over a
// file, and the photo's id, and often its size, stay the same.

import { api } from "./rt";
import type { CatalogPhoto, SafelightAPI } from "./safelight";

/** What Safelight 3.3.1 adds; older ones can't tell a changed file. */
interface Contents {
  contentsRevision?(photo: CatalogPhoto): string | undefined;
}
type ReadPhoto = CatalogPhoto & { fileModified?: number };

/** Names the contents a photo's stored preview was made from; undefined while
 *  the file is what was imported. An open that finds a file at another size
 *  names its new contents before it has read them and drawn their preview:
 *  `fileModified` comes with that. */
export function previewContents(photo: ReadPhoto): string | undefined {
  const catalog: SafelightAPI["catalog"] & Contents = api.catalog;
  const contents = catalog.contentsRevision?.(photo);
  return contents !== undefined && photo.fileModified === undefined ? `${contents} unread` : contents;
}
