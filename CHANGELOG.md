# Changelog

## v1.16.0

- Select a whole month with the circle beside its name, also when the month has more photos than are on screen. With Shift, a click selects everything from the last photo you clicked. What you select stays selected when you jump to another month.
- Fill an album from its own page: Add photos opens your timeline and the folders inside your photo folder, where a whole folder, such as a trip, can be added at once. Photos already in the album are marked.
- Albums can be searched and sorted, and have a cover you choose, a place you can change, their own order, and the dates of their photos. Several photos can be taken out or added to another album at once.
- Thumbnails look after themselves: at most 2048 pixels, removed after 180 days, and together at most a twentieth of the drive (2 to 20 GB; `plainshow.thumbnails_gb` in config.php sets another limit). Larger ones from before are replaced a few at a time in the background. A size or age you set yourself is kept.
- `ops/albums-test.py` checks photos and albums on a throwaway Cloud.

## v1.15.0

- Photos work with PlainShow Photo, the photo editor that can be added to Cloud: a pen on every photo, edited photos shown as edited, and edits that appear while you make them on another device. Without the editor nothing changes.
- A right click on a photo opens a menu, several photos can be edited together, and an album has Edit album.
- RAW photos have a RAW mark, and Canon CR3 files count as photos.
- Albums work on Clouds installed since October: their tables were never made on a new install.
- Putting a very big file together can take longer than the connection waits for. The upload panel now waits for Cloud to finish instead of saying the upload failed.
- When one piece of a big upload fails, the others finish first, so trying again never sends the same piece twice.
- Big uploads also work on a Cloud without https.

## v1.14.0

- Big uploads are faster: three pieces go up at the same time, so the connection is not idle while Cloud stores each piece.
- A piece that fails because of a dropped connection or a hiccup is tried again (up to three times) instead of stopping the whole upload.

## v1.13.3

- Resuming uploads from before v1.13.0 works: WebDAV will not hand out stored pieces, so Cloud's API (`/api/web/uploads/{folder}/{piece}`) sends a hash of a piece's start and the upload panel compares it with the file.

## v1.13.2

- Resuming uploads works: the upload panel counts only the numbered pieces in an upload folder, not the `.file` entry every upload folder has, so it finds the pieces already uploaded.

## v1.13.1

- Picking up uploads from before v1.13.0 works: WebDAV does not list the uploads folder, so the upload panel asks Cloud's own API (`/api/web/uploads`) which upload folders you have.
- An empty upload folder from an earlier try no longer stops the panel from finding the pieces already uploaded.

## v1.13.0

- Big uploads carry on where they stopped: upload the same file to the same place again and only the missing pieces go up. This also picks up uploads that stopped before this version.
- The space check during an upload counts only what is still to come, so an upload that got far is not stopped by its own pieces.
- When every piece is there but there is no room to put the file together, Cloud says so; uploading the same file again later only does that last step.

## v1.12.0

- A photo folder: choose the folder your photos are in (Photos, Choose folder) and Photos shows only that folder and its subfolders; change it or show everything again at any time. The setting is kept on the server, so plainshow.se and the Cloud app on PlainShow OS always show the same photos.
- An app API for Photos (`/ocs/v2.php/apps/plainshow/api/v1/photos`, `/months`, `/settings`), used by PlainShow OS with the device password.

## v1.11.1

- The floating glass on phones bends what is behind it, and the service switcher is clear glass (kit 1.16.1).

## v1.11.0

- A new phone layout (kit 1.16): the top bar is only its buttons, floating as glass, and the tab bar is a floating glass pill; both slide away while you scroll down. The menu fits the visible screen and closes with a tap beside it, a swipe, Esc or its X.
- The menu on phones is the kit's drawer.

## v1.10.2

- The sidebar and the content move together: the sidebar grows and shrinks in its frame while the content changes size at the same speed (kit 1.15.2).

## v1.10.1

- The folded sidebar is remembered from the first moment on every site, opens at once, and shows only icons when folded; the glass costs less to draw (kit 1.15.1).

## v1.10.0

- Calmer glass: no sheen or bright rim, and the inner panels are solid again; on computers the sidebar floats and folds to a rail of icons that opens when you point at it (kit 1.15).

## v1.9.0

- Liquid glass: frames, bars, menus and buttons are clear glass with a light rim; in Chrome and Edge what is behind bends around their edges (kit 1.14).

## v1.8.0

- For the Assistant: the API can make a new calendar or task list (as the Calendar does, in one of its colours; a name you already have gives that one), and the events list can start on another day than today.

## v1.7.0

- For the dashboard's Composer: the API can list your calendars, add, change and remove events, add tasks, find files by kind and name, and share a file with someone, each as you and only with the matching permission.

## v1.6.1

- The backdrop's light is as gentle in every theme colour as in orange (kit 1.13.1).

## v1.6.0

- Cloud follows the theme colour chosen in the dashboard (kit 1.13), with Bree Serif titles and dark grey text in the light theme.

## v1.5.0

- Every address comes from the platform file (kit 1.12), so Cloud runs on any domain: the app menu, the sign-out, links to the dashboard and its API.
- The front-end tests know the texts module again.

## v1.4.2

- Page headings are a real frame with its inner panel; the main page's heading has the orange ring around the panel, as on widgets (kit 1.11.1).

## v1.4.1

- Page headings sit in a frame of their own, so they read well on any backdrop (kit 1.11).

## v1.4.0

- Dashboard widgets: the calendar widget can ask for a range of days (`from`, `days`) for its month view, and calendar and files widgets for more rows (`limit`) as their lists are scrolled.

## v1.3.2

- Background: large soft orange blobs that fade in, drift and fade out, lighting only the glyphs (kit 1.10).

## v1.3.1

- New background: embers from orange to yellow that move away from the pointer, so you can chase them (kit 1.9).

## v1.3.0

- English, Dutch and Swedish: the browser's language by default, or chosen in the account menu (the choice follows you to every PlainShow site).
- The account menu is the same in every app: Account, the app's own items, Language, Theme, Sign out.
- A new upload panel: larger, with speed and time left, every file's state, retry and cancel; make it smaller or hide it while uploads carry on.

## v1.2.0

- iPhone, iPad and Mac: Settings, Devices, Add to device installs your calendars, reminders and contacts in one step (a configuration profile with its own app password).
- Clearer device text: calendar apps use an app password, not the PlainShow password.
- PlainShow's error pages for pages that do not exist.
- Kit 1.6. AGENTS.md for developers.

<!--
 - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 - SPDX-License-Identifier: AGPL-3.0-or-later
-->
Changelog
=========

## 1.0.1

- Phone and desktop device approval now uses PlainShow Login for both login flows, with the Cloud engine still issuing and validating app passwords.
- PlainShow sign-out revokes Cloud browser sessions; direct Cloud sign-out goes through the same account session.
- Settings has shorter labels and a mobile layout that keeps controls visible. Direct `/index.php` visits return to Cloud's home page.

## 1.0.0

- PlainShow Cloud replaces the Nextcloud web interface with Files, Photos, Calendar, Tasks and Settings, using PlainShow's shared design system.
- Public links support passwords, expiry, read-only viewing, editing and upload-only folders.
- PlainShow accounts are the only sign-in method. Existing accounts, files, calendars, contacts, ordinary shares, albums and tags are preserved; devices sign in again.
- Keep WebDAV, CalDAV, CardDAV and mobile/desktop login flows. Remove unused applications and upstream update mechanisms from the frozen Nextcloud 34.0.3 engine.
- Preserve calendar timezones and imported reminders when editing events; support encoded filenames and existing file links.
- Add migration snapshots, staging browser/device checks and a fail-closed production switch with mandatory backups.

Earlier upstream history: [Nextcloud changelog](https://nextcloud.com/changelog/).
