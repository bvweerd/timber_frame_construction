# Plan: online ontwerptool voor houtskeletbouw (Zweden)

Stand: 2026-12-18 · fase 0 (onderzoek en plan). Basis en inspiratie: [Buildplans](https://github.com/bvweerd/Buildplans)
(parametrisch houtmodel, zaagplan, werktekeningen, handleiding, controles) en
[home_electrical_plans](https://github.com/bvweerd/home_electrical_plans) (plattegrond-editor, import, voorstel-engine
met *pinned* bewerkingen, regels als data).

## 1. Doel

Een browserapp waarin je een klein gebouw in **houtskeletbouw** (*träregelstomme*) ontwerpt zoals een Zweedse
timmerman het bouwt: je tekent of importeert de plattegrond, kiest wand-, vloer- en dakopbouw, en de app stelt het
complete regelwerk voor – stijlen, regels, overliggers, balklagen, spanten – dat je overal kunt aanpassen. Daaruit
komen tekeningen per wand, een zaaglijst, een geprijsde inkooplijst bij Zweedse bouwmarkten, een bouwvolgorde en een
controle van sterkte, stabiliteit, isolatie en vochtveiligheid.

**Doelgroep en reikwijdte.** Zelfbouwers en kleine aannemers; gebouwen tot één bouwlaag met zolder:

| Type | Zweeds | Grens (verify) | Prioriteit |
|---|---|---|---|
| Tuinhuis / berging | *friggebod* | ≤ 15 m², nok ≤ 3,0 m | MVP (bestaat al als ontwerp in Buildplans) |
| Bijgebouw / gastenhuis | *attefallshus* | ≤ 30 m², nok ≤ 4,0 m, bygganmälan + startbesked | MVP-doel |
| Garage, carport met berging, werkplaats | *garage, förråd* | bygglov | fase 5 |
| Aanbouw | *tillbyggnad* | bygglov; aansluiting op bestaande wand | fase 6 |
| Zomerhuis, kleine woning | *fritidshus, villa* | bygglov, volledige BBR-eisen | later |

Niet in de reikwijdte: meerdere verdiepingen dragend, CLT/massief hout, prefab-elementen van een leverancier,
fundering op palen of kelder. **De constructeur en de gemeente beslissen**: elke uitvoer is een *ontwerpbasis*,
"gecontroleerd tegen regel X", nooit "voldoet".

## 2. Uitvoer

| Uitvoer | Formaat | Waarvoor |
|---|---|---|
| **3D-model** | viewer (three.js) + GLB | Rondkijken, lagen aan/uit (gevel, isolatie, regelwerk), explosie per wand |
| **Plattegrond, gevels, doorsnede** | SVG/PDF, A3, 1:50 | Bygganmälan/bygglov (*planritning, fasadritning, sektionsritning*), met maten en peilen |
| **Situatieschets** | SVG/PDF, 1:200–1:500 | Afstand tot erfgrens en bestaande gebouwen (*situationsplan*) |
| **Wandtekening per wand** (*väggritning, regelritning*) | SVG/PDF, A3/A4, 1:20 | Stijlposities vanaf één hoek, openingen met hoofd-/kreupelstijl en overligger, regelmaten, plaatindeling |
| **Balklaag- en spantentekening** | SVG/PDF | Vloerbalken, plafondbalken, spanten/sparren met h.o.h., opleggingen, ankers |
| **Detailtekeningen** | SVG/PDF | Opbouw wand/vloer/dak met lagen en maten; aansluitingen (voet, dakrand, raam, hoek) |
| **Zaaglijst + zaagplan** | tabel + CSV | Per wand/element: wat uit welke plank komt (first-fit-decreasing uit Buildplans) |
| **Plaatindeling** | tekening + tabel | Gips, OSB, windscherm, råspont: platen per wand, naden op stijlen, afval |
| **Inkooplijst (BOM)** | tabel + CSV, per winkel | Hout, platen, isolatie, folie, bevestiging, beslag, kozijnen; verpakkingen afgerond; prijsindicatie |
| **Berekeningen** | rapport | Stijlen (knik), overliggers, balken, spanten, sneeuw/wind per gemeente, schijfwerking, ankers, U-waarden |
| **Bouwvolgorde / handleiding** | tekst + tekeningen | Fundering → vloer → wanden (liggend bouwen, oprichten) → dak → dicht → afwerken (Buildplans-handleiding) |
| **Controles** | paneel in de app | Elke afwijking met regel en bron; nooit stil terugzetten |
| **Uitwisseling** | JSON, DXF, IFC (later) | Plattegrond naar home_electrical_plans; DXF voor de constructeur |

## 3. Gebruikersstroom

```
1. Project       → gebouwtype (friggebod / attefall / garage / …), gemeente (→ sneeuwzone, windsnelheid, terreinklasse),
                   verwarmd of onverwarmd, winkels om te vergelijken
2. Plattegrond   → tekenen (rechthoek-sjabloon, vrij), of importeren (afbeelding/PDF, uit home_electrical_plans),
                   kalibreren; buitenwanden, binnenwanden, openingen (deur/raam uit de kozijnencatalogus)
3. Opbouw        → per soort wand/vloer/dak een opbouw kiezen uit een bibliotheek (onverwarmd 45×95, verwarmd 45×145
                   + installatieregel, …) of zelf samenstellen laag voor laag; U-waarde direct zichtbaar
4. Dak           → zadeldak / lessenaarsdak / schilddak (later), helling, overstek; spanten of sparren + nokbalk
5. Fundering     → poeren, strokenfundering of plaat (*platta på mark*); keuze bepaalt de vloeropbouw
6. Voorstel      → één klik: regelwerk van alle wanden, balklagen, spanten, ankers, plaatindeling
7. Bewerken      → stijl verschuiven of toevoegen (bv. achter een keukenkast of wc-reservoir), opening verplaatsen,
                   ander profiel; een bewerking is *pinned* en overleeft een nieuw voorstel
8. Controle      → sterkte, stabiliteit, ankers, U-waarde, vochtveiligheid, regels voor het gebouwtype
9. Uitvoer       → tekeningen, lijsten, handleiding; project opslaan (JSON) of delen (link)
```

## 4. Wat we hergebruiken

### Uit Buildplans (rekenen en tekenen aan hout)

| Onderdeel | Wat het al doet | Gebruik hier |
|---|---|---|
| `kern/geo.js` | vectoren, convexe veelhoeken, `knip`, `doordringing`, ruimte-index | ongewijzigd |
| `kern/catalogus.js` + `catalogus/*.yaml` | doorsneden, lengtes, prijzen (Byggmax/Bauhaus/Hornbach), dichtheid | uitbreiden met platen, isolatie, folies, kozijnen, ankers |
| `kern/model.js` (Bouwer) | onderdelen als geëxtrudeerde veelhoeken, schroeven/bouten, beslag, samenstellingen, meldingen | het *gegenereerde* model: elke stijl en regel is een `b.blok`, elke wand een `b.begin('wand A')` |
| `ontwerpen/tuinhuis.js` | poeren, balklaag, wanden h.o.h. 600 met hoofd-/kreupelstijl en dubbele overligger, spanten, råspont, shingles, ytterpanel | de logica wordt de eerste versie van de generatoren (`wand`, `balklaag`, `spant`) – generaliseren van rechthoek naar willekeurige plattegrond |
| `bouwstenen/` deur, raam, `kozijn.js`, dak, `isolatie.js` | kozijnen volgens de praktijk (karm, kilar, bärklossar, foder, waterslag), dakbeschot/-bedekking/druiprand, U-waarde (`uLagen`, `uGewogen`) | kozijnen en dakafwerking direct; `isolatie.js` wordt de basis van de opbouw-rekenmodule |
| `analyse/lijsten.js` | stuklijst, zaagplan (FFD over handelslengtes), bevestiging per verpakking, afwerking, kosten | ongewijzigd, plus plaatoptimalisatie (2D) |
| `analyse/controle.js`, `correcties.js` | botsing, schroeven/bouten in hout, samenhang, beslag op hout | ongewijzigd; regels per bouwdeel erbij |
| `bouwstenen/boog.js`, kas | Eurocode-rekenwerk (sneeuw/wind, γ, kmod, doorbuiging) | uitbreiden tot een rekenlaag `constructie/` |
| `uitvoer/` tekening2d, aanzicht, handleiding, viewer3d | A3/A4-bladen, aanzichten met verborgen lijnen, maatlijnen, ballonnen, deelstappen, 3D | wandtekening = aanzicht van één samenstelling; handleiding per wand |
| tools: check, snapshot, lagen, review, handleidingcheck | sweep over instellingen, gedrag bevriezen, laagrichting | zelfde aanpak; de sweep genereert plattegronden i.p.v. schuifjes |

### Uit home_electrical_plans (plattegrond en voorstellen)

| Onderdeel | Gebruik hier |
|---|---|
| Editor (`ui/canvas.js`, `edit.js`, `store.js`): modi, snappen, linialen, rooster, undo/redo, autosave, deellink | plattegrond-editor met modi **Plattegrond**, **Regelwerk** (per wand), **Dak** |
| Import (`import/detect.js`, `rooms.js`, `plan.js`): wanddetectie, kalibratie, ruimtes, pdf.js | bestaande schets/makelaarstekening als ondergrond; bij een aanbouw de bestaande woning |
| Projectmodel met `origin: 'rule:<id>'` en `pinned: true` | precies dezelfde afspraak voor gegenereerde stijlen, balken en spanten |
| Regels als YAML met bron, datum en `verify: true` | `rules/`: h.o.h., overspanningstabellen, opbouwen, sneeuwzones |
| `output/dxf.js`, rapport, printbladen, i18n | DXF-export van wanden en balklagen; rapport voor de bygganmälan |
| `generate.js` (gegenereerde huizen voor CI) | gegenereerde plattegronden voor `npm run check` |

**Uitwisseling tussen de apps.** Beide werken met dezelfde plattegrond (`walls`, `openings`, `rooms`). Een export
*naar* home_electrical_plans geeft de elektricien-app de echte wanden; een import *terug* van de leidingroutes laat
hier zien waar gaten door stijlen of een installatieregel nodig zijn (`trades.js` bestaat daar al). Formaat: de
`floors[]`-JSON van home_electrical_plans, versie in het bestand.

**Hoe we het delen.** Geen build-stap betekent geen npm-pakket in de browser. Voorstel: in fase 1 de benodigde
modules uit Buildplans **kopiëren** naar `app/js/gedeeld/` met een `HERKOMST.md` (bronrepo + commit per bestand) en
een tool `tools/gedeeld.mjs` die verschillen met de bron toont. Blijken ze stabiel, dan in een later stadium een
eigen repo `houtkern` als git-submodule (GitHub Pages ondersteunt publieke submodules) die alle drie de apps
gebruiken. Liever eerst kopiëren en leren wat echt gedeeld is dan te vroeg abstraheren.

## 5. Zweedse regels en praktijk

Uitgewerkt in `docs/zweedse-regels.md` (fase 0), elke regel met bron, datum en betrouwbaarheid. Kern:

| Onderwerp | Bron | Gebruik |
|---|---|---|
| Wetgeving en vergunning | PBL (2010:900), PBF; Boverket over friggebod/attefall | grenzen per gebouwtype, welke tekeningen de gemeente vraagt |
| Bouwregels | **BBR** (BFS 2011:6) en Boverkets nieuwe regelgeving (*Boverkets byggregler* 2025, overgangsperiode – **verify** welke versie geldt) | U-waarden, energie, vocht (hfst. 6), brand (afstanden tot erfgrens/gebouwen), toegankelijkheid |
| Constructie | **EKS** / Eurocode 0, 1, 5 met Zweedse parameters (SS-EN 1990, 1991-1-3 sneeuw, 1991-1-4 wind, 1995-1-1 hout) | lasten per gemeente, sterkteklassen C14/C24, kmod, klimaatklasse |
| Uitvoering | **AMA Hus**, Svenskt Trä (*Träguiden*, regelstommar), Gyproc-handboek, Isover/Paroc-opbouwen | h.o.h. 600 (450 onder sommige platen), stijlen 45×95/45×120/45×145/45×170, dubbele bovenregel of rachel, installatieregel 45×45, plaatnaden op stijlen |
| Vocht | BBR 6:5, **ByggaF**, Svenskt Trä | dampscherm (*ångspärr*) aan de warme kant, binnen een derde van de isolatie; geventileerde spouw achter de gevel; vindskydd |
| Kozijnen | Hus AMA, Nordiska Fönster (al in Buildplans `kozijn.js`) | karm 20 mm kleiner dan het gat, bärklossar, drevremsa |

**Regel uit de praktijk** wordt zo gemarkeerd; een waarde zonder gecontroleerde bron krijgt `verify: true` en
verschijnt in de UI als "aanname".

## 6. Datamodel

Twee niveaus, zoals home_electrical_plans: een **ontwerp** dat de gebruiker bewerkt en een **regelwerk** dat de
generatoren daaruit afleiden, met pins voor elke handmatige wijziging.

```
Project (JSON, versie)
├── instellingen   gebouwtype, gemeente → {sneeuw sk, wind vb, terrein}, verwarmd, gevolgklasse, winkels, regelset-versie
├── perceel        erfgrens, bestaande gebouwen, noordpijl (situatieschets)
├── opbouwen[]     id, soort (buitenwand/binnenwand/vloer/plafond/dak), lagen[] {materiaal, dikte, regel h.o.h.?}
├── gebouw
│   ├── fundering  soort (poeren / strook / plaat), maten, peil
│   ├── verdiepingen[]
│   │   ├── wanden[]     as (lijn), opbouw-id, hoogte, dragend?, aansluitingen (hoek, T), uitlijning (binnen/buiten/as)
│   │   ├── openingen[]  wand-id, offset, kozijn (catalogus: modulmaat, type), borstwering
│   │   ├── ruimtes[]    veelhoek, naam (voor tekening en export)
│   │   └── vloer        opbouw-id, overspanrichting
│   └── dak        vorm, helling, overstek, opbouw-id, draagwijze (spanten / sparren + nokbalk / vakwerkspanten)
└── regelwerk      gegenereerd, per element: {id, origin: 'rule:<id>', pinned?, wijziging}
    ├── wandelementen[]  per wand: stijlen, onderregel, bovenregel(s), overliggers, kreupel-/borstweringsregels,
    │                    hoekconstructie, aansluitstijlen voor binnenwanden, extra regels (*kortlingar*) voor beslag
    ├── balklagen[]      vloer/plafond: balken, randbalken, raveelbalken, opleggingen
    ├── dakconstructie   spanten/sparren, nokbalk, muurplaat, windverbanden, takstolsankare
    └── platen[]         per laag: plaatindeling met naden
```

**Wand = as + opbouw.** Een wand is een lijn met een verwijzing naar een opbouw; de dikte komt uit de lagen. Hoeken
en T-aansluitingen worden afgeleid (welke wand doorloopt, welke ertegen komt), zodat een plattegrondwijziging het
regelwerk vanzelf bijwerkt. Een pinned stijl houdt zijn afstand tot het referentiepunt dat de gebruiker koos (begin
van de wand of hart van een opening).

## 7. Generatoren (de "voorstel-engine")

Elke generator is een pure functie `(ontwerp, regels, pins) → elementen`; daarna bouwt een vertaler de elementen
met de Bouwer-API van Buildplans tot onderdelen, bevestiging en samenstellingen, zodat alle lijsten, controles en
tekeningen van Buildplans meteen werken.

1. **Aansluitingen.** Hoeken (drie-stijlhoek of California-hoek met ruimte voor isolatie), T-aansluiting
   (aansluitstijl of klossen), eindstijl tegen een bestaande wand.
2. **Stijlen.** Modulair h.o.h. 600 (of 450) vanaf de referentiehoek, zodat plaatnaden op stijlen vallen; extra
   stijlen bij hoeken, aansluitingen en openingen; een stijl die te dicht bij een andere komt vervalt (regel met
   minimum).
3. **Openingen.** Hoofdstijl + kreupelstijl(en), overligger op zijn kant (dubbel, maat uit de overspanningstabel of
   berekening), kortlingen erboven, borstweringsregel en kortlingen eronder; ruwe opening = kozijn + 20 mm.
4. **Regels.** Onderregel (bij poeren/balklaag op de vloer, bij een plaat met syllisolatie + anker), bovenregel
   (dubbel of met rachel als dakbalken tussen stijlen kunnen vallen), stoten op een stijl.
5. **Balklagen.** Balken h.o.h. 600 (of 400), maat uit overspanning × last (tabel of berekening), randbalken,
   raveling bij een trapgat of schoorsteendoorvoer, oplegging ≥ x mm.
6. **Dak.** Spanten uit Buildplans (twee sparren + bindbalk) of sparren op muurplaat en nokbalk; vakwerkspanten
   (*takstolar*) als besteld element met alleen de maten voor de leverancier; takstolsankare op elke spant.
7. **Schijfwerking en ankers.** Gips/OSB als schijf (Gyproc-tabel of EKS-methode), windverbanden in het dak, ankers
   tegen opwaaien en verschuiven (hoekankers, ankerbouten in de plaat), aantal uit de berekening.
8. **Platen.** Indeling per laag: naden op stijlen, verspringend tussen lagen, minimaal restafval; openingen
   uitgespaard.
9. **Installaties (koppeling).** Uit home_electrical_plans: dozen en leidingen → gaten in stijlen (Ø ≤ ⅓ breedte,
   in het midden), voorkeur voor de installatieregel zodat het dampscherm heel blijft.

Regels als data in `rules/`: `regelwerk.yaml` (h.o.h., minimale afstanden, hoekvarianten), `overspanning.yaml`
(tabellen per doorsnede/klasse/last, met bron), `opbouwen.yaml` (standaardopbouwen met lagen en U-waarde),
`klimaat.yaml` (sneeuw- en windwaarden per gemeente, uit EKS/Boverket), `gebouwtypen.yaml` (friggebod/attefall-grenzen).

## 8. Controles en berekeningen

| Controle | Wat | Basis |
|---|---|---|
| Stijlen | knik + druk bij dak-/sneeuwlast en wind op de wand (gecombineerd), per wand de zwaarste stijl | SS-EN 1995-1-1 § 6.3, EKS |
| Overliggers en balken | buiging, afschuiving, doorbuiging (L/300 vloer, L/200 dak), trillingen vloer | SS-EN 1995-1-1, EKS |
| Spanten | sparren, bindbalk, verbinding (spikplåt/bout), spatkracht | Buildplans-spant + EN 1995 |
| Stabiliteit | horizontale windlast → schijven → ankers; voldoende schijflengte per richting | EKS, Gyproc |
| Ankers | opwaaien en schuiven per hoek/wand tegen eigen gewicht | SS-EN 1991-1-4 |
| Oplegging | dwarsdruk op onderregel (kc,90) onder zwaar belaste stijlen | SS-EN 1995-1-1 § 6.1.5 |
| U-waarde | per opbouw met regelaandeel (`uGewogen`), ramen en deuren; vs. BBR-eisen voor het type | BBR 9 / EN ISO 6946 |
| Vocht | dampscherm aan de warme kant en binnen ⅓; spouw geventileerd; geen dampdichte laag buiten | BBR 6:5, ByggaF |
| Brand | afstand tot erfgrens/buren (4,5 m / 8 m-regels), anders brandwerende gevel | BBR 5 (verify) |
| Gebouwtype | friggebod/attefall: oppervlak, nokhoogte, afstand tot erfgrens; anders "bygglov nodig" | PBL, Boverket |
| Geometrie | botsing, elk onderdeel vast, schroeven/spijkers in hout, plaatnaad op een stijl | Buildplans `controle.js` |
| Catalogus | alleen koopbare materialen; ontbrekend artikel = fout | beide repo's |

**Rekenkern.** Een eigen laag `constructie/` met lasten (`lasten.js`: eigen gewicht uit het model, sneeuw sk·μ·Ce·Ct,
wind qp(z)), combinaties (`combinaties.js`: EKS-factoren, gevolgklasse) en toetsen (`hout.js`: buiging, knik, dwarsdruk,
doorbuiging met kdef). Elke toets geeft `{benutting, formule, invoer, bron}`, zodat het rapport de berekening
uitschrijft en een constructeur hem kan nalopen. Validatie tegen gepubliceerde voorbeelden (Svenskt Trä
dimensioneringsvoorbeelden, overspanningstabellen) in `tools/rekencheck.mjs`.

## 9. Techniek

Zelfde aanpak als beide repo's: **ES-modules, geen build-stap, geen framework**, GitHub Pages, libraries via een
importmap (three.js, js-yaml; pdf.js lazy voor import). De hele pijplijn draait zonder DOM, zodat Node honderden
gegenereerde gebouwen kan doorrekenen.

```
project JSON ─► generatoren (regelwerk, pins behouden) ─► Bouwer (Buildplans-model) ─► correcties ─► constructie/
                                                                                    ─► lijsten ─► controle ─► uitvoer
```

### Lagen

| Laag | Map | Inhoud |
|---|---|---|
| 0 kern | `app/js/kern/` | `geo.js` (uit Buildplans), plattegrondgeometrie (uit home_electrical_plans `geom.js`), eenheden |
| 1 data | `app/js/data/` | catalogus en regels laden, projectmodel (versie, migratie, ids, pins), taal |
| 2 model | `app/js/gedeeld/` | Bouwer, beslagvorm, bouwstenen (kozijn, deur, raam, dak, isolatie) – gekopieerd uit Buildplans |
| 3 import | `app/js/import/` | afbeelding/PDF, detectie, kalibratie, import uit home_electrical_plans |
| 3 genereer | `app/js/genereer/` | aansluitingen, wand, opening, balklaag, dak, ankers, platen; `naarBouwer.js` |
| 4 constructie | `app/js/constructie/` | lasten, combinaties, toetsen, schijfwerking, bouwfysica (U, damp) |
| 5 analyse | `app/js/analyse/` | correcties, controle, lijsten (zaagplan, plaatindeling, BOM, kosten) |
| 6 uitvoer | `app/js/uitvoer/` | plattegrond, gevels, doorsnede, wandtekening, balklaag, details, handleiding, 3D, DXF, rapport |
| 7 app | `app/js/app/` | editor (modi plattegrond/regelwerk/dak/3D), panelen, opslag, deellink |

`import` en `genereer` importeren elkaar niet. `npm run lagen` bewaakt dit, zoals in beide repo's.

### Mappen

```
timber_frame_construction/
├── index.html                ← landingspagina, link naar de app
├── app/                      ← de webapp (index.html, css/, i18n/, js/ zoals hierboven)
├── catalogus/                ← virke, platen, isolatie, folies, bevestiging, beslag, kozijnen (YAML, bron + datum)
├── rules/                    ← regelwerk, overspanning, opbouwen, klimaat, gebouwtypen (YAML, bron + verify)
├── docs/                     ← plan, zweedse-regels, regelwerk-regels, architectuur, woordenlijst NL/SV/EN
└── tools/                    ← check, snapshot, lagen, rekencheck, gedeeld, review, ui
```

## 10. Kwaliteitsbewaking

| Commando | Wat |
|---|---|
| `npm run check` | gegenereerde plattegronden (rechthoek, L, T, met binnenwanden) × gebouwtypen × opbouwen × daken: geen excepties, standaard geen rode meldingen, alles uit de catalogus, pins blijven staan, een tweede run geeft hetzelfde |
| `npm run snapshot` | gedrag van vaste voorbeeldgebouwen bevroren (regelwerk, lijsten, meldingen, tekeningen) |
| `npm run rekencheck` | toetsen tegen gepubliceerde rekenvoorbeelden en tabellen |
| `npm run lagen` | laagrichting, cycli, functies ≤ 150 regels |
| `npm run gedeeld` | verschillen tussen `app/js/gedeeld/` en de bron in Buildplans |
| `npm run vertaling` / `npm run ui` | elke UI-tekst vertaald; Playwright-rooktest zonder consolefouten |
| `node tools/review.mjs <voorbeeld>` | 3D uit vier hoeken, alle tekeningen, sweep van één voorbeeld; beelden zelf bekijken |

**Referentiegebouw.** Het tuinhuis uit Buildplans (standaardinstelling) is het eerste referentieontwerp: het
regelwerk dat de generatoren voor dezelfde rechthoek maken, moet gelijk zijn aan dat van `tuinhuis.js` (of de
afwijking wordt bewust en met uitleg vastgelegd).

## 11. Fasen

| Fase | Inhoud | Klaar als |
|---|---|---|
| **0 Onderzoek en plan** | dit plan, `zweedse-regels.md` met bronnen, woordenlijst, eerste `rules/` en catalogusuitbreiding (platen, isolatie, folie, ankers), keuze delen/kopiëren vastleggen | bronnen per regel; open vragen beantwoord |
| **1 Kern + rechthoek** | gedeelde modules overnemen, projectmodel, generator voor een rechthoekig gebouw op poeren met zadeldak (uit `tuinhuis.js`), 3D, stuklijst, zaagplan, BOM | het friggebod-referentiegebouw is gelijk aan Buildplans; `check` en `snapshot` groen |
| **2 Plattegrond-editor** | tekenen van wanden en openingen (editor uit home_electrical_plans), binnenwanden, hoeken en T-aansluitingen, opbouwbibliotheek, U-waarde | een L-vormig attefallshus met binnenwanden genereert zonder fouten |
| **3 Bewerken met pins** | modus Regelwerk: stijl toevoegen/verschuiven/verwijderen, profiel wijzigen, extra regel; pins overleven een nieuw voorstel; meldingen bij een gebroken regel | 300 gegenereerde gebouwen met willekeurige pins: niets verloren |
| **4 Constructie** | lasten per gemeente, toetsen stijl/overligger/balk/spant, schijfwerking, ankers, rekenrapport | `rekencheck` tegen gepubliceerde voorbeelden; standaardopbouwen halen het in alle sneeuwzones of melden duidelijk wat nodig is |
| **5 Tekeningen en documenten** | wandtekeningen, balklaag, spanten, details, plattegrond/gevels/doorsnede/situatie voor de bygganmälan, handleiding, plaatindeling, DXF | een attefallshus levert een complete set A3-bladen die op de pagina past |
| **6 Varianten** | plaat op grond, strokenfundering, lessenaarsdak, vakwerkspanten (bestelmaat), garage/werkplaats met grote overspanning, aanbouw tegen een bestaande wand | elk type als voorbeeld in de galerij |
| **7 Koppelingen** | export/import met home_electrical_plans (wanden ↔ leidingen, gaten in stijlen), import van een afbeelding/PDF als ondergrond | het voorbeeld uit home_electrical_plans komt heen en terug zonder verlies |
| **8 Vertalingen en afronding** | UI in Engels, Zweeds en Nederlands; galerij; landingspagina | `vertaling` en `ui` groen in alle drie talen |

## 12. Risico's

| Risico | Aanpak |
|---|---|
| Gebruikers zien de uitvoer als goedgekeurd constructief ontwerp | Overal "ontwerpbasis"; rekenrapport met formules en invoer voor de constructeur; geen "voldoet" |
| Regelgeving verandert (nieuwe Boverket-regels 2025, overgangsperiode) | Regels als data met versie en datum; regelset-versie in het project |
| Normen zijn betaald (EKS is gratis, SS-EN niet, AMA niet) | Gratis bronnen eerst (EKS, Boverket, Svenskt Trä, fabrikantenhandboeken); onzekere waarden `verify: true` |
| Willekeurige plattegronden maken de generator ingewikkeld | Eerst rechthoek en orthogonale wanden; schuine wanden pas als de rest stabiel is |
| Gedeelde code loopt uit elkaar | Herkomst per bestand en `npm run gedeeld`; later een gedeelde kern als submodule |
| Prijzen en assortiment veranderen | Catalogus met bron en datum per prijs; "indicatief" |
| Prestaties in de browser bij een heel gebouw (duizenden onderdelen) | Ruimte-index voor botsing, instanced rendering in three.js, controles per wand cachen |

## 13. Open beslissingen

1. **Taal van code en docs.** Voorstel: Nederlands, zoals Buildplans, omdat het grootste deel van de code daaruit
   komt (identifiers als `doorsnede`, `samenstelling`). UI Engels standaard, Zweeds en Nederlands als vertaling.
   Alternatief: Engels zoals home_electrical_plans, dan moet de gedeelde code vertaald worden.
2. **Delen of kopiëren** van de Buildplans-kern (§4): eerst kopiëren met herkomst, later een submodule?
3. **Eerste doelgebouw.** Voorstel: verwarmd attefallshus 30 m² op poeren of plaat met zadeldak – groot genoeg om
   alle generatoren nodig te hebben, klein genoeg om af te krijgen.
4. **Vakwerkspanten**: alleen bestelmaat voor de leverancier, of zelf rekenen? Voorstel: bestelmaat; zelf rekenen
   alleen voor traditionele spanten en sparren.
5. **Plaats in het ecosysteem**: blijft Buildplans' `tuinhuis` daar bestaan of verwijst het later naar deze app?
