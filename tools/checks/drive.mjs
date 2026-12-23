// Google Drive (app/js/ui/drive.js) against a Drive in memory: a project goes in and comes back the same, a save over a
// file someone else saved since it was opened is refused, and a save after looking again goes through.
import { DriveFiles, revisionOf } from '../../app/js/ui/drive.js';
import { fakeDrive } from '../fakedrive.mjs';
import { project } from './shared.mjs';

export const checks = [
  ['two people on one Drive file: nothing is overwritten', async (fail) => {
    const D = fakeDrive(), anna = new DriveFiles({ fetch: D.fetchAs('Anna'), token: async () => 'Anna' }), bo = new DriveFiles({ fetch: D.fetchAs('Bo'), token: async () => 'Bo' });
    const p = project.twoStorey(), made = await anna.create('House.json', p);
    const a = await anna.read(made.id), b = await bo.read(made.id);
    if (JSON.stringify(a.project) !== JSON.stringify(p) || a.meta.name !== 'House.json') fail('the project does not come back the same');
    const pa = { ...a.project, name: 'Anna' }, pb = { ...b.project, name: 'Bo' };
    const w1 = await bo.write(made.id, pb, revisionOf(b.meta));
    if (w1.conflict || w1.meta.lastModifyingUser.displayName !== 'Bo') fail(`Bo could not save: ${JSON.stringify(w1)}`);
    const w2 = await anna.write(made.id, pa, revisionOf(a.meta));
    if (!w2.conflict || w2.meta.lastModifyingUser.displayName !== 'Bo') fail('Anna saved over the version of Bo');
    if ((await anna.read(made.id)).project.name !== 'Bo') fail('the file changed on a refused save');
    const w3 = await anna.write(made.id, pa, revisionOf(w2.meta));
    if (w3.conflict || (await bo.read(made.id)).project.name !== 'Anna') fail('a save after looking again did not go through');
    try { await anna.read('nothing'); fail('a missing file gives no error'); } catch (e) { if (!/404/.test(e.message)) fail(e.message); }
  }],
];
