// A Google Drive in memory for the checks (tools/checks/drive.mjs, tools/ui-panel.mjs): the calls app/js/ui/drive.js
// makes, with the access token as the name of the user who saves. Not Google: only what the app uses.
export function fakeDrive() {
  const files = new Map();
  let n = 0;
  const meta = (f) => ({ id: f.id, name: f.name, headRevisionId: `rev${f.rev}`, modifiedTime: new Date(1.8e12 + f.rev * 1000).toISOString(), lastModifyingUser: { displayName: f.by }, webViewLink: `https://drive.google.com/file/d/${f.id}/view` });
  /** @returns {{ status: number, body: string }} */
  const handle = (method, url, headers, body) => {
    const u = new URL(url), user = String(headers.Authorization ?? headers.authorization ?? '').replace(/^Bearer /, ''), ok = (x) => ({ status: 200, body: JSON.stringify(x) });
    if (!user) return { status: 401, body: 'no token' };
    const id = decodeURIComponent(u.pathname.split('/files/')[1] ?? ''), f = files.get(id);
    if (method === 'POST' && u.pathname.endsWith('/files')) {
      const b = /boundary=(\S+)/.exec(headers['Content-Type'] ?? headers['content-type'] ?? '')[1], parts = body.split(`--${b}`).slice(1, 3).map((x) => x.split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, ''));
      const g = { id: `file${++n}`, name: JSON.parse(parts[0]).name, rev: 1, by: user, text: parts[1] };
      files.set(g.id, g); return ok(meta(g));
    }
    if (!f) return { status: 404, body: 'File not found' };
    if (method === 'GET') return u.searchParams.get('alt') === 'media' ? { status: 200, body: f.text } : ok(meta(f));
    if (method === 'PATCH') { Object.assign(f, { text: body, rev: f.rev + 1, by: user }); return ok(meta(f)); }
    return { status: 400, body: 'not faked' };
  };
  /** A fetch for one user. @param {string} user */
  const fetchAs = (user) => async (url, init = {}) => { const r = handle(init.method ?? 'GET', url, { ...init.headers, Authorization: `Bearer ${user}` }, init.body ?? ''); return new Response(r.body, { status: r.status }); };
  return { files, handle, fetchAs };
}
