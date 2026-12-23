// The ceiling under the intermediate floor: battens (glespanel) with one layer of plasterboard, or on the choice
// building.floorCeiling 'channel' resilient channels (akustikprofil) with two layers – quieter footsteps.

/** @param {any} rules @param {any} project @returns {{ batten: string, batten_spacing_mm: number, item: string, name: string, boards: number, depth: number, channel: boolean }} */
export function storeyCeiling(rules, project) {
  const S = rules.framing.house.storey, ch = project?.building?.floorCeiling === 'channel' && S.ceiling_channel;
  const batten = ch ? S.ceiling_channel.size : S.ceiling_battens;
  return ch
    ? { batten, batten_spacing_mm: S.ceiling_channel.spacing_mm, item: 'resilient_channel', name: 'resilient channels (akustikprofil)', boards: S.ceiling_channel.boards, depth: Number(batten.split('x')[0]), channel: true }
    : { batten, batten_spacing_mm: S.ceiling_batten_spacing_mm, item: `batten_${batten}`, name: 'ceiling battens (glespanel)', boards: 1, depth: Number(batten.split('x')[0]), channel: false };
}
