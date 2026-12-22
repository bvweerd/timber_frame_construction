// Room names from the words OCR reads in an imported plan (import/rooms.js).
import { nameRooms } from '../../app/js/import/rooms.js';
export const checks = [
  ['room names from OCR', (fail, ctx) => {
    // room names from the words OCR reads in an imported plan: words in reading order, a short number kept, areas and
    // sizes left out, a named room kept
    {
      const sq = (x) => [{ x, y: 0 }, { x: x + 4, y: 0 }, { x: x + 4, y: 4 }, { x, y: 4 }];
      const R = [{ poly: sq(0) }, { poly: sq(4) }, { poly: sq(8), name: 'Kept' }, { poly: sq(12) }];
      const w = (text, x, y, h = 0.2) => ({ text, x, y, h });
      nameRooms(R, [w('2', 2.3, 2), w('Sovrum', 1.5, 2), w('12,5', 1.6, 2.4, 0.15), w('m²', 2.1, 2.4, 0.15), w('vardagsrum', 5, 2.1), w('Kök', 5, 1.8), w('och', 5.5, 1.8), w('Hall', 9, 2), w('3600', 13, 2), w('125m', 13, 2.3), w('+0', 13, 2.6)]);
      const got = R.map((r) => r.name ?? '–').join(' | '), want = 'Sovrum 2 | Kök och vardagsrum | Kept | –';
      if (got !== want) fail(`room names from OCR: ${got}, expected ${want}`);
    }
  }],
];
