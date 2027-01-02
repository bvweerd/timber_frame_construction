// The projects ("variants") this browser keeps. Every variant has a place of its own, so two tabs with two variants
// never overwrite each other; a tab remembers which one it has open. `tfc-project` stays the project worked on last:
// what an older version of the app reads, and what this one starts with when there are no variants yet.
import { key } from './common/host.js';

const LAST = key('tfc-project'), PLACE = key('tfc-variant:'), OPEN = key('tfc-open'), FILE = key('tfc-file:');
const parse = (s) => { try { const d = JSON.parse(s ?? 'null'); return d?.project ? d : null; } catch { return null; } };

export class Store {
  constructor() { this.id = null; }

  /** Every saved variant, the oldest first. @returns {{ id: string, made: number, project: any }[]} */
  list() {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? '', d = k.startsWith(PLACE) ? parse(localStorage.getItem(k)) : null;
      if (d) out.push({ id: k.slice(PLACE.length), made: Number(d.made) || 0, project: d.project });
    }
    return out.sort((a, b) => a.made - b.made || a.id.localeCompare(b.id));
  }

  get(id) { return parse(localStorage.getItem(PLACE + id)); }

  /** The project to start with: of this tab, else the one worked on last; null when there is none. */
  start() {
    const mine = sessionStorage.getItem(OPEN) ?? localStorage.getItem(OPEN), d = mine ? this.get(mine) : null;
    if (d) { this.use(/** @type {string} */ (mine)); return d.project; }
    const old = localStorage.getItem(LAST);
    return old ? JSON.parse(old) : null;
  }

  use(id) { this.id = id; if (id) { sessionStorage.setItem(OPEN, id); localStorage.setItem(OPEN, id); } }

  /** Save the project in its place; a project without one gets it. Throws when the browser has no room left. */
  save(project) {
    if (!this.id) this.use(this.next());
    const id = /** @type {string} */ (this.id);
    localStorage.setItem(PLACE + id, JSON.stringify({ made: this.get(id)?.made ?? Date.now(), project }));
    localStorage.setItem(LAST, JSON.stringify(project));
  }

  /** What could not be read stays where it is, and the project that is open now gets a place of its own; the one worked on last is
   *  replaced with every save, so it is put aside. @returns {void} */
  spare() {
    const open = this.id, last = localStorage.getItem(LAST); this.id = null;
    if (!open && last) try { localStorage.setItem(`${LAST}-unread`, last); } catch (e) { console.warn('No room to put the unread project aside', e); }
  }

  /** Save another project beside the open one, and give its id. */
  add(project) {
    const id = this.next();
    localStorage.setItem(PLACE + id, JSON.stringify({ made: Date.now(), project }));
    return id;
  }

  next() { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; }

  remove(id) { localStorage.removeItem(PLACE + id); localStorage.removeItem(FILE + id); }

  /** The file of a variant in Nextcloud (cloudmenu.js). @param {string} id */
  link(id) { try { return JSON.parse(localStorage.getItem(FILE + id) ?? 'null'); } catch { return null; } }
  /** @param {string} id @param {any} link */
  setLink(id, link) { if (link) localStorage.setItem(FILE + id, JSON.stringify(link)); else localStorage.removeItem(FILE + id); }

  /** Is this storage event another tab writing in the variant that is open here? */
  mine(event) { return !!this.id && event.key === PLACE + this.id; }
}

/** A name that is not in use: "House (2)". @param {string} name @param {string[]} used */
export function freeName(name, used) {
  const base = name.replace(/ \(\d+\)$/, '');
  for (let n = 2; ; n++) if (!used.includes(`${base} (${n})`)) return `${base} (${n})`;
}
