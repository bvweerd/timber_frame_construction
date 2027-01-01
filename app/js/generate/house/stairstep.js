// The building steps of the stairs and the railings, by the stair that is there: its parts say whether the treads stand in
// housings or on sawn seats, whether there is a landing or winding treads, and how many stringers there are.
import { ROLE } from '../../core/roles.js';

/** @param {any} h ground storey */
export function stairSteps(h) {
  const { b } = h, F = h.floor?.flight, list = (re) => b.items.filter((x) => re.test(x.id)), n = (name) => b.parts.filter((d) => d.name === name && !d.of).length;
  if (list(/^stair_straight/).length) b.step('stairs', 'Stairs (trappa), bought ready-made: let the stair maker measure the opening on site when the floors below and above are known; set it after the plasterboard, wedged and screwed as the maker says, and cover the treads until the work is done.');
  if (F) {
    const strings = n('Stair stringer (vangstycke)'), posts = n('Stair landing post'), winders = n('Stair winder tread (vridet steg)'), sawn = F.stringer.kind === 'solid', risers = b.parts.some((d) => d.role === ROLE.riserBoard), strips = n('Stair child-safety strip');
    const order = [
      'check the rise from the finished floors first',
      posts && `the landing: ${posts} posts, the rims and the joists between them, level at ${Math.round(F.zL)} mm, its deck glued and screwed from above, the holes plugged`,
      winders && `the ${winders} winding treads, each on the rims under it, cut from a template, glued and screwed from above`,
      sawn ? `cut the ${strings} stringers ${F.stringer.section.replace('x', ' × ')} from the stair drawing, the seats and the risers sawn out at ${F.rise.toFixed(1)} mm rise and ${F.going} mm going, and set them on their stair walls (trappväggar) of plates and studs`
        : `cut the ${strings} limträ stringers ${F.stringer.section.replace('x', ' × ')} from the stair drawing and rout a housing ${F.housing} mm deep for every tread on their inside, at ${F.rise.toFixed(1)} mm rise and ${F.going} mm going`,
      sawn ? `the treads ${F.tread.t} × ${Math.round(F.tread.depth)} from the bottom up, glued and screwed from above into the stringers, the holes plugged`
        : `the treads ${F.tread.t} × ${Math.round(F.tread.depth)} glued into the housings and screwed through the stringers into their ends, the holes plugged; each flight in its place, fixed as drawn to the floor, the opening and the wall beside it`,
      risers && 'the riser boards', strips && 'the child-safety strips under the treads, glued and screwed from below',
    ].filter(Boolean);
    b.step('stairs', `Stairs (trappa), after the plasterboard and before the flooring: ${order.join('; ')}.`);
  }
  const rail = list(/^railing/).length, hand = list(/^stair_handrail/).length;
  if (rail) b.step('railing', `Railings (räcken): the posts bolted through the joist, the trimmer or the stringer, two bolts in each, then the railing with openings a child cannot climb through or up; the temporary guard stays until they stand${hand ? '; the handrail on the wall beside the stairs on its brackets, into studs or noggins' : ''}.`);
  else if (hand) b.step('railing', 'Handrail on the wall beside the stairs, on its brackets, into studs or noggins.');
}
