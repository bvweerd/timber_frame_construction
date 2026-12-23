// Google Drive: keep a project as a JSON file in the user's Drive, open it again, and work on it with others who open
// it here too. The browser talks to Google itself, without a server of this app: Google Identity Services gives an
// access token for the scope drive.file (only the files this app makes or the user picks; non-sensitive), the Google
// Picker chooses a file. Drive does not merge two saves: before a save the revision in Drive is compared with the one
// that was opened or saved last, and when someone else saved in between nothing is overwritten – the user chooses.
// The keys of the Google Cloud project are in app/drive.json; without them the menu stays hidden (docs/drive.md).
const API = 'https://www.googleapis.com/drive/v3/files', UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FIELDS = 'id,name,headRevisionId,modifiedTime,lastModifyingUser(displayName),webViewLink';
export const MIME = 'application/json';

/** The revision of a file: its head revision, else the time it was changed. @param {any} m */
export const revisionOf = (m) => m?.headRevisionId ?? m?.modifiedTime ?? null;

/**
 * The files of the Drive API, with the fetch and the access token given: no DOM, so the checks run it with a fake.
 * @param {{ fetch: typeof fetch, token: () => Promise<string> }} o
 */
export class DriveFiles {
  constructor({ fetch, token }) { this.fetch = fetch; this.token = token; }

  async call(url, init = {}) {
    const r = await this.fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${await this.token()}` } });
    if (!r.ok) throw new Error(`Google Drive: ${r.status} ${(await r.text()).slice(0, 200)}`);
    return r;
  }

  /** A new file with the project. @returns {Promise<any>} its metadata */
  async create(name, project) {
    const b = `tfc${Math.random().toString(36).slice(2)}`, body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, mimeType: MIME })}\r\n--${b}\r\nContent-Type: ${MIME}\r\n\r\n${JSON.stringify(project)}\r\n--${b}--`;
    return (await this.call(`${UPLOAD}?uploadType=multipart&fields=${FIELDS}`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body })).json();
  }

  /** The metadata of a file. */
  async meta(id) { return (await this.call(`${API}/${encodeURIComponent(id)}?fields=${FIELDS}`)).json(); }

  /** A file with its project. @returns {Promise<{ meta: any, project: any }>} */
  async read(id) {
    const meta = await this.meta(id), project = await (await this.call(`${API}/${encodeURIComponent(id)}?alt=media`)).json();
    return { meta, project };
  }

  /**
   * Save the project in the file, if nobody saved it since revision `known`. @returns {Promise<{ meta: any, conflict: boolean }>}
   * A save between the look and the write of this call is not seen: Drive has no conditional write.
   */
  async write(id, project, known) {
    const now = await this.meta(id);
    if (known && revisionOf(now) !== known) return { meta: now, conflict: true };
    const meta = await (await this.call(`${UPLOAD}/${encodeURIComponent(id)}?uploadType=media&fields=${FIELDS}`, { method: 'PATCH', headers: { 'Content-Type': MIME }, body: JSON.stringify(project) })).json();
    return { meta, conflict: false };
  }
}

/** The keys of app/drive.json, or null when Drive is not set up for this site. */
export async function driveConfig() {
  try { const c = await (await fetch(new URL('../../drive.json', import.meta.url))).json(); return c?.clientId ? c : null; } catch { return null; }
}

const scripts = new Map();
/** Load a script of Google once. @param {string} src */
const script = (src) => {
  if (!scripts.has(src)) scripts.set(src, new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = () => no(new Error(`Could not load ${src}`)); document.head.append(s); }));
  return scripts.get(src);
};

/** Signing in and picking a file, in the browser. @param {{ clientId: string, apiKey?: string, appId?: string }} cfg */
export class Drive {
  constructor(cfg) { this.cfg = cfg; this.access = null; this.files = new DriveFiles({ fetch: (u, i) => fetch(u, i), token: () => this.token() }); }

  /** An access token: a new one asks Google in a popup (call it from a click). */
  async token() {
    if (this.access && this.access.until > Date.now()) return this.access.token;
    await script('https://accounts.google.com/gsi/client');
    const g = /** @type {any} */ (window).google;
    return new Promise((ok, no) => {
      const client = g.accounts.oauth2.initTokenClient({ client_id: this.cfg.clientId, scope: 'https://www.googleapis.com/auth/drive.file',
        callback: (r) => { if (r.error) { no(new Error(r.error)); return; } this.access = { token: r.access_token, until: Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000 }; ok(r.access_token); },
        error_callback: (e) => no(new Error(e?.type ?? 'sign-in closed')) });
      client.requestAccessToken({ prompt: this.access ? '' : undefined });
    });
  }

  /** Let the user pick a project file (only `id` when given: a file shared with them). @returns {Promise<string|null>} its id */
  async pick(id = null) {
    const token = await this.token();
    await script('https://apis.google.com/js/api.js');
    const w = /** @type {any} */ (window);
    await new Promise((ok) => w.gapi.load('picker', ok));
    const P = w.google.picker, view = new P.DocsView(P.ViewId.DOCS).setMimeTypes(MIME);
    if (id) view.setFileIds(id);
    return new Promise((ok) => {
      const picker = new P.PickerBuilder().addView(view).setOAuthToken(token).setDeveloperKey(this.cfg.apiKey ?? '').setAppId(this.cfg.appId ?? '')
        .setCallback((d) => { if (d.action === P.Action.PICKED) ok(d.docs[0].id); else if (d.action === P.Action.CANCEL) ok(null); }).build();
      picker.setVisible(true);
    });
  }
}

/** The Drive file of each variant of this browser: { id, rev, name, saved (the JSON that is in Drive) }. */
const KEY = 'tfc-drive:';
export const linkOf = (variant) => { try { return variant ? JSON.parse(localStorage.getItem(KEY + variant) ?? 'null') : null; } catch { return null; } };
export const setLink = (variant, link) => { if (variant) { if (link) localStorage.setItem(KEY + variant, JSON.stringify(link)); else localStorage.removeItem(KEY + variant); } };
