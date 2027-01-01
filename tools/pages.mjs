// npm run pages: the pages for search engines, as plain HTML. The app itself is one page behind ?template=, which they do not read.
//   index.html (English), nl/index.html, sv/index.html   the landing page
//   <language>/<example>/index.html                       an example with a slug in pages-texts.mjs: size, build-ups, timber, cost
//   sitemap.xml
// --check only compares (npm run check). The numbers are those of the run of the template; prices are rounded to what they are worth.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, cat, rules, project, run } from './lib.mjs';
import { PENDING } from './checks/shared.mjs';
import { EXAMPLES } from './pages-texts.mjs';
import { t, setLanguage, missing } from '../app/js/ui/i18n.js';

export const SITE = 'https://bvweerd.github.io/timber_frame_construction/';
const KOFI = 'https://ko-fi.com/bvweerd', PLANS = 'https://bvweerd.github.io/Buildplans/', GARDEN = 'https://bvweerd.github.io/moestuin_planner/';
const CODES = ['en', 'nl', 'sv'], NAMES = { en: 'English', nl: 'Nederlands', sv: 'Svenska' }, LOCALE = { en: 'en-GB', nl: 'nl-NL', sv: 'sv-SE' };
const ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M1 8 8 2l7 6M3 7v7h10V7M6 14V9h4v5' fill='none' stroke='%23a0692b' stroke-width='1.6'/%3E%3C/svg%3E";
let lang = 'en';
const L = (texts) => texts[CODES.indexOf(lang)];
const fill = (texts, v) => L(texts).replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (x, d = 0) => x.toLocaleString(LOCALE[lang], { minimumFractionDigits: d, maximumFractionDigits: d });
/** A name with numbers in it (osb 12): its translation has # for them, as in output/permitdoc.js. */
const tn = (n) => { const found = []; const v = t(n.replace(/\d+/g, (m) => { found.push(m); return '#'; })); return v.replace(/#/g, () => found.shift()); };
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const homeOf = (l) => (l === 'en' ? '' : `${l}/`);
const folderOf = (l, x) => `${l}/${x.slug[CODES.indexOf(l)]}/`;
const appUrl = (up, key) => { const q = [key && `template=${key}`, lang !== 'en' && `lang=${lang}`].filter(Boolean).join('&amp;'); return `${up}app/${q ? `?${q}` : ''}`; };

const WARNING = ['<b>A planning basis, not an approved design.</b> The structural engineer, the certified inspection manager (kontrollansvarig) and the municipality decide. The calculation follows Swedish rules and Swedish snow and wind; another country has rules of its own. Prices are indicative.',
  '<b>Een basis om mee te plannen, geen goedgekeurd ontwerp.</b> De constructeur, de Zweedse bouwbegeleider (kontrollansvarig) en de gemeente beslissen. De berekening volgt de Zweedse regels, sneeuw en wind; in Nederland en België gelden andere regels. Prijzen zijn een indicatie.',
  '<b>Ett planeringsunderlag, inte en godkänd konstruktion.</b> Konstruktören, den kontrollansvariga (KA) och kommunen beslutar. Värdena är kontrollerade mot de regler som appen anger, inte granskade av någon. Priserna är ungefärliga.'];

function layout({ folders, title, description, image, crumbs = [], body }) {
  const here = folders[lang], up = '../'.repeat(here.split('/').length - 1);
  const trail = crumbs.map(([name, folder], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + folder }));
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${here}">
${CODES.map((c) => `<link rel="alternate" hreflang="${c}" href="${SITE}${folders[c]}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${SITE}${folders.en}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Timber Frame Construction"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${SITE}${here}"><meta property="og:image" content="${SITE}${image}">
<meta name="twitter:card" content="summary_large_image">
${trail.length ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trail }).replace(/</g, '\\u003c')}</script>\n` : ''}<link rel="icon" href="${ICON}"><link rel="stylesheet" href="${up}site/pages.css">
</head>
<body>
<header><a class="mark" href="${up}${homeOf(lang) || './'}">Timber Frame Construction</a>
<nav aria-label="${L(['Site', 'Site', 'Webbplats'])}"><a href="${appUrl(up)}">${L(['Open the app', 'Open de app', 'Öppna appen'])}</a><a href="${KOFI}" target="_blank" rel="noopener">${L(['Support on Ko-fi', 'Steun via Ko-fi', 'Stöd via Ko-fi'])}</a></nav>
<nav class="languages" aria-label="${L(['Language', 'Taal', 'Språk'])}">${CODES.map((c) => (c === lang ? `<span aria-current="true">${NAMES[c]}</span>` : `<a href="${up}${folders[c] || './'}" hreflang="${c}" lang="${c}">${NAMES[c]}</a>`)).join('')}</nav></header>
<main>
${crumbs.length ? `<nav class="crumbs" aria-label="${L(['You are here', 'Je bent hier', 'Du är här'])}">${crumbs.map(([name, folder], i) => (i < crumbs.length - 1 ? `<a href="${up}${folder || './'}">${esc(name)}</a> › ` : `<span aria-current="page">${esc(name)}</span>`)).join('')}</nav>\n` : ''}${body(up)}
<aside class="support"><h2>${L(['Free, without ads', 'Gratis en zonder reclame', 'Gratis och utan reklam'])}</h2><p>${L(['The app is free for personal use, without an account, and your project stays in your browser. Is it useful to you? A coffee helps to keep it going.', 'De app is gratis voor eigen gebruik, zonder account, en je project blijft in je eigen browser. Heb je er iets aan? Met een kop koffie help je hem in de lucht te houden.', 'Appen är gratis för privat bruk, utan konto, och ditt projekt stannar i din webbläsare. Har du nytta av den? En kopp kaffe hjälper den att leva vidare.'])}</p>
<p><a class="button" href="${KOFI}" target="_blank" rel="noopener">${L(['Buy me a coffee on Ko-fi', 'Trakteer me op een koffie via Ko-fi', 'Bjud mig på en kaffe via Ko-fi'])}</a></p></aside>
</main>
<footer><p>${L(['Also by the same maker:', 'Ook van dezelfde maker:', 'Också från samma upphovsperson:'])} <a href="${PLANS}${homeOf(lang)}">${L(['building plans for furniture, sheds and greenhouses', 'bouwtekeningen voor meubels, schuren en kassen', 'ritningar för möbler, förråd och växthus'])}</a> · <a href="${GARDEN}${homeOf(lang)}">${L(['kitchen garden planner', 'moestuinplanner', 'planera köksträdgården'])}</a></p>
<p>© 2026 bvweerd – ${L(['personal, non-commercial use allowed, see', 'eigen, niet-commercieel gebruik toegestaan, zie', 'privat, icke-kommersiellt bruk tillåtet, se'])} <a href="${up}LICENSE">LICENSE</a> · <a href="https://github.com/bvweerd/timber_frame_construction">${L(['Source and documentation', 'Broncode en documentatie', 'Källkod och dokumentation'])}</a></p></footer>
</body>
</html>
`;
}

// ---------- an example ----------
const PERMIT = {
  complement: ['In Sweden an outbuilding or annex inside a detailed plan needs no building permit (bygglov) up to {a} m² measured outside the walls and a ridge of {r} m, when it is smaller than the building it goes with, stands at least {d} m from the boundary and the permit-free ones on the plot stay within {s} m² together. Ventilation, a fireplace, water or sewage need a notification (anmälan). Protected areas and the detailed plan can still ask a permit.',
    'In Zweden heeft een bijgebouw binnen een bestemmingsplan (detaljplan) geen bouwvergunning (bygglov) nodig tot {a} m², gemeten aan de buitenkant van de wanden, en een nok van {r} m, als het kleiner is dan het gebouw waar het bij hoort, minstens {d} m van de erfgrens staat en de vergunningvrije bijgebouwen samen binnen {s} m² blijven. Ventilatie, een haard, water of riolering moet je melden (anmälan). In beschermde gebieden en door het plan kan toch een vergunning nodig zijn.',
    'En komplementbyggnad eller ett komplementbostadshus inom detaljplan kräver inget bygglov upp till {a} m² byggnadsarea och {r} m taknockshöjd, om den är mindre än byggnaden den hör till, står minst {d} m från tomtgränsen och de lovfria på tomten håller sig inom {s} m² tillsammans. Ventilation, eldstad, vatten eller avlopp kräver anmälan. Skyddade områden och detaljplanen kan ändå kräva lov.'],
  extension: ['In Sweden an extension needs no building permit (bygglov) when it stays below the ridge of the house, at least {d} m from the boundary, and all permit-free extensions of the house stay within {a} m² together. Ventilation, a fireplace, water or sewage need a notification (anmälan). Protected areas can still ask a permit.',
    'In Zweden heeft een aanbouw geen bouwvergunning (bygglov) nodig als hij onder de nok van het huis blijft, minstens {d} m van de erfgrens staat en alle vergunningvrije aanbouwen samen binnen {a} m² blijven. Ventilatie, een haard, water of riolering moet je melden (anmälan). In beschermde gebieden kan toch een vergunning nodig zijn.',
    'En tillbyggnad kräver inget bygglov om den håller sig under husets taknock, står minst {d} m från tomtgränsen och alla lovfria tillbyggnader på huset håller sig inom {a} m² tillsammans. Ventilation, eldstad, vatten eller avlopp kräver anmälan. Skyddade områden kan ändå kräva lov.'],
  house: ['In Sweden a detached house needs a building permit (bygglov) and a start notice (startbesked), and a certified inspection manager (kontrollansvarig, KA) follows the work.',
    'In Zweden heeft een vrijstaand huis een bouwvergunning (bygglov) en een startbesluit (startbesked) nodig, en een gecertificeerde bouwbegeleider (kontrollansvarig, KA) volgt het werk.',
    'Ett en- eller tvåbostadshus kräver bygglov och startbesked, och en certifierad kontrollansvarig (KA) följer arbetet.'],
};
const STRUCTURE = { trusses: ['trusses', 'spanten', 'takstolar'], ridge_beam: ['rafters on a ridge beam', 'daksporen op een nokbalk', 'takbjälkar på nockbalk'], rafter_tie: ['rafter pairs with a tie', 'sporenparen met een trekbalk', 'sparrpar med dragband'] };
const SHAPE = { gable: ['gable roof', 'zadeldak', 'sadeltak'], hip: ['hip roof', 'schilddak', 'valmat tak'], mono: ['mono-pitch roof', 'lessenaarsdak', 'pulpettak'] };
const COVER = { concrete_tiles: ['concrete tiles', 'betonpannen', 'betongpannor'], sheet_metal: ['sheet metal', 'plaatstaal', 'plåt'], shingles: ['shingles', 'shingles', 'shingel'] };
const ELEMENT = { wall: ['Outer walls', 'Buitenwanden', 'Ytterväggar'], roof: ['Roof or ceiling', 'Dak of plafond', 'Tak'], floor: ['Floor', 'Vloer', 'Golv'], opening: ['Windows and doors', 'Ramen en deuren', 'Fönster och dörrar'] };
/** What a run says about an example, in plain numbers. @param {any} x */
export function factsOf(x) {
  const r = run(project[x.make](), cat, rules), B = r.project.building, P = r.model.physics,
    // the carport always says two: the approval of the post base bought, and frost while the ground is not known (tools/checks/templates.mjs)
    said = x.key === 'carport' ? ['carport.postBase', 'foundation.frost'] : [], errors = r.model.messages.filter((m) => m.type !== 'info' && !(PENDING[x.make] ?? []).includes(m.code) && !(m.type === 'warning' && said.includes(m.code)));
  const foot = Number((r.model.info.find((i) => i.label === 'Footprint')?.value.match(/^([\d.]+) m²/) ?? (x.key === 'carport' ? r.model.info.find((i) => i.label === 'Outside size')?.value.match(/\(([\d.]+) m²\)/) : null))?.[1] ?? (B.length * B.depth) / 1e6), ridge = Number(r.model.info.find((i) => i.label === 'Footprint')?.value.match(/ridge (\d+) mm/)?.[1] ?? 0);
  const timber = new Map(); for (const s of r.cutting.sections) timber.set(s.section, (timber.get(s.section) ?? 0) + s.boughtM);
  const U = new Map(); for (const e of P?.elements ?? []) { const u = U.get(e.kind) ?? { UA: 0, A: 0 }; u.UA += e.U * e.A; u.A += e.A; U.set(e.kind, u); }
  return {
    errors, foot, ridge, area: P?.Atemp ?? null, EP: P?.EP, limit: P?.limit ?? null, roof: B.roof, storeys: B.storeys?.length ? (/storeyAndHalf/.test(x.make) ? 1.5 : 2) : 1, foundation: r.project.kind === 'house' ? B.foundation?.kind ?? 'slab' : null, shed: r.project.kind !== 'house',
    snow: r.project.site.snowLoad, wind: r.project.site.windSpeed, type: r.project.settings.buildingType, rooms: [...(B.rooms ?? []), ...(B.storeys ?? []).flatMap((s) => s.rooms ?? [])].map((q) => q.name).filter(Boolean),
    timber: [...timber].map(([s, m]) => ({ section: s.replace('x', ' × '), m })).filter((q) => q.m >= 1).sort((a, b) => b.m - a.m).slice(0, 8), U: [...U].map(([kind, u]) => ({ kind, U: u.UA / u.A })), buildUps: [...new Map((P?.buildUps ?? []).map((b) => [b.name, b])).values()],
    cost: r.costs.total, structure: B.roof?.structure, positions: r.parts.length, parts: r.model.parts.length,
  };
}
/** To two figures: the prices are indicative. */
const rough = (x) => { const p = 10 ** (Math.floor(Math.log10(x)) - 1); return Math.round(x / p) * p; };
const kr = (x) => (lang === 'sv' ? `${num(rough(x))} kr` : lang === 'nl' ? `SEK ${num(rough(x))}` : `SEK ${num(rough(x))}`).replace(/ /g, '\u00a0');

function examplePage(x, f) {
  const h1 = L(x.h1), here = folderOf(lang, x), T = rules.buildingTypes[f.type], fact = (k, v) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`;
  const related = EXAMPLES.filter((y) => y.slug && y !== x);
  const count = (list) => { const n = new Map(); for (const q of list) n.set(q, (n.get(q) ?? 0) + 1); return [...n].map(([q, k]) => (k > 1 ? `${q} (${k}×)` : q)); };
  return layout({
    folders: Object.fromEntries(CODES.map((c) => [c, folderOf(c, x)])), image: `gallery/${x.key}.jpg`,
    title: fill(['{h}: framing, drawings, materials', '{h}: skelet, tekening en materiaal', '{h}: ritning och material'], { h: h1 }),
    description: fill(['{h}: free example with 3D model, drawings, cut list, U-values and an indicative cost of the material ({k}). Change it to your own size and place.', '{h}: gratis voorbeeld met 3D-model, tekeningen, zaaglijst, U-waarden en een indicatie van de materiaalkosten ({k}). Pas het aan naar je eigen maat en plek.', '{h}: gratis exempel med 3D-modell, ritningar, kaplista, U-värden och ungefärlig materialkostnad ({k}). Ändra till din egen storlek och ort.'], { h: h1, k: kr(f.cost) }).replace(f.U.length ? /$^/ : /, U-values|, U-waarden|, U-värden/, ''),
    crumbs: [['Timber Frame Construction', homeOf(lang)], [L(x.name), here]],
    body: (up) => `<h1>${esc(h1)}</h1>
<p class="lead">${esc(L(x.lead))}</p>
<p class="note">${L(WARNING)}</p>
<img class="shot" src="${up}gallery/${x.key}.jpg" width="640" height="400" alt="${esc(fill(['{n}, 3D model of the frame', '{n}, 3D-model van het skelet', '{n}, 3D-modell av stommen'], { n: L(x.name) }))}">
<p><a class="button" href="${appUrl(up, x.key)}">${L(['Open this example in the app', 'Open dit voorbeeld in de app', 'Öppna exemplet i appen'])}</a></p>
<h2>${L(['The example in numbers', 'Het voorbeeld in cijfers', 'Exemplet i siffror'])}</h2>
<dl>${[
      fact(L(x.key === 'carport' ? ['Area of the roof, outside its boards', 'Oppervlak van het dak, met de randplanken', 'Takets yta, med vindskivor'] : f.shed ? ['Size of the frame', 'Maat van het skelet', 'Stommens yta'] : ['Footprint, outside the walls', 'Bebouwd oppervlak, buitenkant', 'Byggnadsarea']), `${num(f.foot, 1)} m²`),
      f.area && fact(L(['Heated floor area (Atemp)', 'Verwarmd vloeroppervlak (Atemp)', 'Uppvärmd area (Atemp)']), `${num(f.area)} m²`),
      f.ridge && fact(L(['Ridge above the ground', 'Nok boven de grond', 'Nock över marken']), `${num(f.ridge / 1000, 1)} m`),
      SHAPE[f.roof?.shape] && fact(L(['Roof', 'Dak', 'Tak']), `${L(SHAPE[f.roof.shape])} ${f.roof.pitch}°, ${L(COVER[f.roof.covering])}`),
      STRUCTURE[f.structure] && fact(L(['Roof structure', 'Dakconstructie', 'Takkonstruktion']), L(STRUCTURE[f.structure])),
      f.foundation && fact(L(['Foundation', 'Fundering', 'Grund']), L(f.foundation === 'basement' ? ['unheated basement', 'onverwarmde kelder', 'ouppvärmd källare'] : f.foundation === 'crawl' ? ['crawl space', 'kruipruimte', 'krypgrund'] : ['slab on ground', 'betonplaat op isolatie', 'platta på mark'])),
      f.snow && fact(L(['Calculated for snow', 'Berekend voor sneeuw', 'Beräknat för snölast']), `${num(f.snow, 1)} kN/m²`),
      f.wind && fact(L(['Calculated for wind', 'Berekend voor wind', 'Beräknat för vind']), `${f.wind} m/s`),
      f.limit && fact(L(['Energy (primary energy number)', 'Energie (Zweeds primair energiegetal)', 'Primärenergital']), `${num(f.EP)} kWh/m² ${fill(['(limit {n})', '(grens {n})', '(krav {n})'], { n: num(f.limit) })}`),
      fact(L(['Material, indicative', 'Materiaal, indicatie', 'Material, ungefär']), kr(f.cost)),
    ].filter(Boolean).join('')}</dl>
<p class="small">${L(['The amount is what the shopping list of the example adds up to: materials at Swedish shop prices including VAT, with windows, doors and the installations that the example contains. Labour, electrical installation, kitchen, machines and the plot are not in it.', 'Het bedrag is de som van de boodschappenlijst van het voorbeeld: materiaal tegen Zweedse winkelprijzen inclusief btw, met de ramen, deuren en installaties die in het voorbeeld zitten. Arbeid, elektra, keuken, machines en de kavel zitten er niet in.', 'Beloppet är summan av exemplets inköpslista: material till butikspriser inklusive moms, med de fönster, dörrar och installationer som ingår i exemplet. Arbete, el, kök, maskiner och tomt ingår inte.'])}</p>
${f.rooms.length > 1 ? `<h3>${L(['Rooms', 'Ruimtes', 'Rum'])}</h3><p>${count(f.rooms.map((q) => t(q))).map(esc).join(', ')}</p>` : ''}
${f.buildUps.length ? `<h2>${L(['Walls, roof and floor: how they are built up', 'Wanden, dak en vloer: de opbouw', 'Väggar, tak och golv: uppbyggnad'])}</h2>
<div class="cols">${f.buildUps.map((b) => `<div class="card"><h3>${esc(t(b.name))}</h3><ol>${b.layers.map((l) => `<li>${esc(upper(tn(l.name)))}${l.d >= 1 ? ` <span>${num(l.d)} mm</span>` : ''}</li>`).join('')}</ol></div>`).join('')}</div>
<p class="small">${L(['From the outside in; for a ceiling or floor from the cold side to the warm side.', 'Van buiten naar binnen; bij een plafond of vloer van de koude naar de warme kant.', 'Utifrån och in; för tak och golv från den kalla till den varma sidan.'])}</p>` : ''}
${f.U.length ? `<h3>${L(['U-values', 'U-waarden', 'U-värden'])}</h3><table><tbody>${f.U.map((u) => `<tr><th scope="row">${L(ELEMENT[u.kind])}</th><td>${num(u.U, 2)} W/m²K</td></tr>`).join('')}</tbody></table><p class="small">${L(['Average per part of the building, with the timber in the wall counted in.', 'Gemiddeld per onderdeel, met het hout in de wand meegerekend.', 'Medelvärde per byggnadsdel, med träandelen i väggen inräknad.'])}</p>` : ''}
${x.note ? `<h2>${L(x.note.title)}</h2>\n<p>${L(x.note.text)}</p>\n` : ''}<h2>${L(['Timber to buy', 'Hout om te kopen', 'Virke att köpa'])}</h2>
<table><thead><tr><th>${L(['Section (mm)', 'Maat (mm)', 'Dimension (mm)'])}</th><th>${L(['Length to buy', 'Te kopen lengte', 'Längd att köpa'])}</th></tr></thead><tbody>${f.timber.map((q) => `<tr><td>${q.section}</td><td>${num(q.m)} m</td></tr>`).join('')}</tbody></table>
<p class="small">${fill(['The largest sections of the cutting plan. The example has {n} different pieces to cut; the app gives the length, angle and place of each one.', 'De meest gebruikte maten uit het zaagplan. Het voorbeeld heeft {n} verschillende stukken om te zagen; de app geeft van elk de lengte, de hoek en de plek.', 'De dimensioner som det går åt mest av i kapplanen. Exemplet har {n} olika delar att kapa; appen ger längd, vinkel och plats för varje del.'], { n: num(f.positions) })}</p>
<h2>${L(['Do you need a permit?', 'Heb je een vergunning nodig?', 'Behövs bygglov?'])}</h2>
<p>${fill(PERMIT[f.type], { a: T.max_area_m2, r: num((T.max_ridge_mm ?? 0) / 1000, 1), d: num((T.boundary_distance_mm ?? 0) / 1000, 1), s: T.max_total_m2 }).replace(x.key === 'carport' ? /measured outside the walls|gemeten aan de buitenkant van de wanden/ : /$^/, L(['here the outside of the roof boards', 'hier de buitenkant van het dak met de randplanken', '']))} ${f.type === 'house' ? '' : L(['Rules since 1 December 2025; ask your municipality before you start.', 'Regels sinds 1 december 2025; vraag het na bij de gemeente voordat je begint.', 'Regler sedan 1 december 2025; fråga kommunen innan du börjar.'])} <a href="https://www.boverket.se/sv/PBL-kunskapsbanken/">Boverket, PBL kunskapsbanken</a></p>
<h2>${L(['Make it your own', 'Maak er je eigen ontwerp van', 'Gör den till din egen'])}</h2>
<p>${L(x.key === 'carport' ? ['Open the example, choose your municipality for snow and wind, and change the size, the height, the number of posts and the roof. The framing, drawings (PDF and DXF), cut list, shopping list and checks follow at once.', 'Open het voorbeeld, kies je Zweedse gemeente voor sneeuw en wind, en verander de maat, de hoogte, het aantal staanders en het dak. Het skelet, de tekeningen (pdf en dxf), de zaaglijst, de boodschappenlijst en de controles veranderen meteen mee.', 'Öppna exemplet, välj din kommun för snö och vind och ändra storlek, höjd, antal stolpar och tak. Stommen, ritningarna (PDF och DXF), kaplistan, inköpslistan och kontrollerna följer med direkt.'] : ['Open the example, choose your municipality for snow and wind, and move walls, doors and windows. The framing, drawings (PDF and DXF), cut list, shopping list and checks follow at once.', 'Open het voorbeeld, kies je Zweedse gemeente voor sneeuw en wind, en verplaats wanden, deuren en ramen. Het skelet, de tekeningen (pdf en dxf), de zaaglijst, de boodschappenlijst en de controles veranderen meteen mee.', 'Öppna exemplet, välj din kommun för snö och vind och flytta väggar, dörrar och fönster. Stommen, ritningarna (PDF och DXF), kaplistan, inköpslistan och kontrollerna följer med direkt.'])}</p>
<p><a class="button" href="${appUrl(up, x.key)}">${L(['Open this example in the app', 'Open dit voorbeeld in de app', 'Öppna exemplet i appen'])}</a></p>
<h2>${L(['Other examples', 'Andere voorbeelden', 'Fler exempel'])}</h2><ul class="links">${related.map((y) => `<li><a href="${up}${folderOf(lang, y)}">${esc(L(y.name))}</a></li>`).join('')}</ul>`,
  });
}

// ---------- the landing page ----------
const STEPS = [
  [['The plan', 'De plattegrond', 'Planen'], ['Draw the walls, doors, windows and rooms, or import a plan image or PDF (walls, openings and room names are read) or a project of the electrical planner.', 'Teken de wanden, deuren, ramen en ruimtes, of importeer een afbeelding of pdf (wanden, openingen en namen van ruimtes worden gelezen) of een project van de elektraplanner.', 'Rita väggar, dörrar, fönster och rum, eller importera en bild eller PDF (väggar, öppningar och rumsnamn läses in) eller ett projekt från elplaneraren.']],
  [['The suggestion', 'Het voorstel', 'Förslaget'], ['The app frames every wall, floor and roof by Swedish practice and sizes headers, studs, joists and beams by calculation for the snow and wind of your municipality.', 'De app maakt het skelet van elke wand, vloer en dak volgens de Zweedse praktijk en berekent lateien, stijlen en balken voor de sneeuw en wind van je gemeente.', 'Appen gör stommen till varje vägg, bjälklag och tak enligt svensk praxis och dimensionerar avväxlingar, reglar och balkar genom beräkning för kommunens snö och vind.']],
  [['Your choices', 'Jouw keuzes', 'Dina val'], ['Change the build-ups, roof and foundation, or move a stud by hand: your edits are pinned and stay through every new run.', 'Verander de opbouw, het dak en de fundering, of verplaats een stijl met de hand: je aanpassingen worden vastgezet en blijven bij elke nieuwe berekening staan.', 'Ändra uppbyggnad, tak och grund, eller flytta en regel för hand: dina ändringar låses och ligger kvar vid varje ny beräkning.']],
  [['The documents', 'De documenten', 'Handlingarna'], ['Wall drawings, the A3 drawing set (PDF and DXF), calculation report, energy and moisture checks, cut list and shopping list with prices.', 'Wandtekeningen, de tekeningenset op A3 (pdf en dxf), het rekenrapport, controles van energie en vocht, zaaglijst en boodschappenlijst met prijzen.', 'Väggritningar, ritningssatsen i A3 (PDF och DXF), beräkningsrapport, energi- och fuktkontroll, kaplista och inköpslista med priser.']],
];
function homePage() {
  return layout({
    folders: Object.fromEntries(CODES.map((c) => [c, homeOf(c)])), image: 'gallery/house.jpg',
    title: L(['Timber frame house design: free tool with drawings and cut list', 'Houtskeletbouw ontwerpen: gratis tool met tekeningen en zaaglijst', 'Rita hus med regelstomme: gratis verktyg med ritningar och kaplista']),
    description: L(['Design a timber frame house the Swedish way, free in your browser: floor plan in; framing, drawings, cut list, shopping list and checks of strength and energy out.', 'Ontwerp een houtskeletbouwhuis zoals in Zweden, gratis in je browser: plattegrond erin; skelet, tekeningen, zaaglijst, boodschappenlijst en controles van sterkte en energie eruit.', 'Rita hus, garage eller tillbyggnad med träregelstomme, gratis i webbläsaren: planritning in; stomme, ritningar, kaplista, inköpslista och kontroll av hållfasthet och energi ut.']),
    body: (up) => `<h1>${L(['Design a timber frame house', 'Een houtskeletbouwhuis ontwerpen', 'Rita hus med träregelstomme'])}</h1>
<p class="lead">${L(['Design a timber frame house (<i lang="sv">träregelstomme</i>) the Swedish way: draw or import a floor plan, and get the framing, joists and roof, wall drawings, an A3 drawing set, a cut list, a priced shopping list and checks of strength, energy and moisture.', 'Ontwerp een huis in houtskeletbouw zoals ze dat in Zweden doen (<i lang="sv">träregelstomme</i>): teken of importeer een plattegrond en krijg het skelet, de balklaag en het dak, wandtekeningen, een tekeningenset op A3, een zaaglijst, een boodschappenlijst met prijzen en controles van sterkte, energie en vocht.', 'Rita eller importera en planritning och få stomme, bjälklag och tak, väggritningar, en ritningssats i A3, kaplista, inköpslista med priser och kontroll av hållfasthet, energi och fukt. Allt enligt svensk praxis.'])}</p>
<p><a class="button" href="${appUrl(up)}">${L(['Open the app', 'Open de app', 'Öppna appen'])}</a> <a class="button ghost" href="${appUrl(up, 'blank')}">${L(['Start from an empty plan', 'Begin met een lege plattegrond', 'Börja med en tom plan'])}</a></p>
<p class="note">${L(WARNING)}</p>
<h2>${L(['Start from an example', 'Begin met een voorbeeld', 'Börja med ett exempel'])}</h2>
<div class="gallery">
${EXAMPLES.map((x) => { const page = x.slug ? `${up}${folderOf(lang, x)}` : appUrl(up, x.key); return `<div class="card"><a class="pic" href="${page}"><img src="${up}gallery/${x.key}.jpg" width="640" height="400" alt="" loading="lazy"><strong>${esc(L(x.name))}</strong></a><p>${esc(L(x.short))}</p><a class="open" href="${appUrl(up, x.key)}" aria-label="${esc(fill(['{n}: open in the app', '{n}: open in de app', '{n}: öppna i appen'], { n: L(x.name) }))}">${L(['Open in the app', 'Open in de app', 'Öppna i appen'])}</a></div>`; }).join('\n')}
</div>
<h2>${L(['How it works', 'Hoe het werkt', 'Så fungerar det'])}</h2>
<ol class="steps">${STEPS.map(([h, p]) => `<li><b>${L(h)}</b>${L(p)}</li>`).join('')}</ol>`,
  });
}

/** Every file (relative to the root) → content, the texts without a translation, and the examples with a warning or an error. */
export function makePages() {
  const files = new Map(), lacking = [], pages = EXAMPLES.filter((x) => x.slug), facts = new Map(pages.map((x) => [x, factsOf(x)]));
  const add = (folder, html) => { if (files.has(`${folder}index.html`)) throw new Error(`Two pages at ${folder}`); files.set(`${folder}index.html`, html); };
  for (lang of CODES) {
    setLanguage(lang, lang === 'en' ? {} : JSON.parse(fs.readFileSync(path.join(ROOT, `app/i18n/${lang}.json`), 'utf8')));
    add(homeOf(lang), homePage());
    for (const x of pages) add(folderOf(lang, x), examplePage(x, facts.get(x)));
    lacking.push(...missing().map((s) => `${lang}: ${s}`));
  }
  lang = 'en'; setLanguage('en');
  files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...files.keys()].map((f) => `<url><loc>${SITE}${f.replace('index.html', '')}</loc></url>`).join('\n')}
</urlset>
`);
  files.set('en/index.html', `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Timber Frame Construction</title><link rel="canonical" href="${SITE}"><meta http-equiv="refresh" content="0; url=../"></head><body><a href="../">Timber Frame Construction</a></body></html>
`);
  return { files, lacking, wrong: [...facts].filter(([, f]) => f.errors.length).map(([x, f]) => `${x.key}: ${f.errors[0].text}`) };
}
/** The files in the repository that differ from the pages, and those in the language folders that are no page. */
export function stale(files) {
  const read = (f) => (fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n') : '');
  const there = CODES.filter((l) => fs.existsSync(path.join(ROOT, l))).flatMap((l) => fs.readdirSync(path.join(ROOT, l), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(ROOT, path.join(e.parentPath, e.name)).split(path.sep).join('/')));
  return { old: [...files].filter(([f, text]) => read(f) !== text).map(([f]) => f), extra: there.filter((f) => !files.has(f)) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const check = process.argv.includes('--check'), { files, lacking, wrong } = makePages(), { old, extra } = stale(files);
  for (const s of lacking) console.log(`no translation: ${s}`);
  for (const s of wrong) console.log(`an example with a warning: ${s}`);
  if (check) for (const f of [...old, ...extra]) console.log(`${f} is old: npm run pages`);
  else {
    for (const f of old) { fs.mkdirSync(path.dirname(path.join(ROOT, f)), { recursive: true }); fs.writeFileSync(path.join(ROOT, f), files.get(f)); }
    for (const f of extra) fs.unlinkSync(path.join(ROOT, f));
  }
  console.log(`pages: ${files.size} files${check ? '' : `, ${old.length} written, ${extra.length} removed`}`);
  process.exit(lacking.length || wrong.length || (check && old.length + extra.length) ? 1 : 0);
}
