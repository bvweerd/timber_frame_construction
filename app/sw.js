// The service worker of the app on its own site: after the first visit it works without internet (docs/architecture.md, Offline).
// Every page keeps the version it started with. A new version is fetched as a whole beside the old one, every file checked against
// its hash, and is what the next page gets. Only files of this site in the folders of the list are answered here; other hosts
// and everything else go to the network as if this worker were not there. It never touches localStorage.
// tools/offline.mjs makes sw.js of the site from tools/worker.js and the list of files; tools/worker.js is the same in every app
// (npm run common). To switch it off for everybody: copy tools/sw-off.js over sw.js.
const FILES = {
  // files: made by tools/offline.mjs
  'app/app.webmanifest': '0792621cef7f102f9b68',
  'app/css/app.css': 'f07d79872e0da1e84b8b',
  'app/i18n/nl.json': 'dc1c5cf6969a43ecd763',
  'app/i18n/sv.json': '90039d8d7cf3d11d2bc9',
  'app/icons/192.png': 'a50ae44a4c64c59627df',
  'app/icons/512.png': 'ffd5accfa6f88ea01e0d',
  'app/icons/apple-180.png': '10c00e6c1c6e11fe2c50',
  'app/icons/maskable-512.png': '4a2261754372beb1cebb',
  'app/index.html': 'a0e051d46f56c55cc6af',
  'app/js/analysis/brief.js': 'c14921177322abc547c0',
  'app/js/analysis/budget.js': 'd6aedde5ff3e0c6850eb',
  'app/js/analysis/carbon.js': '1b7961bd09149a3ba47b',
  'app/js/analysis/checks.js': '4f6202218b21c01c8eaf',
  'app/js/analysis/deliveries.js': 'c823c6f17aeff4885c7c',
  'app/js/analysis/fixes.js': '3e876bb6744fd4b6c26d',
  'app/js/analysis/index.js': '97eb1862897b4d40e527',
  'app/js/analysis/lists.js': '60b559e7cacc27a29015',
  'app/js/analysis/progress.js': '1cea070e58c8735de7c5',
  'app/js/analysis/purchase.js': '513d80f64e8f9151a552',
  'app/js/core/builder.js': 'fb45099908d43bd5d73b',
  'app/js/core/buildups.js': '2e1256dcb321c1851ef3',
  'app/js/core/catalog.js': '316a374dba755ccb90c3',
  'app/js/core/finishes.js': '2ca97c6d8387f17ac48a',
  'app/js/core/furnish.js': '7f8539ac2066089715ed',
  'app/js/core/furnishplan.js': '0276441f722022012396',
  'app/js/core/geom2d.js': '0be1fbeb50691d53195f',
  'app/js/core/geometry.js': 'a64cab370d0718759a74',
  'app/js/core/ground.js': '703a5fe12d06726b8ee4',
  'app/js/core/model.js': '3be13f6b185773770b36',
  'app/js/core/numbers.js': '21aaad9ea2211087d064',
  'app/js/core/objects.js': '1c74fd1cf56f19617c6f',
  'app/js/core/planedit.js': 'd7b431cea4badf03178a',
  'app/js/core/plot.js': '8ea051842a0c7660b963',
  'app/js/core/project.js': 'd62cbc7e292bfbe6910c',
  'app/js/core/roles.js': 'eebefab49841f4bf5b3c',
  'app/js/core/rounding.js': '2fdad4677809f4ca6338',
  'app/js/core/sanitize.js': '98db3c0ca3cbbedebed7',
  'app/js/core/saunaplan.js': '8c01f38d5151965bf711',
  'app/js/core/steporder.js': '49dcb3c8d8cf3f45d238',
  'app/js/generate/carport/frame.js': 'fde311905813ba00272f',
  'app/js/generate/carport/geometry.js': '4e52a3fc1a069c46f1a8',
  'app/js/generate/carport/index.js': '74d23f6036f36bc70da2',
  'app/js/generate/carport/input.js': '48fd0c7be04915dde64f',
  'app/js/generate/carport/joints.js': '832386aa3f3843fc850c',
  'app/js/generate/carport/sizing.js': '01dfac6a6eed57f4149c',
  'app/js/generate/cladding.js': '3390d2af344fd0a29c23',
  'app/js/generate/common.js': 'e0b7ccff67a781b36131',
  'app/js/generate/fixings.js': '1abdaa4d29739ee0ad6e',
  'app/js/generate/foundation.js': 'f3b7b00971e48bdb52f6',
  'app/js/generate/house/attictruss.js': '370210f86d0cfb5f5b53',
  'app/js/generate/house/basement.js': '10cd1e3d446db9e39805',
  'app/js/generate/house/bracing.js': '4b78c3b9874095c1719e',
  'app/js/generate/house/ceilingbattens.js': 'b3e98faa17b5ec6b6e65',
  'app/js/generate/house/ceilingline.js': 'd423b4d1a30e9a4248a1',
  'app/js/generate/house/ceilingtie.js': 'edd985386d22026001a8',
  'app/js/generate/house/chimneybay.js': '7f0be2caf8a1d4dd3be9',
  'app/js/generate/house/chordbearing.js': '122b5c3ed18013f2ea2d',
  'app/js/generate/house/collar.js': '7ded714cde0cde127cf8',
  'app/js/generate/house/conduits.js': 'f00e9d402a2efe05c847',
  'app/js/generate/house/connections.js': '29b08f670a8cdd3f4dcf',
  'app/js/generate/house/consumers.js': 'c0e5a5329cef691f4ce6',
  'app/js/generate/house/cooker.js': '0a90ddd20a1a29c612af',
  'app/js/generate/house/cornerboards.js': '160c30eeed0f96594013',
  'app/js/generate/house/crawl.js': 'cc7b73cb62a43af69cc4',
  'app/js/generate/house/crawlblocks.js': 'a1270d6bfd26a851f89f',
  'app/js/generate/house/crawlinner.js': '315bd45411bff6dbc59d',
  'app/js/generate/house/crawlload.js': '2ecc3ec01e81ddcd9ada',
  'app/js/generate/house/crawlwalls.js': 'b1dbfc05bb52c13307aa',
  'app/js/generate/house/crossplate.js': 'edfa45c65203805d29fe',
  'app/js/generate/house/diaphragm.js': 'e093ea8815d4852a17f0',
  'app/js/generate/house/dormer.js': '768db0e0cb3f26f713f1',
  'app/js/generate/house/drainage.js': 'f0207be0ccd5c2775dae',
  'app/js/generate/house/ducts.js': 'd4db07b5629aee30be13',
  'app/js/generate/house/eavescladding.js': '9eb7add9ed0c9d7880cf',
  'app/js/generate/house/eavesfinish.js': '7a1119a9a45a4dd8333c',
  'app/js/generate/house/edgeacross.js': '0cae66f1dc277d75cac7',
  'app/js/generate/house/electrical.js': 'f20a4427c55fbc3f8222',
  'app/js/generate/house/endstuds.js': 'bcd506dfe674188ed863',
  'app/js/generate/house/escape.js': '17928099677b195df3af',
  'app/js/generate/house/exhaustpump.js': '60e6975a1871f61e2537',
  'app/js/generate/house/facade.js': '2a39049979971ea09f2e',
  'app/js/generate/house/fire.js': 'a5cc71df0ebcf86598f9',
  'app/js/generate/house/fittings.js': 'd742122d0576b06338f0',
  'app/js/generate/house/floorbeam.js': '58446f24bce3658383aa',
  'app/js/generate/house/floorceiling.js': '32d7991b3975a16e96af',
  'app/js/generate/house/floorgeom.js': 'a86ffbc185af8d881fdb',
  'app/js/generate/house/floorheating.js': 'a4d38e70553d4cb2b668',
  'app/js/generate/house/floorload.js': 'e04af714505e32259fd6',
  'app/js/generate/house/floorparts.js': 'ac92bb06ace6da91ed3b',
  'app/js/generate/house/floorstraps.js': 'efae3cb2275da2db8a56',
  'app/js/generate/house/floorties.js': 'c8e0469cdd35a2d055cd',
  'app/js/generate/house/footpost.js': 'c2f0c835c4316a16e675',
  'app/js/generate/house/frame.js': 'd69c02d71dbe7bf25682',
  'app/js/generate/house/freeposts.js': 'cba31303314c5f5cf34c',
  'app/js/generate/house/gabledormer.js': '54bc2d11d48501ce8894',
  'app/js/generate/house/gableframe.js': '289ac240370ef2825ef4',
  'app/js/generate/house/gablewarm.js': 'df1c28fb2d0afd25da2e',
  'app/js/generate/house/groundwork.js': '6ce3bff6ae1e92575895',
  'app/js/generate/house/hatchframe.js': '783e876f2bc57e3703a5',
  'app/js/generate/house/headerpack.js': '2b761cea85284f542992',
  'app/js/generate/house/heatedfloors.js': '723c17d35e3c6b4c41ee',
  'app/js/generate/house/heatingfill.js': '52c21c462c65cb21262a',
  'app/js/generate/house/heatinglayout.js': '67434f024996c16fbf25',
  'app/js/generate/house/heatingpipes.js': 'a1b6804a24cb00ccf496',
  'app/js/generate/house/hipl.js': '89c1ca59a612b43f9f2f',
  'app/js/generate/house/hipposts.js': '9740535284ceed224ad1',
  'app/js/generate/house/hiproof.js': '272e49aa3995a20bbf0e',
  'app/js/generate/house/holddowns.js': '807e6b6ed9f016943ae9',
  'app/js/generate/house/index.js': '340da9c998537fdfc467',
  'app/js/generate/house/joints.js': 'ddbf6f1d9cd743f1dcf5',
  'app/js/generate/house/kingends.js': '28705b06d9872716e126',
  'app/js/generate/house/kneeframe.js': 'dbed15824ded8df74be0',
  'app/js/generate/house/landings.js': 'e6984b1ee04f914ef166',
  'app/js/generate/house/layers.js': 'ea465d37445d39192e4b',
  'app/js/generate/house/leanbeam.js': 'e1ec25e262dd7596f027',
  'app/js/generate/house/leanledger.js': '0442a4fa23ee9b093174',
  'app/js/generate/house/leanrafters.js': 'b88b6eedb655c359fd14',
  'app/js/generate/house/leanto.js': '8de82c857ce22efb4b64',
  'app/js/generate/house/leanwall.js': '5bb9ff2a1f55f2728a4e',
  'app/js/generate/house/leanwarm.js': '53d0cc7985ce44551af0',
  'app/js/generate/house/loadbook.js': '39337bf380acaaac3dc6',
  'app/js/generate/house/loadpath.js': 'fab9603b75b52a42df2f',
  'app/js/generate/house/loft.js': '91d4a29f35dd1b226d7b',
  'app/js/generate/house/loftfloor.js': '0501317836aba3ae0d49',
  'app/js/generate/house/loftladder.js': '77c44b413f2a234e0bb0',
  'app/js/generate/house/lookout.js': 'bfc2b73e2f47fc2f7203',
  'app/js/generate/house/meterroom.js': 'd19d2e3aec19c88b3d62',
  'app/js/generate/house/monorafters.js': 'ea33ff936826ca914025',
  'app/js/generate/house/monoroof.js': 'f9779133185e25c01c3f',
  'app/js/generate/house/nailers.js': '37fffe63fd537a778103',
  'app/js/generate/house/nailplates.js': '96ce94fd9a38e321b909',
  'app/js/generate/house/openings.js': 'cdc00b7bcd8d6ab9d319',
  'app/js/generate/house/openingtrim.js': 'f69b9c9c50a06039cf6c',
  'app/js/generate/house/outdoorunit.js': 'a18832feb5a52aa6b939',
  'app/js/generate/house/overhang.js': '61c632f9b7af8e268958',
  'app/js/generate/house/ownsupply.js': '850f72f8ab2ecd22a647',
  'app/js/generate/house/paint.js': '99040c0b8040177a3648',
  'app/js/generate/house/physics.js': '0bd1c87ea17e59ba804c',
  'app/js/generate/house/piers.js': '565cc00712076ade9175',
  'app/js/generate/house/pipes.js': 'df7d0c504c76558ea263',
  'app/js/generate/house/plan.js': '98efa87d42f3679f52f9',
  'app/js/generate/house/planks.js': '941b22b493d1de213168',
  'app/js/generate/house/plotcheck.js': '994009828eb2b615ed1d',
  'app/js/generate/house/rafternotch.js': 'd6d5f9df60b3bece4a4f',
  'app/js/generate/house/rafterparts.js': 'dc4046514ea9fff5614b',
  'app/js/generate/house/railing.js': '1162b31463bd14d77bcb',
  'app/js/generate/house/raketops.js': '35ea2332886192dfc7e4',
  'app/js/generate/house/ridgebeam.js': 'c77a1d43b5c43259e27c',
  'app/js/generate/house/ridgecaps.js': '6cfb39a4677495caa54d',
  'app/js/generate/house/rimblocks.js': 'a4345715567f8e312c45',
  'app/js/generate/house/risers.js': '371dc72bc2c632602cea',
  'app/js/generate/house/roof.js': '7e1bcd7aa955f4296f5a',
  'app/js/generate/house/roofgable.js': 'c0c358b2d99b53e89760',
  'app/js/generate/house/rooflayers.js': 'f7340e2425c5ca070aae',
  'app/js/generate/house/roofplan.js': '09411dc3eff61ea83900',
  'app/js/generate/house/roofsafety.js': '3db570893a511d941772',
  'app/js/generate/house/roofsurface.js': 'f60a72c0efcc9822eca9',
  'app/js/generate/house/roofwindow.js': '97e9a82fc2a35a619650',
  'app/js/generate/house/rooms.js': '494f8cc6c2b36114d1cd',
  'app/js/generate/house/roomtruss.js': 'b1620c107785e6b75471',
  'app/js/generate/house/sauna.js': '2899b076886600c732d5',
  'app/js/generate/house/saunaair.js': 'd6ea1c16a06c68a66005',
  'app/js/generate/house/saunaescape.js': '3a6da6b0e2bc70cb155e',
  'app/js/generate/house/screens.js': 'bbe75aa0370628df1a75',
  'app/js/generate/house/seatplate.js': '3fac9a6b43d89b3a762f',
  'app/js/generate/house/servicefrost.js': '1c168c07a8c937dd8efc',
  'app/js/generate/house/services.js': 'd57f4c9f9b100763e413',
  'app/js/generate/house/setback.js': '3d9a1e20b6d55adbeeb3',
  'app/js/generate/house/sheetframe.js': 'fe38e924adc0e82e4ccd',
  'app/js/generate/house/showerheat.js': 'ae7d9ca6b38e5eb68e35',
  'app/js/generate/house/sitetruss.js': 'dc527b905a0cb6cf0c37',
  'app/js/generate/house/slab.js': 'b662b2285ef5f25b5d99',
  'app/js/generate/house/slabbeams.js': '6a16248074c697600f74',
  'app/js/generate/house/slabpads.js': '0f1747f3102b2f568b12',
  'app/js/generate/house/slope.js': '87422a69ac3badde7e8f',
  'app/js/generate/house/solar.js': 'dda5be42ce1db05d1496',
  'app/js/generate/house/sound.js': '1831e9c0365dd2652e8a',
  'app/js/generate/house/stability.js': 'baa953242f3f73ccca16',
  'app/js/generate/house/stairdoors.js': '517d7cf769150313fd28',
  'app/js/generate/house/stairflight.js': '52e494305991686431b5',
  'app/js/generate/house/stairheadroom.js': '7777c951542efdded5fe',
  'app/js/generate/house/stairquarter.js': '23f6234b4be3a38188e6',
  'app/js/generate/house/stairrail.js': 'ace1f82a2a593a922bc8',
  'app/js/generate/house/stairs.js': 'e2f7b097ea4fa2a98268',
  'app/js/generate/house/stairstep.js': '930905a652de80bc45c0',
  'app/js/generate/house/stairwall.js': '3a5e129fe9765cbdbfb3',
  'app/js/generate/house/stairwinder.js': '28b13def28498aecac5f',
  'app/js/generate/house/stepgable.js': '871aea2219114076048d',
  'app/js/generate/house/steps.js': '83fc65faf2628104b8fe',
  'app/js/generate/house/stepwall.js': '2e448283e9f2f96c5416',
  'app/js/generate/house/storey.js': 'ebddf59a0bedea9d6c18',
  'app/js/generate/house/stove.js': 'a576095a47311da7e4a6',
  'app/js/generate/house/studends.js': '540b048c3ad8fef37bfb',
  'app/js/generate/house/studloads.js': '19622fd5af41ca98cc9d',
  'app/js/generate/house/studsplice.js': 'a88f29e285cfe8c07e23',
  'app/js/generate/house/suction.js': '6d6d89a7c2410e8f2260',
  'app/js/generate/house/terrace.js': '9700452b7ecbdfa3eb35',
  'app/js/generate/house/tieroof.js': 'c23cef3169209d732886',
  'app/js/generate/house/toescrews.js': '6d2bd7738cb133bf334f',
  'app/js/generate/house/trussbearing.js': 'fe33f5b2ded398b005a0',
  'app/js/generate/house/trussorder.js': '28a8ee05eaa6be2f154c',
  'app/js/generate/house/trussshape.js': '85402574f40d7668ed71',
  'app/js/generate/house/trusstexts.js': 'c1be46506196c672cb60',
  'app/js/generate/house/valley.js': 'cc9a106734cfc6087e2e',
  'app/js/generate/house/verge.js': '1a08273ba209b690402f',
  'app/js/generate/house/wallblocks.js': 'faf415f2e24575d3d741',
  'app/js/generate/house/wallfeet.js': '0e8b8a1e8a98b207527e',
  'app/js/generate/house/wallfix.js': '783801274ddbee3b5e6d',
  'app/js/generate/house/walltops.js': 'fded37a2a0147f5294a0',
  'app/js/generate/house/warmattic.js': 'e816df9bc26d98271285',
  'app/js/generate/house/warmbuildup.js': 'c203a0c2b2cec078bf10',
  'app/js/generate/house/warmframe.js': 'bb4f6ca36a0a12d4820b',
  'app/js/generate/house/warmstep.js': 'a75a2e0c4f8bb48a3a8e',
  'app/js/generate/house/waterpressure.js': 'b8f293681f305e449f00',
  'app/js/generate/house/wetfloor.js': 'e583e78c024ddd7db165',
  'app/js/generate/house/wetlining.js': '6a860c960c923ba49230',
  'app/js/generate/house/wetrooms.js': 'b9a705ceefe514c5ef42',
  'app/js/generate/house/windbeam.js': '862ca470f59a7554de55',
  'app/js/generate/house/windbracing.js': '504b5275daba7deaac77',
  'app/js/generate/house/windowrules.js': 'cb4c28698b769bec5e11',
  'app/js/generate/index.js': '1846faeaba6730f64d49',
  'app/js/generate/layout.js': 'f5c3664cf9b4c98b9e78',
  'app/js/generate/roof.js': 'd28b3d5c221e9991e664',
  'app/js/generate/shedwind.js': '95262278706299c011b2',
  'app/js/generate/summary.js': '60685cfbcae83d341600',
  'app/js/generate/walls.js': '4754d4628b9384eb6ab0',
  'app/js/import/detect.js': 'dab1e09e3caa4a472edd',
  'app/js/import/electrical.js': '019d4198f0ce123e9e39',
  'app/js/import/generate.js': '535373b2e73ec3cf5ee7',
  'app/js/import/geom2d.js': '2a05255e983c4f91a4b2',
  'app/js/import/rooms.js': '2c9395ca648182529f46',
  'app/js/output/basementdrawing.js': 'dada39badb7025da0a56',
  'app/js/output/buildupdrawing.js': 'a626f058a30c8dd918ab',
  'app/js/output/carbontable.js': 'e50cd59a04a253943d8d',
  'app/js/output/carportdrawing.js': 'f323dce7f9956d745c8c',
  'app/js/output/ceilingplan.js': '72e4c96fd136bead7e8b',
  'app/js/output/csv.js': '4f96770ac483511c0c42',
  'app/js/output/detailkit.js': '70aea5df47379586d820',
  'app/js/output/details.js': '75eb4d06573e3aa24b4c',
  'app/js/output/dormerdrawing.js': '1cb00eae184dd7f49cce',
  'app/js/output/dxf.js': 'f45e6953a21f65a8b529',
  'app/js/output/elevation.js': '634821f80d2eadd7f238',
  'app/js/output/existingdetails.js': 'c2d0bb9bf1ee9d2a9f49',
  'app/js/output/fallsymbol.js': '74576d2efca35f4ad5b9',
  'app/js/output/foundationdetails.js': '1f21410217640e722e70',
  'app/js/output/framingplan.js': 'a345710f7f043710cd24',
  'app/js/output/gabledrawing.js': '04c30fae7eb4b76ae341',
  'app/js/output/groundplan.js': '9400584bf60b171378c5',
  'app/js/output/hatchsymbol.js': '6f76a23eafd10e050dc0',
  'app/js/output/heatingplan.js': 'e53b810ec0546a0ddd2e',
  'app/js/output/ifc.js': 'd0b6210a9efc0a2026f7',
  'app/js/output/ifcclasses.js': '3d1c682be1b3916751b8',
  'app/js/output/junctiondetails.js': 'e5835c087f0ca5cb219b',
  'app/js/output/kneedetail.js': 'e05fdac5ce2fdeaae36e',
  'app/js/output/loftdetails.js': 'd98c69caf79cded6eee4',
  'app/js/output/nailing.js': 'e560ffd9698b0a5c08ab',
  'app/js/output/permitdoc.js': '292e4e7c0d785ac9dfbd',
  'app/js/output/permitplan.js': 'd8511f8a92c502659a7d',
  'app/js/output/permitset.js': '512d33ec13bea448a34b',
  'app/js/output/permitsite.js': '5c4e5e416bc8257740a7',
  'app/js/output/permitviews.js': 'ec5a195decaee23bc2f5',
  'app/js/output/plandrawing.js': 'ad6119b5bc6adeaf05ce',
  'app/js/output/planframe.js': 'dfc4136c8a7c3152fff0',
  'app/js/output/project2d.js': '26deee57930f780bb1d9',
  'app/js/output/report.js': 'ca71e30ccaaff5ac10a2',
  'app/js/output/roofdetails.js': '1b6aa6b5ed51e8387cea',
  'app/js/output/saunadrawing.js': '434aca02e934f28507d6',
  'app/js/output/servicesplan.js': 'f4ee28648b7d428f075c',
  'app/js/output/settingout.js': '7f0d900efb71e74366b4',
  'app/js/output/sheddetails.js': '1a8f4bdd7eeab81437da',
  'app/js/output/sheets.js': '18d3daa22bc975129bd3',
  'app/js/output/slabplan.js': '461c19a6a73cfd6ce033',
  'app/js/output/stairdrawing.js': 'a74ae611ddc8c585af35',
  'app/js/output/stepfile.js': '0627570f33cbf16bc6ab',
  'app/js/output/stovedetails.js': 'e184b7a469ac3d5e9533',
  'app/js/output/structuredetails.js': 'd4afde0a17e9a6856ae5',
  'app/js/output/surfaces3d.js': 'c4d1fe32c4c075392343',
  'app/js/output/svgkit.js': '5f42f509f03de6f0391b',
  'app/js/output/tables.js': 'ec1ef9c391b6f0e7f221',
  'app/js/output/terracedrawing.js': '067c7229254db5c62499',
  'app/js/output/trussdrawing.js': '4e6c110986e8c21144f0',
  'app/js/output/viewer3d.js': '0d034861ddfa5444dcb2',
  'app/js/output/walkscene.js': 'f0aa993d520b95a05989',
  'app/js/output/walkspace.js': 'f41bf918db36a1a6f166',
  'app/js/output/walldetails.js': '16a598e9edf0cdaaa408',
  'app/js/output/walldrawing.js': '09b8e79fbaa8c2ba581a',
  'app/js/output/wallmarks.js': '69b78df6f2716c5e99c3',
  'app/js/output/windowschedule.js': '056e5164de3c1d63987a',
  'app/js/physics/energy.js': '60befdb5f01bb2e3527b',
  'app/js/physics/heating.js': '0ce356fd1ee7399cc287',
  'app/js/physics/thermal.js': '9d08ca6384454fb5280f',
  'app/js/structure/canopy.js': '1fd3b893ace516e577b4',
  'app/js/structure/continuous.js': '6c053911be9a9cf5715c',
  'app/js/structure/elastic.js': 'f3a1c3326887dd9ca244',
  'app/js/structure/frame.js': '64041f870ab40f3ed8bb',
  'app/js/structure/groundwall.js': '34de39951e306f016562',
  'app/js/structure/loads.js': '99eb5a096ad1e02228b0',
  'app/js/structure/members.js': '360a27237815931dce7b',
  'app/js/structure/nailplate.js': '27efc3972cc4a6ef5689',
  'app/js/structure/notch.js': '6f1cd400335216ce8b38',
  'app/js/structure/racking.js': 'cc7f0ca67dd7be965642',
  'app/js/structure/screws.js': '86b78562390101edadc6',
  'app/js/structure/timber.js': '1b287ef8b2b547de7db9',
  'app/js/structure/truss.js': '7b9aedaba1ff276fa0bc',
  'app/js/ui/ar.js': '9741ea418bfb4877e3ba',
  'app/js/ui/budgettab.js': 'acfd1cade7be753c979b',
  'app/js/ui/chrome.js': 'c903f1884424e8e60334',
  'app/js/ui/common/align.js': 'fc24ec10f6ed806b3526',
  'app/js/ui/common/ar.js': 'b4821d172976fd6cf1b1',
  'app/js/ui/common/arstage.js': '5299035d68d18bb7d028',
  'app/js/ui/common/cloud.js': '1a8bdd5f0aac23c37ca4',
  'app/js/ui/common/cloudmenu.js': 'dcc169dd0a1a9df7b7b5',
  'app/js/ui/common/cloudsync.js': 'cf3c35c5c963d16c1f4b',
  'app/js/ui/common/direct.js': 'a6c7718cfd2ff62ff756',
  'app/js/ui/common/host.js': 'df95cf68a6eccd274e87',
  'app/js/ui/common/i18n.js': '3b2725936cf5e6446943',
  'app/js/ui/common/icons.js': '012ee3c63f8a47ce4f38',
  'app/js/ui/common/install.js': 'addc3709cc44a5ae382f',
  'app/js/ui/common/offline.js': '2b4076555585fa8be21c',
  'app/js/ui/common/onplan.js': 'c8acc0de9c8847b8d4a9',
  'app/js/ui/common/share.js': '81c46d8ec71b5713692a',
  'app/js/ui/common/shell.js': 'f820fdf7b10fc0eef9e5',
  'app/js/ui/fields.js': '3318930c6b4dc552e1c4',
  'app/js/ui/files.js': 'af4daf6f26b2bcf21f39',
  'app/js/ui/fixer.js': '06f29b69f2136ca0807d',
  'app/js/ui/fixtext.js': 'e1d823efe62c70026b9c',
  'app/js/ui/form.js': '927b5c80377de7dc62af',
  'app/js/ui/framing.js': '33bce64f210f4dd5ad26',
  'app/js/ui/i18n.js': '242b34cc0b30c45103f1',
  'app/js/ui/importer.js': 'a794cfb09b81a425fc83',
  'app/js/ui/main.js': '176ea4c42422894aab2a',
  'app/js/ui/objectpanel.js': '959c590ed076cd772eb2',
  'app/js/ui/panel.js': '9a1af4fc35d7f1dc573f',
  'app/js/ui/planeditor.js': '58915cab022704d85220',
  'app/js/ui/planview.js': '535504c1f72e5c206e4a',
  'app/js/ui/purchasetab.js': 'c1b06b39a1ed41c43f44',
  'app/js/ui/runner.js': '838c5b758832fbe82fc5',
  'app/js/ui/sitetab.js': '9adaf0ac9ce566299411',
  'app/js/ui/store.js': '9962e76ded750dfd8ab2',
  'app/js/ui/trial.js': 'ccc4adfa936974fab003',
  'app/js/ui/variants.js': '0fcfecfb77e351e049fc',
  'app/js/ui/walk.js': '708816f3fdfdb5eb4cc0',
  'app/js/ui/worker.js': 'bb750110909723f4ada0',
  'app/vendor/js-yaml.mjs': '24a7931dffb54c485449',
  'app/vendor/three/OrbitControls.js': '8801a6fbfe0775849c8f',
  'app/vendor/three/exporters/USDZExporter.js': '267542082acd14482768',
  'app/vendor/three/libs/fflate.module.js': '51f7e38ab3b2c7b4bb55',
  'app/vendor/three/three.core.min.js': '2c95dfa6c67c24b102dc',
  'app/vendor/three/three.module.min.js': '3b0a1e04163df257091d',
  'catalog/fasteners_se.yaml': 'b6e4897105e446f32ced',
  'catalog/materials_se.yaml': '4ff5f07b327046df3025',
  'catalog/timber_se.yaml': 'e7b20ae91fd317f6b622',
  'rules/budget.yaml': 'dd49c3e098f570fb35cd',
  'rules/building_types.yaml': '7d88aed9fd2ad114e941',
  'rules/buildups.yaml': 'ea689e1e74a39cc02187',
  'rules/carbon.yaml': 'e0a37b216654def79377',
  'rules/climate.yaml': '5b3c9fc6a4f141aed9d4',
  'rules/deliveries.yaml': '1e5b85a93cbdfcc3ac37',
  'rules/framing.yaml': 'c471023e9431572f6227',
  'rules/permit.yaml': 'edda4e76a248a187df64',
  'rules/physics.yaml': '471516bef4f63fe1aa1b',
  'rules/services.yaml': '680b3ad12cccb1279439',
  'rules/structure.yaml': '4dc144736a949cc9b7c8',
};
/** Too much to fetch for everybody at once: kept when it is used. @type {Record<string, string>} */
const LATER = {
  // later: made by tools/offline.mjs
};

/** An address that can need a newer version than the one that is kept. */
const LINK = /[?&]template=|#p=/;

/** @type {Record<string, string>} */ const ALL = { ...FILES, ...LATER }, FOLDERS = new Set(Object.keys(ALL).map((f) => f.split('/')[0]));
const SCOPE = new URL(self.registration.scope).pathname, ROOT = new URL('../', self.registration.scope).href, HOME = SCOPE.split('/').at(-2), PAGE = `${HOME}/index.html`;
const NAME = `app ${SCOPE} `, NOTES = `${NAME}notes`;   // more sites can share this address (github.io)
const MINUTE = 60000, HOUR = 60 * MINUTE, LOOK = 6 * HOUR, SURE = 15 * MINUTE, WAIT = 5000;   // ms; WAIT: for a page that somebody waits for
/** Instead of a version: this page takes its files from the site, as if there were no worker. */
const SITE = 'site';
/** A file on the site is not the one of the list. */
class Changed extends Error {}

const hash = async (/** @type {ArrayBuffer | Uint8Array} */ data) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
/** The cache with the files of this worker: named after what is in it. */
const current = hash(new TextEncoder().encode(JSON.stringify(ALL))).then((h) => `${NAME}files ${h}`);
const versions = async () => (await caches.keys()).filter((n) => n.startsWith(`${NAME}files `));

// ---------- notes: kept in a cache, because the browser stops a worker whenever it likes ----------
const noteUrl = (name) => `${ROOT}${HOME}/~${name}`;
async function note(name, cacheName = NOTES) { const r = await caches.match(noteUrl(name), { cacheName }); return r ? r.json() : null; }
async function setNote(name, value, cacheName = NOTES) { await (await caches.open(cacheName)).put(noteUrl(name), new Response(JSON.stringify(value))); }
/** About the version of this worker, kept with its files: `whole` (every file is in), and the times `checked`, `suspect` and `retired` of check(). */
const state = async () => await note('state', await current) ?? {};
const setState = async (value) => setNote('state', value, await current);

/** The version a page (or a worker of a page) started with. @type {Map<string, string>} */
const known = new Map();
async function started(id) {
  if (!id) return null;
  if (!known.has(id)) { const n = await note(`page/${id}`); if (n) known.set(id, n.version); }
  return known.get(id) ?? null;
}
async function start(id, version) { if (id) { known.set(id, version); await setNote(`page/${id}`, { version, time: Date.now() }).catch(() => {}); } }   // a full disk does not stop the app

// ---------- a version, as a whole or not at all ----------
/** A file as it is on the site now. Without a limit one request that never ends would hold up every update. @param {string} file @param {number} [ms] */
const site = (file, ms = MINUTE) => fetch(ROOT + file, { cache: 'no-cache', signal: AbortSignal.timeout(ms) });
const mine = Object.entries(ALL).join();
/** The list in sw.js on the site, to compare with `mine`; empty without an answer, or when that is not this worker. @param {number} [ms] */
async function theirs(ms) {
  try { const r = await site(`${HOME}/sw.js`, ms); return r.ok ? [...(await r.text()).matchAll(/^ {2}'([^']+)': '(\w+)',$/gm)].map((m) => [m[1], m[2]]).join() : ''; } catch { return ''; }
}
/** One file: from a version that is here when it is the same, else from the site. @param {string} file @param {Cache[]} here @param {string} [want] its hash */
async function take(file, here, want = ALL[file]) {
  for (const c of here) { const r = await c.match(ROOT + file); if (r && await hash(await r.clone().arrayBuffer()) === want) return r; }
  const r = await site(file);
  if (!r.ok && r.status !== 404) throw new Error(`${file}: ${r.status}`);
  const body = await r.arrayBuffer();
  if (!r.ok || await hash(body) !== want) throw new Changed(`${file} is not the file of this version`);
  return new Response(body, { headers: { 'content-type': r.headers.get('content-type') ?? 'application/octet-stream' } });
}
/** Every file of the list, and of LATER those that were used. @param {boolean} reuse take what did not change from the versions that are here */
async function collect(reuse) {
  const all = await Promise.all((await versions()).map((n) => caches.open(n))), here = reuse ? all : [], queue = Object.keys(FILES), out = [];
  if (Object.keys(LATER).length) {
    const used = new Set((await Promise.all(all.map((c) => c.keys()))).flat().map((r) => r.url.slice(ROOT.length)));
    queue.push(...Object.keys(LATER).filter((f) => used.has(f)));
  }
  await Promise.all(Array.from({ length: 8 }, async () => {
    try { for (let f = queue.shift(); f; f = queue.shift()) out.push([f, await take(f, here)]); } catch (e) { queue.length = 0; throw e; }
  }));
  return out;
}
async function store(files) {
  const done = async () => { await setNote('later', LATER, await current); return setState({ whole: true, checked: Date.now() }); };
  if ((await state()).whole) return done();
  const c = await caches.open(await current);
  try { await Promise.all(files.map(([f, r]) => c.put(ROOT + f, r))); return await done(); } catch (e) { await caches.delete(await current); throw e; }
}
/** A file of LATER, for a page of this version: kept from now on. @param {string} file @param {string} want @param {string} version */
async function later(file, want, version) {
  const r = await take(file, await Promise.all((await versions()).map((n) => caches.open(n))), want);
  await (await caches.open(version)).put(ROOT + file, r.clone()).catch(() => {});   // a full disk does not stop the app
  return r;
}
/** Forget the pages that are closed and the versions no page uses. */
async function tidy() {
  const used = new Set([await current]), c = await caches.open(NOTES), at = noteUrl('page/'), there = new Set((await self.clients.matchAll({ type: 'all', includeUncontrolled: true })).map((x) => x.id));
  for (const { url } of await c.keys()) {
    if (!url.startsWith(at)) continue;
    const id = decodeURIComponent(url.slice(at.length)), n = await note(`page/${id}`);
    if (n && (Date.now() - n.time < 5 * MINUTE || there.has(id))) used.add(n.version); else { await c.delete(url); known.delete(id); }
  }
  for (const n of await versions()) if (!used.has(n) && !self.registration.installing && !self.registration.waiting) await caches.delete(n);   // those may be filling theirs
}
const pages = async () => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => new URL(c.url).pathname.startsWith(SCOPE));

self.addEventListener('install', (e) => e.waitUntil((async () => {
  await store(await collect(true));   // any file that differs: no install, the version there was stays
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const version = await current, first = !(await versions()).some((n) => n !== version);
  const ours = new Set((await self.clients.matchAll({ type: 'window' })).map((c) => c.id));   // one of these without a note: no room for it, not known what it has
  for (const c of await pages()) {
    const was = await started(c.id);
    if (was === SITE) continue;
    if (was ? was !== version : ours.has(c.id)) c.postMessage({ offline: 'new' });
    else if (!was && first) { await start(c.id, version); c.postMessage({ offline: 'ready' }); }   // loaded from the site just now
  }
  if (first) await self.clients.claim();
  await tidy();
})()));

self.addEventListener('fetch', (e) => {
  const { method, url, mode } = e.request;
  if (method !== 'GET' || !url.startsWith(ROOT)) return;
  const path = url.slice(ROOT.length).replace(/[?#].*/, ''), file = path === `${HOME}/` ? PAGE : path;
  if (mode === 'navigate' ? file !== PAGE : !FOLDERS.has(file.split('/')[0])) return;
  const answer = async () => {
    let version = mode === 'navigate' ? null : await started(e.clientId);
    // a link can need a newer version than the one that is kept
    const link = mode === 'navigate' && LINK.test(url) && await theirs(WAIT);
    if (!version) version = (link && link !== mine) || (await state()).retired ? SITE : await current;
    if (mode === 'navigate' && version === SITE) {
      const r = await site(PAGE, WAIT);
      if (!r.ok) throw new Error(`${file}: ${r.status}`);
      const page = new Response(await r.arrayBuffer(), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      await start(e.resultingClientId, SITE);
      return page;
    }
    return from(version);
  };
  const from = async (version) => {
    await start(e.resultingClientId, version);   // a page, or a worker of a page
    if (version === SITE) return site(file);
    const kept = await caches.match(ROOT + file, { cacheName: version });
    if (kept) return kept;
    const now = version === await current, want = (now ? LATER : await note('later', version) ?? {})[file];
    if (!want) return fetch(e.request);
    try { return await later(file, want, version); } catch (err) {
      // the site has another version of this file: never beside the older ones of this page. (The same list there: tools/offline.mjs was forgotten.)
      if (!(err instanceof Changed) || (now && await theirs(WAIT) === mine)) throw err;
      const page = await self.clients.get(e.clientId); if (page?.type === 'window') page.postMessage({ offline: 'new' });
      return Response.error();
    }
  };
  // no internet, an outage, a cache that cannot be read: a page gets what is kept, else the network
  const answered = answer().catch(async () => (mode === 'navigate' && await current.then(from).catch(() => null)) || fetch(e.request));
  e.respondWith(answered);
  if (mode === 'navigate') e.waitUntil(answered.then(look, look));   // from here too: a page that fails at its start cannot ask
});

// ---------- the site changed, but its list did not (tools/offline.mjs was forgotten) ----------
/**
 * Now and then compare every file with the site. A difference that is still there a quarter of an hour later (a deploy does not reach every
 * server at once) means that no update will come: from then on (`retired`) new pages take everything from the site, and what is kept is
 * only for without internet, until the list and the site are the same again.
 */
async function check() {
  await tidy();
  const now = Date.now(), is = await state(), { whole, checked = 0, suspect, retired } = is;   // not whole: the browser cleaned up, or stopped halfway
  if (now < (retired ? checked + HOUR : suspect ? suspect + SURE : whole ? checked + LOOK : 0)) return;
  try { await store(await collect(false)); } catch (e) {
    if (!(e instanceof Changed) || !(await theirs())) return;   // no network, an outage, another page in its place: nothing is known
    await setState(suspect ? { ...is, checked: now, retired: now } : { ...is, suspect: now });
    if (suspect) for (const c of await pages()) await tell(c);
  }
}
/** Say it when a page has files that are no longer the last. @param {any} page */
async function tell(page) {
  const was = await started(page.id);
  if (was && was !== SITE && (was !== await current || (await state()).retired)) page.postMessage({ offline: 'new' });
}
/** One look at a time, also when more pages ask. */ let looking = Promise.resolve();
const look = () => (looking = looking.then(check).catch(() => {}));
self.addEventListener('message', (e) => {
  if (e.data?.offline === 'go') e.waitUntil(self.skipWaiting());
  if (e.data?.offline !== 'check') return;
  e.waitUntil(tell(e.source).then(look));   // a new version that was in before the page could listen
});
