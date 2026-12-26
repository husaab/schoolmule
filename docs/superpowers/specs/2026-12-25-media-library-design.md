# Media Library: design (Phase 1)

A shared photo and file drive for each school's staff. Brief: `docs/prompts/media-library-supabase.md` in the workspace.

## Tables (`media_library_migration.sql`, additive)

| Table | Holds |
|---|---|
| `media_library_settings` | one row per school: `enabled`, `limit_bytes`, `used_bytes`. No row = off. `used_bytes` counts originals, copies, reserved uploads and trash; a trigger on items keeps it. |
| `media_library_folders` | tree (`parent_id`), name, creator, trash fields. Unique on (school, parent, lower(name)) among live folders. |
| `media_library_items` | one file. Name, type, sizes, three storage paths, caption, date taken (wall clock + offset + source), pin, uploader, trash fields, `status` pending/ready, `client_key`. |
| `media_library_deletions` | stored objects waiting to be erased; filled by a trigger on item delete. |
| `media_library_downloads` | per school and month: estimated bytes downloaded. |

Integrity in the database: an item's folder and a folder's parent are foreign keys on (school, id), so a row can never point into another school. Nothing names Supabase. Phase 2 adds its own tables (a share per folder, a review state per item, a consent record) without changing these.

**Dates.** Date taken is stored as the photo's wall-clock time plus its UTC offset when known. Sorting and day headings use the wall clock: a photo taken at 9 a.m. on a trip stays on that day. `sorted_at` is date taken, or date added in the school's timezone.

## Upload

1. The device reads the date and size, makes the screen copy (2048 px) and thumbnail (400 px) as JPEG, then `POST /items` with a `clientKey` it made up. The server locks the school's settings row, checks the limit, inserts a `pending` row (which reserves the space) and answers one upload ticket per object. Paths are `<item id>/<random id>.<ext>`.
2. The device sends each object straight to storage. Overwriting is off.
3. `POST /items/:id/finish`: the server reads each object's size and first 4 KB. The original must match exactly or the item is removed. A bad or missing copy only means "no preview".

The same `clientKey` always gets the same item back: retrying never uploads twice, and parts already stored are skipped. Pending rows go after 48 hours.

Web: resumable (TUS) uploads, queue in a store that outlives page changes. App: picked files are copied to the app's own folder and the queue is saved, so it survives a restart; each object is one background PUT.

## Reading

- Lists: 100 items a page, keyset cursor, pinned first, thumbnails only.
- Links: a thumbnail's (and screen copy's) signed link is stored on the row, valid one hour and reused until half is left (it was 3 days before sharing). The same address means the browser and CDN cache hits. Trade-off: someone who loses access could use a link they already have until it expires.
- Originals: a new 10-minute link each time, only for Download.
- Every link handed out adds to the month's estimate (a thumbnail once per person per link).

## API (`/api/media-library`, mounted before the school-year middleware)

`GET /status` (every staff member) · `GET /folders` · `POST /folders` · `PATCH /folders/:id` · `GET /items` · `GET /people` · `POST /items` · `POST /items/:id/finish` · `DELETE /items/:id/upload` · `POST /items/:id/preview` and `/preview/finish` · `PATCH /items/:id` · `GET /items/:id/link` · `POST /links` · `POST /duplicates` · `POST /actions` (move, pin, unpin, trash, restore, erase) · `GET /trash` · `DELETE /trash`. Owner: `PATCH /api/observe/schools/:code/media-library`.

## Rules

- Everything needs `media` and the school's switch on; otherwise 403 / 404 `MEDIA_LIBRARY_OFF`. Every query is keyed on the caller's school; another school's id is a 404.
- Own items: anything. Others' items: `media.manage`. A batch is all or nothing.
- Folder rename, move, delete: `media.manage`, or its creator while everything inside is theirs.
- Folder changes take one lock per school, so two moves can't make a loop.
- Trash: a folder goes with everything in it and comes back the same way. If the old place is gone, it returns to the top level; a taken name gets " (2)". Erased after 30 days.
- Staff without `media.manage` see in the trash only what they added or deleted.

## Screens

Web `/media-library`: breadcrumb, folders, grid with day headings, toolbar (search, sort, filters, New folder, Upload), selection bar, details in dialogs, trash as a view of the same page, upload tray at the bottom. App: the same in native screens under `app/(staff)/media-library.tsx`.

## Not in this version

Previews of Office files and PDFs in the grid. (Videos came on 2026-12-26, below.)

## The Drive experience (2026-12-25, second round)

From `docs/prompts/media-library-drive-experience.md`.

- **Select all is a place, not a list.** `GET /selection?all=1&…` counts what a folder, search or view holds and returns `asOf`. The action sends the same place back with `asOf` and the few things taken out again. The server works out the ids once, under locks, at the start: a photo added a second later isn't in it.
- **A part that isn't allowed doesn't stop the rest.** The answer says how many were left and why. Only when nothing could be done is it an error.
- **Undo** is a row per change (`media_library_changes`) with what moved and from where. It puts back only what is still where the change left it.
- **No drag library.** `@dnd-kit/core` was considered. It needs every draggable and target mounted and measured when the drag starts; here only the rows on screen exist, tree folders open mid-drag, and a box has to begin with the same press. One small pointer state machine does all three, with the positions worked out by arithmetic.
- **The list keeps its full height** from the first page: the server sends how many files stand under each day (`outline`), and what isn't loaded is a grey box.
- **Touch**: press and hold, then run a finger over photos. Everything else is in the bar at the bottom and the three-dot menu.

## Sharing (2026-12-26)

From `docs/prompts/media-library-sharing-and-videos.md`. Until then everyone with `media` saw every folder; now people see what they own and what is shared with them.

- **One module decides** (`services/media/access.js`). It reads the school's folders and the person's shares once per request, works out the level of every folder down the tree, and hands out both SQL conditions and in-memory answers, so a list and a bulk action can't disagree.
- **Owning**: whoever added a file or made a folder. The owner of a folder can manage what others put in it. Files a person added to someone else's folder stay theirs, and still show under their own files if that folder is no longer shared with them.
- **Top-level names** are unique per person, not per school: two teachers may both have "Class photos", and neither learns of the other's.
- **A link is not a password.** It names a folder or file, and the server decides. Opening an "any staff member" link writes a share, so the office sees who has it and can take it away one by one; turning the link off takes away everyone who came by it.
- **Status by polling, not push**: a small request each minute from the sidebar, only where the school has a library.
- **Undo and Trash** follow the same rules as of the moment they are used: an Undo doesn't bring back access that was taken away since.

## Videos (2026-12-26)

- **A copy that plays everywhere.** iPhones record HEVC, which many browsers can't play. The original is never touched; a worker makes an H.264/AAC MP4 (at most 1080p, upright, no location) and a still.
- **A worker of its own.** Converting takes a lot of processor time and disk, so it runs as a separate Railway service, one video at a time, never beside the API. Jobs are rows (`media_library_jobs`): a run that dies is picked up again, three tries, then "couldn't be made ready" with Try again.
- **In the app the player is a web view** around one `<video>`. It needs no native module, so it came with an over-the-air update.
- **Large uploads** go in 6 MB pieces that can be picked up again, on the web (tus-js-client) and in the app (`platform/mediaPieces.ts`, which writes the upload's address down so a closed app goes on).

## Sharing with families (2026-12-26)

- **Tables** (`media_library_families_migration.sql`, additive): `media_library_albums` (one per folder: title, message, cover, who it is for, school year, shared and stopped times) and `media_library_album_items` (shown, waiting or hidden, per file). `family_path` on a file is the copy families download.
- **Why a list of items** and not "whatever is in the folder": a photo added in a hurry must never reach families by itself. The list also makes hiding one photo possible without deleting it.
- **Staff API** (`/api/media-library/albums`, `media.manage`, 404 while the school's switch is off): audience, count families, look, items, share, edit, review, tell, stop. "Approve all" sends `asOf`, so a photo added while someone reviews still waits.
- **Parent API** (`/api/parent-portal/albums`): albums, one album a page at a time, and a link for one item (`view` or `download`). Everything not for them is the same 404.
- **HEIC**: Windows and many Android phones can't open it, so families download a JPEG. Quality 92 measured 0.995 SSIM against the original at about twice its size; 95 gained 0.001.
- **Stopping** ends access on the server at once. A link already handed out works until it expires: up to an hour for a picture on screen, ten minutes for a download, and longer than the film for a video.
- **Downloads count** in `media_library_downloads.family_bytes`, shown in Observe → Schools. An Observe alert goes out when the month's estimate passes 70% of the allowance.
