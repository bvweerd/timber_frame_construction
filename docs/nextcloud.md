# Nextcloud

The app inside your own Nextcloud. Every plan is a file `<name>.timberframe.json` in the folder *Timber frame*, saved a few seconds after
each change. 
## Install

For Nextcloud 35 with PHP 8.3 or later, on a server where you may add apps.

1. Get `timber_frame_construction.tar.gz`: `npm run nextcloud` makes it in `dist/`.
2. Unpack it in the folder for apps, as the user of the web server:
   ```sh
   cd /var/www/nextcloud/apps        # or custom_apps
   sudo -u www-data tar xzf /path/to/timber_frame_construction.tar.gz
   sudo -u www-data php ../occ app:enable timber_frame_construction
   ```
   In Docker (official image): `docker cp timber_frame_construction.tar.gz <container>:/tmp/`, then
   `docker exec -u www-data <container> sh -c 'cd custom_apps && tar xzf /tmp/timber_frame_construction.tar.gz && php ../occ app:enable timber_frame_construction'`.
3. *Timber frame* is in the menu of apps. For some people only: *Apps* → the app → *Limit to groups*.

**Update**: remove the folder `timber_frame_construction`, unpack the new one and run `php occ upgrade` in the same way (without it
Nextcloud shows its update page). The plans are in Files, not in that folder.
**Remove**: `occ app:remove timber_frame_construction`; the plans stay in Files.

An existing plan comes along with *Open* and a file saved on the public site.

## How it works

- **Files**: the app finds every `*.timberframe.json`, wherever it is moved, also what others share. It follows a file by its number. The
  file takes the name of the plan, until it is renamed in Files.
- **Nothing is overwritten.** A write names the version it replaces (`If-Match`); the server refuses it when the file has changed.
  Then the user chooses: open the other one and keep mine beside it, or go on with mine as a new file.
- Every half minute it looks for a newer version, and takes it over when nothing was changed here.
- **Without a network** work goes on in the browser and is saved later. Logging out of Nextcloud empties the browser's storage, so
  wait for *Saved* first.
- **Variants** are files beside each other. *Delete* in the Compare tab takes a variant off the list of this browser; its file stays.
- The house one starts with is no file until it is changed. The Google Drive menu is not there: the files are in Nextcloud.
- **Older versions, trash and sharing** are those of Files.
- **Share link** makes a link that holds the whole plan and opens on the public site, so the other needs no account.
- **Other sites**: only the import of a drawing fetches something, pdf.js and the text recognition from cdn.jsdelivr.net, as on the public
  site. The drawing itself does not leave the browser. A server without internet access is no problem; a browser without it imports
  no PDF and reads no room names.

## On a phone

In the Nextcloud app for Android (and iOS, where it offers this), under Files: **tap a plan** and it opens in this app, without logging in
again; the **+** button makes a new one. In Files on the web a click does the same.

- It uses *direct editing* of Nextcloud. The phone app reads once in a while what the server can open, so after installing it may take a new
  start of the phone app before it knows.
- Inside the phone app there is no saving of a file, no opening of one and no printing: the app says so. The browser of the phone does it all.
- The page works with a key instead of a login: for one person, only for these plans in the folder of the opened file, until twelve hours after
  the last use. The server keeps only a hash of it.
- The server knows the files by a type of their own. `occ files:scan` or an upload by another way can give a file the plain type of its
  ending; it is right again after the next save, and after an update of the app.
- Tested through the interface that the phone app uses, with a browser of the size of a phone; not in the phone app itself.

## Inside

`tools/nextcloud.mjs` puts `nextcloud/` (a page, a frame, the translations; no database), `app/`, `rules/` and `catalog/` together.
The app runs in a frame, for its styles; it talks to WebDAV with the session of the page around it: `ui/cloud.js` (the requests),
`ui/cloudsync.js` (what belongs to which file, and one safe save), `ui/cloudmenu.js` (the button, the questions). `ui/host.js` tells where the app
runs and gives the address of a data file: not every web server hands out the `.yaml` and `.json` files of an app, so there they come
through the controller. The folder `web/` has the version in its name, because browsers keep the files of apps for months. These
four modules are the same in home_electrical_plans and timber_frame_construction (`test/cloudsync.test.mjs` of the first tests the safe save).

For a new Nextcloud: raise `max-version` in `nextcloud/appinfo/info.xml` and `VERSION` in `tools/nextcloud-server.sh`, and run
`npm run ui:nextcloud`. That installs a real Nextcloud in `.cache/nextcloud` and tries saving, two devices, sharing, moving, deleting and
working without a network. A new version of pdf.js or Tesseract also goes into `LIBRARIES` of `nextcloud/lib/Service/Frame.php`.
CI runs it in two halves and keeps the installed Nextcloud (before the app is in it) until `tools/nextcloud-server.sh` changes.
