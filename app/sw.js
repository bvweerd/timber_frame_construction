// The service worker of the app on its own site: after the first visit it works without internet (docs/architecture.md, Offline).
// Every page keeps the version it started with. A new version is fetched as a whole beside the old one, every file checked against
// its hash, and is what the next page gets. Only files of this site under app/, rules/ and catalog/ are answered here; Google,
// jsDelivr and everything else go to the network as if this worker were not there. It never touches localStorage.
// To switch it off for everybody: copy tools/sw-off.js over this file.
const FILES = {
  // files: made by tools/offline.mjs
  'app/app.webmanifest': '0792621cef7f102f9b68',
  'app/css/app.css': '687616678998f9781e55',
  'app/drive.json': 'dcb89dea56bbce8485f3',
  'app/i18n/nl.json': 'bcfa9564b75da8c7ac32',
  'app/i18n/sv.json': '1de81206985b55512402',
  'app/icons/192.png': 'a50ae44a4c64c59627df',
  'app/icons/512.png': 'ffd5accfa6f88ea01e0d',
  'app/icons/apple-180.png': '10c00e6c1c6e11fe2c50',
  'app/icons/maskable-512.png': '4a2261754372beb1cebb',
  'app/index.html': '637dfc4f2aaf800b6e9e',
  'app/js/analysis/brief.js': '03ee582113a3ebfe5726',
  'app/js/analysis/budget.js': '3c6cfe8bb6c2cb3ce6ce',
  'app/js/analysis/carbon.js': '1b7961bd09149a3ba47b',
  'app/js/analysis/checks.js': 'c94f2cac3c25c483149d',
  'app/js/analysis/deliveries.js': '93ed95e7e89e8fec9e9c',
  'app/js/analysis/fixes.js': 'd196c2fc1fad580b1215',
  'app/js/analysis/index.js': '97eb1862897b4d40e527',
  'app/js/analysis/lists.js': '60b559e7cacc27a29015',
  'app/js/analysis/progress.js': '1cea070e58c8735de7c5',
  'app/js/analysis/purchase.js': '513d80f64e8f9151a552',
  'app/js/core/builder.js': '33dc40e2cf6588f2df1b',
  'app/js/core/buildups.js': 'd66ddac7fdc6e986142e',
  'app/js/core/catalog.js': '1b4a80d4cf678879ef0b',
  'app/js/core/finishes.js': '2ca97c6d8387f17ac48a',
  'app/js/core/furnish.js': 'f87521cb7cbfa504102f',
  'app/js/core/furnishplan.js': 'b039492a30d9960abbbb',
  'app/js/core/geom2d.js': '0be1fbeb50691d53195f',
  'app/js/core/geometry.js': '36b8832685f65509cdef',
  'app/js/core/model.js': '3be13f6b185773770b36',
  'app/js/core/objects.js': '0767e3c42d1023b58c5c',
  'app/js/core/planedit.js': 'd7b431cea4badf03178a',
  'app/js/core/plot.js': 'db60c0ee9799d2e52e52',
  'app/js/core/project.js': '3be23d4d1254d1250f8a',
  'app/js/core/roles.js': 'a7a5e44e54a6745f3508',
  'app/js/core/rounding.js': '2fdad4677809f4ca6338',
  'app/js/core/sanitize.js': '98db3c0ca3cbbedebed7',
  'app/js/core/saunaplan.js': '44d13d568e3f7baa18e7',
  'app/js/generate/cladding.js': '3390d2af344fd0a29c23',
  'app/js/generate/common.js': '111a4d469e0b85f41959',
  'app/js/generate/fixings.js': '7f75f65b91fdb2b11a07',
  'app/js/generate/foundation.js': 'f3b7b00971e48bdb52f6',
  'app/js/generate/house/attictruss.js': '8cf3385eabd27a2aeb3e',
  'app/js/generate/house/bracing.js': '1069f67748928bcef4d1',
  'app/js/generate/house/ceilingbattens.js': 'b3e98faa17b5ec6b6e65',
  'app/js/generate/house/ceilingline.js': '375d1791e78d607d3164',
  'app/js/generate/house/ceilingtie.js': 'a047c9022902f7446219',
  'app/js/generate/house/chimneybay.js': '053e7f1489aa08e51557',
  'app/js/generate/house/collar.js': '59e7fe9b85eababd5785',
  'app/js/generate/house/conduits.js': 'f00e9d402a2efe05c847',
  'app/js/generate/house/connections.js': 'ed9eac470c6b606d319a',
  'app/js/generate/house/consumers.js': 'c0e5a5329cef691f4ce6',
  'app/js/generate/house/cooker.js': '0a90ddd20a1a29c612af',
  'app/js/generate/house/cornerboards.js': '160c30eeed0f96594013',
  'app/js/generate/house/crawl.js': 'b5eb8f0b745ce1e6bd08',
  'app/js/generate/house/crawlinner.js': 'ae34cb1678e9428c318f',
  'app/js/generate/house/crawlwalls.js': '0d2bff389956f21179a3',
  'app/js/generate/house/dormer.js': 'dccf2c62d13e940c275e',
  'app/js/generate/house/drainage.js': '10871bdf8a3efd8fccd8',
  'app/js/generate/house/ducts.js': 'd4db07b5629aee30be13',
  'app/js/generate/house/eavescladding.js': '9eb7add9ed0c9d7880cf',
  'app/js/generate/house/eavesfinish.js': 'a4ef3916c49b2b6892af',
  'app/js/generate/house/electrical.js': 'f20a4427c55fbc3f8222',
  'app/js/generate/house/facade.js': '2a39049979971ea09f2e',
  'app/js/generate/house/fire.js': 'b45fa76bce209b7a800e',
  'app/js/generate/house/fittings.js': 'd742122d0576b06338f0',
  'app/js/generate/house/floorbeam.js': '3f6c14af1133f9d8903e',
  'app/js/generate/house/floorceiling.js': '32d7991b3975a16e96af',
  'app/js/generate/house/floorgeom.js': 'c855252b8ffb36097cd9',
  'app/js/generate/house/floorheating.js': 'a4d38e70553d4cb2b668',
  'app/js/generate/house/floorparts.js': '5bbd1d3f57be1759dc47',
  'app/js/generate/house/footpost.js': '3c9bfceda2c398d802cb',
  'app/js/generate/house/frame.js': 'a8e10b8592562757daa3',
  'app/js/generate/house/freeposts.js': '543cfdf55ee0f97a8827',
  'app/js/generate/house/gabledormer.js': 'f5cb4237f4ce7634b4d9',
  'app/js/generate/house/gableframe.js': '289ac240370ef2825ef4',
  'app/js/generate/house/gablewarm.js': 'dde2ba66ae0f0f3ebcbc',
  'app/js/generate/house/groundwork.js': '0421f4f58eb2daf1376d',
  'app/js/generate/house/hatchframe.js': '0c99e419fd489df190c5',
  'app/js/generate/house/heatedfloors.js': 'f100e6f23447c1c7d427',
  'app/js/generate/house/heatingfill.js': '52c21c462c65cb21262a',
  'app/js/generate/house/heatinglayout.js': '67434f024996c16fbf25',
  'app/js/generate/house/heatingpipes.js': '96c925da41b00c0f8801',
  'app/js/generate/house/hipl.js': '3ef8dc432fc177f84bb2',
  'app/js/generate/house/hipposts.js': 'cf9415f52f19d2c0dce6',
  'app/js/generate/house/hiproof.js': '26d9930720a774bc92d0',
  'app/js/generate/house/holddowns.js': 'e5cb3c4d612a9bc06535',
  'app/js/generate/house/index.js': 'd045805f5aa1bcb6f46f',
  'app/js/generate/house/joints.js': '0a44c6bd591e16bde3e4',
  'app/js/generate/house/kneeframe.js': '1499ea61998d605c8802',
  'app/js/generate/house/landings.js': '31901e685b5fe6c13602',
  'app/js/generate/house/layers.js': '08538a187be224aa09cd',
  'app/js/generate/house/leanbeam.js': '9874ce244d59306715b2',
  'app/js/generate/house/leanrafters.js': '7bee2fa34c5d71475812',
  'app/js/generate/house/leanto.js': '767431b4dc760ae6576e',
  'app/js/generate/house/leanwall.js': 'fc1f4c61e5b00b5650e5',
  'app/js/generate/house/leanwarm.js': '39704e7fcf285b359941',
  'app/js/generate/house/loft.js': '8d8978a1cd0a383bb8ce',
  'app/js/generate/house/loftfloor.js': '0501317836aba3ae0d49',
  'app/js/generate/house/loftladder.js': '77c44b413f2a234e0bb0',
  'app/js/generate/house/lookout.js': 'd9721e347d9c4de32be4',
  'app/js/generate/house/meterroom.js': 'd19d2e3aec19c88b3d62',
  'app/js/generate/house/monorafters.js': '4fbef13a0b3ec8f66a20',
  'app/js/generate/house/monoroof.js': '69b3b70749170640dd98',
  'app/js/generate/house/nailers.js': '84b95f5d2fe69073f7d4',
  'app/js/generate/house/nailplates.js': '46df17b2e8d8c5e06e8a',
  'app/js/generate/house/openings.js': 'f26b89461c4848106093',
  'app/js/generate/house/openingtrim.js': '21a984507ce4ac732b1c',
  'app/js/generate/house/outdoorunit.js': 'a18832feb5a52aa6b939',
  'app/js/generate/house/overhang.js': 'c8f4e09df4e53f9102c2',
  'app/js/generate/house/ownsupply.js': '850f72f8ab2ecd22a647',
  'app/js/generate/house/paint.js': '99040c0b8040177a3648',
  'app/js/generate/house/physics.js': 'd2b49339dd43d635fc6f',
  'app/js/generate/house/piers.js': '0a17eeb215d989fb7c3d',
  'app/js/generate/house/pipes.js': 'e2b1744edeec131918b0',
  'app/js/generate/house/plan.js': 'd49e3e024e62a0940281',
  'app/js/generate/house/planks.js': '1cea511849bf7b031c84',
  'app/js/generate/house/plotcheck.js': '878ff0fce8515a87a919',
  'app/js/generate/house/rafternotch.js': '3d7e1747fe18168195a0',
  'app/js/generate/house/rafterparts.js': '243c8671b99ab24757fa',
  'app/js/generate/house/railing.js': 'edd8412d948d553246af',
  'app/js/generate/house/ridgebeam.js': '152ffee63999221425ba',
  'app/js/generate/house/ridgecaps.js': '6cfb39a4677495caa54d',
  'app/js/generate/house/risers.js': '371dc72bc2c632602cea',
  'app/js/generate/house/roof.js': '4ca558775c16e81cb1c8',
  'app/js/generate/house/roofgable.js': 'c0c358b2d99b53e89760',
  'app/js/generate/house/rooflayers.js': '20f17ee569abe56b45da',
  'app/js/generate/house/roofplan.js': '09411dc3eff61ea83900',
  'app/js/generate/house/roofsafety.js': 'fb43a439d5fe91acacb5',
  'app/js/generate/house/roofsurface.js': 'f60a72c0efcc9822eca9',
  'app/js/generate/house/roofwindow.js': '8b4899d8e79ee79d18e8',
  'app/js/generate/house/rooms.js': '3d3b78496d978ec3a208',
  'app/js/generate/house/roomtruss.js': 'b1620c107785e6b75471',
  'app/js/generate/house/sauna.js': 'b03d8df21465e055cc53',
  'app/js/generate/house/saunaair.js': '80922af71d49c92fab4f',
  'app/js/generate/house/screens.js': 'bbe75aa0370628df1a75',
  'app/js/generate/house/servicefrost.js': '8617fe64396dc339e024',
  'app/js/generate/house/services.js': 'c528b18cfb461f48a582',
  'app/js/generate/house/setback.js': '4a905a28401f9437a8a1',
  'app/js/generate/house/showerheat.js': 'ae7d9ca6b38e5eb68e35',
  'app/js/generate/house/sitetruss.js': '621a67bc391a6e42d5ee',
  'app/js/generate/house/slab.js': 'cb0fd735425134ae5abd',
  'app/js/generate/house/solar.js': 'dda5be42ce1db05d1496',
  'app/js/generate/house/sound.js': 'da11a5121ef7765b65f6',
  'app/js/generate/house/stability.js': '5c2ab56933de9c571e51',
  'app/js/generate/house/stairdoors.js': '517d7cf769150313fd28',
  'app/js/generate/house/stairflight.js': '52e494305991686431b5',
  'app/js/generate/house/stairheadroom.js': '7777c951542efdded5fe',
  'app/js/generate/house/stairquarter.js': 'e6df4eda93438aabb2c4',
  'app/js/generate/house/stairrail.js': 'c2faf04a7ac2967355cb',
  'app/js/generate/house/stairs.js': '9daef60460bb6cd3b179',
  'app/js/generate/house/stairwall.js': '5cd1e85ca7888e648a56',
  'app/js/generate/house/stairwinder.js': '28b13def28498aecac5f',
  'app/js/generate/house/stepgable.js': 'c7bf06dc03dd1a01ef98',
  'app/js/generate/house/stepwall.js': '52b230a81637636ebe11',
  'app/js/generate/house/storey.js': 'd61e3f88761540bb5303',
  'app/js/generate/house/stove.js': '26e6637f619b3c86a76d',
  'app/js/generate/house/studsplice.js': 'c213b624bf4374b28e5f',
  'app/js/generate/house/suction.js': 'dc429951fa491e480c73',
  'app/js/generate/house/terrace.js': '0dbcf5c6315583131394',
  'app/js/generate/house/tieroof.js': 'd382bb0a3a2cd8282012',
  'app/js/generate/house/trussshape.js': '85402574f40d7668ed71',
  'app/js/generate/house/verge.js': 'e8a4565be8d627c67ec5',
  'app/js/generate/house/warmattic.js': 'c386f16ef180d233113f',
  'app/js/generate/house/warmbuildup.js': 'c203a0c2b2cec078bf10',
  'app/js/generate/house/warmframe.js': '4bc27678ebeab45ac1e5',
  'app/js/generate/house/warmstep.js': '2de27589cee125a9cd63',
  'app/js/generate/house/waterpressure.js': 'b8f293681f305e449f00',
  'app/js/generate/house/wetfloor.js': 'b1707167e541e4494883',
  'app/js/generate/house/wetlining.js': 'e33e5b817c8ee458812b',
  'app/js/generate/house/wetrooms.js': 'b9a705ceefe514c5ef42',
  'app/js/generate/house/windbeam.js': 'de9e4bd5531fec522f07',
  'app/js/generate/house/windowrules.js': 'a0b788d433ff1ecbcc12',
  'app/js/generate/index.js': '24f4adc5b201b5d77ae0',
  'app/js/generate/layout.js': '0aab4fe21bd5285ffcd1',
  'app/js/generate/roof.js': '94e1fd21e5a0f86e8811',
  'app/js/generate/summary.js': 'a9770ce7006e40f95f82',
  'app/js/generate/walls.js': '4754d4628b9384eb6ab0',
  'app/js/import/detect.js': 'dab1e09e3caa4a472edd',
  'app/js/import/electrical.js': '019d4198f0ce123e9e39',
  'app/js/import/generate.js': '535373b2e73ec3cf5ee7',
  'app/js/import/geom2d.js': '2a05255e983c4f91a4b2',
  'app/js/import/rooms.js': '6907f86f7a6405d9d1d5',
  'app/js/output/buildupdrawing.js': 'd3f116f72acff144ca14',
  'app/js/output/carbontable.js': 'e50cd59a04a253943d8d',
  'app/js/output/ceilingplan.js': '72e4c96fd136bead7e8b',
  'app/js/output/csv.js': '4f96770ac483511c0c42',
  'app/js/output/detailkit.js': '30ee63e776db585bd528',
  'app/js/output/details.js': '0efce5eeac16fddc5e5b',
  'app/js/output/dormerdrawing.js': '1cb00eae184dd7f49cce',
  'app/js/output/dxf.js': 'b92ea0ba770bca7dcaf5',
  'app/js/output/elevation.js': 'a6adb3d53d96bd489ed1',
  'app/js/output/existingdetails.js': 'c2d0bb9bf1ee9d2a9f49',
  'app/js/output/fallsymbol.js': '74576d2efca35f4ad5b9',
  'app/js/output/foundationdetails.js': 'ebe02b5a236eb298636c',
  'app/js/output/framingplan.js': 'c9b639d54e7b820b2562',
  'app/js/output/gabledrawing.js': '04c30fae7eb4b76ae341',
  'app/js/output/groundplan.js': '38b9400da754239e5b66',
  'app/js/output/hatchsymbol.js': '6f76a23eafd10e050dc0',
  'app/js/output/heatingplan.js': 'e53b810ec0546a0ddd2e',
  'app/js/output/ifc.js': '63a0fb01e1e87a924b88',
  'app/js/output/ifcclasses.js': '3db0bce43e52682ec611',
  'app/js/output/junctiondetails.js': '0231deaf3913d984715c',
  'app/js/output/kneedetail.js': '63a5f3fe7e5095021c81',
  'app/js/output/loftdetails.js': 'a440760640b0be7abca3',
  'app/js/output/nailing.js': 'e560ffd9698b0a5c08ab',
  'app/js/output/permitdoc.js': 'f7e41573d4c94f55accf',
  'app/js/output/permitplan.js': '68aa88c9ffe54f21cdd1',
  'app/js/output/permitset.js': 'ceefe2114b3f798fe398',
  'app/js/output/permitsite.js': 'd3a104a17dce3f05efe6',
  'app/js/output/permitviews.js': '50459f7b12796217e6c1',
  'app/js/output/plandrawing.js': 'bd17af22dc06a1b4bb8c',
  'app/js/output/planframe.js': 'dfc4136c8a7c3152fff0',
  'app/js/output/project2d.js': '26deee57930f780bb1d9',
  'app/js/output/report.js': '132e5af00a22aa687e40',
  'app/js/output/roofdetails.js': '1b6aa6b5ed51e8387cea',
  'app/js/output/saunadrawing.js': '434aca02e934f28507d6',
  'app/js/output/servicesplan.js': 'f4ee28648b7d428f075c',
  'app/js/output/sheddetails.js': '90775ff96614577b2181',
  'app/js/output/sheets.js': 'aa66cfa184ebd28dea44',
  'app/js/output/slabplan.js': '6008f321913dbc8e576d',
  'app/js/output/stairdrawing.js': '35f5c748d1f386894ea2',
  'app/js/output/stepfile.js': '0627570f33cbf16bc6ab',
  'app/js/output/stovedetails.js': 'e184b7a469ac3d5e9533',
  'app/js/output/structuredetails.js': 'f2718466303afc8e5236',
  'app/js/output/surfaces3d.js': 'c4d1fe32c4c075392343',
  'app/js/output/svgkit.js': '32354c5e287c17408786',
  'app/js/output/tables.js': 'b2714508ae9eb05ba49e',
  'app/js/output/terracedrawing.js': '663faee2bc309e25c036',
  'app/js/output/trussdrawing.js': 'f78d060f2e89e48f96cd',
  'app/js/output/viewer3d.js': '9103aa40c971a6d70ac7',
  'app/js/output/walldetails.js': 'b5c2a6620c8b67647544',
  'app/js/output/walldrawing.js': 'ad92c1d2bd46f9d41435',
  'app/js/output/windowschedule.js': '12d667df60fa362c3edd',
  'app/js/physics/energy.js': '4942eead0395eadc6755',
  'app/js/physics/heating.js': '0ce356fd1ee7399cc287',
  'app/js/physics/thermal.js': 'b5c9f8a470ed777ef410',
  'app/js/structure/continuous.js': '6c053911be9a9cf5715c',
  'app/js/structure/frame.js': '96040c468cba37d57e72',
  'app/js/structure/loads.js': '99eb5a096ad1e02228b0',
  'app/js/structure/members.js': '9e56bb88282d547a4fe4',
  'app/js/structure/nailplate.js': 'b381172ab928c5a3afdc',
  'app/js/structure/notch.js': '6f1cd400335216ce8b38',
  'app/js/structure/screws.js': '1e4361d504bede426dc8',
  'app/js/structure/timber.js': 'bbcc5e0b442fa492ec29',
  'app/js/structure/truss.js': '7b9aedaba1ff276fa0bc',
  'app/js/ui/budgettab.js': 'acfd1cade7be753c979b',
  'app/js/ui/chrome.js': 'b372ccd33ea17225dba4',
  'app/js/ui/cloud.js': 'f1c24825a7dbf7931716',
  'app/js/ui/cloudmenu.js': '0162b703e2a90d40225b',
  'app/js/ui/cloudsync.js': '07db28ba288232e3a295',
  'app/js/ui/common/direct.js': '562e966ad2f9f7793af6',
  'app/js/ui/common/icons.js': '7271ad0ddb1499c39ec9',
  'app/js/ui/common/onplan.js': 'cae1483712ae2361c063',
  'app/js/ui/common/shell.js': '64f29065042a5dc9b87e',
  'app/js/ui/drive.js': '9292b689c1390c39db40',
  'app/js/ui/drivemenu.js': 'f8e4a19033071f3e0a2b',
  'app/js/ui/fields.js': '447f645b5a0d554e9200',
  'app/js/ui/files.js': 'baae941c1cc2b5581826',
  'app/js/ui/fixer.js': '8cd8bd27c7c5633b1164',
  'app/js/ui/fixtext.js': 'e1d823efe62c70026b9c',
  'app/js/ui/form.js': '2e66db93f7a4067453f9',
  'app/js/ui/framing.js': '33bce64f210f4dd5ad26',
  'app/js/ui/host.js': 'ada3de57a1cf609d281b',
  'app/js/ui/i18n.js': '3365e163e39049ebf0e8',
  'app/js/ui/importer.js': 'a794cfb09b81a425fc83',
  'app/js/ui/main.js': '822a9a7f8d7b9e4a8abb',
  'app/js/ui/objectpanel.js': 'd71ea95401ebb5ff1703',
  'app/js/ui/offline.js': 'b2eacae27fedc11a4d29',
  'app/js/ui/panel.js': 'f8bcd987c389e0ff8b66',
  'app/js/ui/planeditor.js': '450da7391684293ec19d',
  'app/js/ui/planview.js': '535504c1f72e5c206e4a',
  'app/js/ui/purchasetab.js': '9fea68972b951de9bb5e',
  'app/js/ui/runner.js': 'c53e713f5b723bfa1589',
  'app/js/ui/sitetab.js': '9adaf0ac9ce566299411',
  'app/js/ui/store.js': '99bd6872b293c5b0350d',
  'app/js/ui/trial.js': '7f009958b20ae4622020',
  'app/js/ui/variants.js': '52d70b99489c3fde17a0',
  'app/js/ui/worker.js': '0db938e426e6d9c2db7e',
  'app/vendor/js-yaml.mjs': 'f8d4d413663bc40477cf',
  'app/vendor/three/OrbitControls.js': 'faabb4e8dfd9235ee4a9',
  'app/vendor/three/three.core.min.js': '05b2609338c76cd65daf',
  'app/vendor/three/three.module.min.js': '86bcee248b64f44bcfc2',
  'catalog/fasteners_se.yaml': 'ee165ceea1e098bb71c6',
  'catalog/materials_se.yaml': '94cd9c52ead9d426b060',
  'catalog/timber_se.yaml': 'e7b20ae91fd317f6b622',
  'rules/budget.yaml': '80667eafa54496267cdc',
  'rules/building_types.yaml': '60f4c1728ae7f6b6777d',
  'rules/buildups.yaml': '2bd44b43adc4e0b1c6a6',
  'rules/carbon.yaml': '4fd0b2022c5e6bc8aff9',
  'rules/climate.yaml': '5b3c9fc6a4f141aed9d4',
  'rules/deliveries.yaml': '880b7815e0bd5b4b5653',
  'rules/framing.yaml': '5d0f9721aabb3c51022f',
  'rules/permit.yaml': '1edd0fca4c6f68e656aa',
  'rules/physics.yaml': '9d10d5c89c2ada7e0bae',
  'rules/services.yaml': '521eef2db5036c5354a2',
  'rules/structure.yaml': 'b035781e9d8e5fd923c7',
};

const SCOPE = new URL(self.registration.scope).pathname, ROOT = new URL('../', self.registration.scope).href, PAGE = 'app/index.html';
const NAME = `timber-frame ${SCOPE} `, NOTES = `${NAME}notes`;   // more sites can share this address (github.io)
const MINUTE = 60000, LOOK = 6 * 60 * MINUTE, SURE = 15 * MINUTE, WAIT = 5000;
/** Instead of a version: this page takes its files from the site, as if there were no worker. */
const SITE = 'site';
/** A file on the site is not the one of the list. */
class Changed extends Error {}

const hash = async (/** @type {ArrayBuffer | Uint8Array} */ data) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
/** The cache with the files of this worker: named after what is in it. */
const current = hash(new TextEncoder().encode(JSON.stringify(FILES))).then((h) => `${NAME}files ${h}`);
const versions = async () => (await caches.keys()).filter((n) => n.startsWith(`${NAME}files `));

// ---------- notes: kept in a cache, because the browser stops a worker whenever it likes ----------
const noteUrl = (name) => `${ROOT}app/~${name}`;
async function note(name) { const r = await caches.match(noteUrl(name), { cacheName: NOTES }); return r ? r.json() : null; }
async function setNote(name, value) { const c = await caches.open(NOTES); await (value == null ? c.delete(noteUrl(name)) : c.put(noteUrl(name), new Response(JSON.stringify(value)))); }

/** The version a page (or a worker of a page) started with. @type {Map<string, string>} */
const known = new Map();
async function started(id) {
  if (!id) return null;
  if (!known.has(id)) { const n = await note(`page/${id}`); if (n) known.set(id, n.version); }
  return known.get(id) ?? null;
}
async function start(id, version) { if (id) { known.set(id, version); await setNote(`page/${id}`, { version, time: Date.now() }).catch(() => {}); } }   // a full disk does not stop the app

// ---------- a version, as a whole or not at all ----------
/** One file: from a version that is here when it is the same, else from the site. @param {string} file @param {Cache[]} here */
async function take(file, here) {
  for (const c of here) { const r = await c.match(ROOT + file); if (r && await hash(await r.clone().arrayBuffer()) === FILES[file]) return r; }
  const r = await fetch(ROOT + file, { cache: 'no-cache' });
  if (!r.ok && r.status !== 404) throw new Error(`${file}: ${r.status}`);
  const body = await r.arrayBuffer();
  if (!r.ok || await hash(body) !== FILES[file]) throw new Changed(`${file} is not the file of this version`);
  return new Response(body, { headers: { 'content-type': r.headers.get('content-type') ?? 'application/octet-stream' } });
}
/** Every file of the list. @param {boolean} reuse take what did not change from the versions that are here */
async function collect(reuse) {
  const here = reuse ? await Promise.all((await versions()).map((n) => caches.open(n))) : [], queue = Object.keys(FILES), out = [];
  await Promise.all(Array.from({ length: 8 }, async () => {
    try { for (let f = queue.shift(); f; f = queue.shift()) out.push([f, await take(f, here)]); } catch (e) { queue.length = 0; throw e; }
  }));
  return out;
}
const WHOLE = noteUrl('whole');   // put in the cache of a version when every file is in
const whole = async () => !!(await caches.match(WHOLE, { cacheName: await current }));
async function store(files) {
  if (!(await whole())) try {
    const c = await caches.open(await current);
    await Promise.all(files.map(([f, r]) => c.put(ROOT + f, r)));
    await c.put(WHOLE, new Response('1'));
  } catch (e) { await caches.delete(await current); throw e; }
  await setNote('checked', Date.now()); await setNote('suspect', null); await setNote('retired', null);
}
/** Forget the pages that are closed and the versions no page uses. */
async function tidy() {
  if (self.registration.installing || self.registration.waiting) return;   // its files may be here already
  const used = new Set([await current]), c = await caches.open(NOTES), at = noteUrl('page/'), there = new Set((await self.clients.matchAll({ type: 'all', includeUncontrolled: true })).map((x) => x.id));
  for (const { url } of await c.keys()) {
    if (!url.startsWith(at)) continue;
    const id = decodeURIComponent(url.slice(at.length)), n = await note(`page/${id}`);
    if (n && (Date.now() - n.time < 5 * MINUTE || there.has(id))) used.add(n.version); else { await c.delete(url); known.delete(id); }
  }
  for (const n of await versions()) if (!used.has(n)) await caches.delete(n);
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
  const path = url.slice(ROOT.length).replace(/[?#].*/, ''), file = path === 'app/' ? PAGE : path;
  if (mode === 'navigate' ? file !== PAGE : !/^(app|rules|catalog)\//.test(file)) return;
  const answer = async () => {
    let version = mode === 'navigate' ? null : await started(e.clientId);
    if (!version) version = (mode === 'navigate' && /[?&]template=|#p=/.test(url)) || await note('retired') ? SITE : await current;
    if (mode === 'navigate' && version === SITE) {
      const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(WAIT) });
      if (!r.ok) throw new Error(`${file}: ${r.status}`);
      const page = new Response(await r.arrayBuffer(), { headers: { 'content-type': 'text/html; charset=utf-8' } });
      await start(e.resultingClientId, SITE);
      return page;
    }
    return from(version);
  };
  const from = async (version) => {
    await start(e.resultingClientId, version);   // a page, or a worker of a page
    return version === SITE ? fetch(url, { cache: 'no-cache' }) : await caches.match(ROOT + file, { cacheName: version }) ?? fetch(e.request);
  };
  if (mode === 'navigate') e.waitUntil(look());   // from here too: a page that fails at its start cannot ask
  // no internet, an outage, a cache that cannot be read: a page gets what is kept, else the network
  e.respondWith(answer().catch(async () => (mode === 'navigate' && await current.then(from).catch(() => null)) || fetch(e.request)));
});

// ---------- the site changed, but its list did not (tools/offline.mjs was forgotten) ----------
/**
 * Now and then compare every file with the site. A difference that is still there a quarter of an hour later (a deploy does not reach every
 * server at once) means that no update will come: from then on (`retired`) new pages take everything from the site, and what is kept is
 * only for without internet, until the list and the site are the same again.
 */
async function check() {
  await tidy();
  const all = await whole(), retired = await note('retired'), suspect = await note('suspect'), last = await note('checked');   // not all: the browser cleaned up, or stopped halfway
  if (suspect && !retired ? Date.now() < suspect + SURE : (all || retired) && Date.now() < (last ?? 0) + LOOK) return;
  try { await store(await collect(false)); } catch (e) {
    if (!(e instanceof Changed) || !(await fetch(ROOT + PAGE, { cache: 'no-cache' })).ok) return;   // no network or an outage: nothing is known
    if (!suspect) { await setNote('suspect', Date.now()); return; }
    await setNote('checked', Date.now()); await setNote('retired', Date.now());
    for (const c of await pages()) await tell(c);
  }
}
/** Say it when a page has files that are no longer the last. @param {any} page */
async function tell(page) {
  const was = await started(page.id);
  if (was && was !== SITE && (was !== await current || await note('retired'))) page.postMessage({ offline: 'new' });
}
/** One look at a time, also when more pages ask. */ let looking = Promise.resolve();
const look = () => (looking = looking.then(check).catch(() => {}));
self.addEventListener('message', (e) => {
  if (e.data?.offline === 'go') e.waitUntil(self.skipWaiting());
  if (e.data?.offline !== 'check') return;
  e.waitUntil(tell(e.source).then(look));   // a new version that was in before the page could listen
});
