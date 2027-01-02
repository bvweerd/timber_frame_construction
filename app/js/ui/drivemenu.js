// The Google Drive menu of the header (drive.js): save the open variant as a file in Drive, open one, give others a link
// to it, and see when someone else saved it. A variant remembers its file in this browser, not in the project, so a
// share link or a file of the project carries no Drive id. Nothing is overwritten: a file someone else saved after it
// was opened here is not saved over, and a newer version in Drive replaces the project here only when it has no edits.
import { Drive, driveConfig, linkOf, revisionOf, setLink } from './drive.js';

/**
 * @param {{ $: (s: string) => HTMLElement, t: (s: string, v?: any) => string, variant: () => string | null, own: () => void, keep: () => void,
 *   project: () => any, open: (p: any) => void, replace: (p: any) => void }} o
 */
export async function driveMenu({ $, t, variant, own, keep, project, open, replace }) {
  const cfg = await driveConfig(); if (!cfg) return null;
  const drive = new Drive(cfg), menu = $('#drive'), state = $('#drive-state'), seen = new Set();
  menu.hidden = false;
  const json = () => JSON.stringify(project());
  const say = (text) => { state.hidden = !text; state.textContent = text; };
  const fail = (e) => { console.warn(e); alert(t('Google Drive: {error}', { error: e.message })); };
  const linked = (meta, saved) => ({ id: meta.id, rev: revisionOf(meta), name: meta.name, view: meta.webViewLink ?? null, saved });
  const show = () => { const l = linkOf(variant()); say(l ? t('In Google Drive') : ''); state.title = l?.name ?? ''; for (const id of ['#drive-copy', '#drive-share']) /** @type {any} */ ($(id)).disabled = !l; };

  /** Open a file of Drive as a new variant (`id`: a file shared with the user, else the user picks). */
  const fromDrive = async (id = null) => {
    const pick = await drive.pick(id); if (!pick) return;
    const { meta, project: p } = await drive.files.read(pick);
    open(p); keep(); setLink(variant(), linked(meta, json())); show();
  };
  const save = async () => {
    own(); keep();   // a project opened from a share link becomes the user's own: a variant that remembers its file
    const v = variant(), l = linkOf(v), now = json();
    if (!l) { const meta = await drive.files.create(`${project().name}.json`, project()); setLink(v, linked(meta, now)); show(); return; }
    const r = await drive.files.write(l.id, project(), l.rev);
    if (!r.conflict) { setLink(v, { ...l, ...linked(r.meta, now) }); show(); return; }
    const who = r.meta.lastModifyingUser?.displayName ?? t('someone');
    if (confirm(t('{who} saved {name} in Google Drive after it was opened here. Open that version? Yours stays here as a variant.', { who, name: l.name }))) {
      setLink(v, null); const { meta, project: p } = await drive.files.read(l.id); open(p); keep(); setLink(variant(), linked(meta, json())); show();
    } else if (confirm(t('Save yours as a new file in Google Drive?'))) {
      const meta = await drive.files.create(`${project().name} (2).json`, project()); setLink(v, linked(meta, now)); show();
    }
  };
  const copy = async () => {
    const l = linkOf(variant()); if (!l) return;
    const url = `${location.origin}${location.pathname}?drive=${encodeURIComponent(l.id)}`;
    try { await navigator.clipboard.writeText(url); alert(t('Link copied. Share the file in Google Drive with the people who should open it, then send them the link.')); } catch { prompt(t('Copy this link'), url); }
  };
  /** A newer version in Drive: taken over when there are no edits here, else said. */
  const look = async () => {
    const v = variant(), l = linkOf(v); if (!l || document.hidden || !drive.access || drive.access.until < Date.now()) return;
    const meta = await drive.files.meta(l.id), rev = revisionOf(meta); if (rev === l.rev) return;
    const who = meta.lastModifyingUser?.displayName ?? t('someone');
    if (json() === l.saved) { const { project: p } = await drive.files.read(l.id); if (variant() !== v || json() !== l.saved) return; replace(p);   // (changed or left while it was read: the next look says it)
      setLink(v, { ...l, ...linked(meta, json()) }); say(t('Updated from Google Drive: {who} saved it.', { who })); return; }
    if (!seen.has(rev)) { seen.add(rev); say(t('{who} saved a newer version in Google Drive. Save to choose.', { who })); }
  };
  const act = (f) => () => f().catch(fail);
  $('#drive-save').addEventListener('click', act(save));
  $('#drive-open').addEventListener('click', act(() => fromDrive()));
  $('#drive-copy').addEventListener('click', act(copy));
  $('#drive-share').addEventListener('click', () => { const l = linkOf(variant()); if (l?.view) window.open(l.view, '_blank', 'noopener'); });
  const shared = new URL(location.href).searchParams.get('drive');
  if (shared) { const b = $('#drive-shared'); b.hidden = false; /** @type {any} */ (menu).open = true; b.addEventListener('click', act(async () => { await fromDrive(shared); b.hidden = true; const u = new URL(location.href); u.searchParams.delete('drive'); history.replaceState(null, '', u.href); })); }
  menu.addEventListener('toggle', show);
  setInterval(() => look().catch((e) => console.warn(e)), 60000);
  show();
  return { drive, show, look };
}
