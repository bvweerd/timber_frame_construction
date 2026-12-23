# Google Drive

A project can be kept as a JSON file in Google Drive and worked on by several people (`app/js/ui/drive.js`,
`app/js/ui/drivemenu.js`). The browser talks to Google itself; this app has no server. The menu *Google Drive* in the
header appears only when `app/drive.json` holds the keys of a Google Cloud project.

## What it does

- **Save to Drive**: the open variant becomes a file `<name>.json` in the user's Drive; later saves write the same file.
- **Open from Drive**: the Google Picker shows the project files; the chosen one opens as a new variant.
- **Copy link for others**: a link `…/app/?drive=<file id>`. Share the file itself in Drive first (*Share in Google
  Drive*); the other person opens the link, clicks *Open the shared file from Google Drive* and picks it once, which
  gives this app access to that one file for them.
- **Nothing is overwritten.** Before a save the revision in Drive (`headRevisionId`) is compared with the one that was
  opened or saved last. When someone else saved in between, the app asks: open their version (yours stays here as a
  variant), or save yours as a new file. Drive has no conditional write, so two saves within the same second can still
  cross; the revisions of the file in Drive keep both.
- Every minute, while this tab is signed in, it looks for a newer version: with no edits here it is opened, with edits
  the header says who saved, and the next save asks.
- Which Drive file a variant belongs to is kept in this browser (`tfc-drive:<variant>`), not in the project: a share link
  or a saved file carries no Drive id.

There is no live editing together (two cursors in one plan): that needs a server that merges the edits.

## Scope and sign-in

Scope `https://www.googleapis.com/auth/drive.file`: only the files this app made or that the user picked with it
([Google: Drive API scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), read
2026-12-23; a non-sensitive scope). Sign-in with Google Identity Services, token model: an access token without a
refresh token, asked again with a click when it has run out
([Google: token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model), read 2026-12-23).

## Set it up (once, by the owner of the site)

1. In the [Google Cloud console](https://console.cloud.google.com/): make a project; enable the **Google Drive API** and
   the **Google Picker API**.
2. *OAuth consent screen*: type External, the scope `drive.file`. While it is in *Testing*, add the Google accounts that
   may use it as test users; publish it to let anyone in.
3. *Credentials* → *OAuth client ID*, type *Web application*, authorised JavaScript origins
   `https://bvweerd.github.io` (and `http://localhost:8000` to try it locally).
4. *Credentials* → *API key*, restricted to the Google Picker API and the site as HTTP referrer.
5. Put the client ID, the API key and the **project number** (as `appId`) in `app/drive.json`. These are not secrets:
   they are sent to every browser; the origins and the referrer restriction keep them to this site.

The content security policy of `app/index.html` allows the scripts of `accounts.google.com` and `apis.google.com`, the
API `www.googleapis.com` and the frames of the sign-in and the Picker.

## Tested

`npm run check` (`tools/checks/drive.mjs`) and `npm run ui:panel` run it against a Drive in memory
(`tools/fakedrive.mjs`) with a stand-in for the sign-in and the Picker: save, open from the link as a second person,
a refused save over theirs. It has not been tried against Google itself yet: do that once the keys are in place.
