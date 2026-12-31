// The service worker of the app on its own site: after the first visit it works without internet (docs/architecture.md, Offline).
// Every page keeps the version it started with. A new version is fetched as a whole beside the old one, every file checked against
// its hash, and is what the next page gets. Only files of this site under app/, rules/ and catalog/ are answered here; Google,
// jsDelivr and everything else go to the network as if this worker were not there. It never touches localStorage.
const FILES = {
  // files: made by tools/offline.mjs
  'app/app.webmanifest': '0792621cef7f102f9b68',
  'app/css/app.css': '3fdcf545469e7d05ee33',
  'app/drive.json': 'dcb89dea56bbce8485f3',
  'app/i18n/nl.json': 'e1c031f7960c5d0f0ab4',
  'app/i18n/sv.json': '004f8e7ba1e0913547e8',
  'app/icons/192.png': 'a50ae44a4c64c59627df',
  'app/icons/512.png': 'ffd5accfa6f88ea01e0d',
  'app/icons/apple-180.png': '10c00e6c1c6e11fe2c50',
  'app/icons/maskable-512.png': '4a2261754372beb1cebb',
  'app/index.html': '0a52c31875fff33a2bdc',
  'app/js/analysis/brief.js': 'c2028b87bf8e4b4ba785',
  'app/js/analysis/budget.js': '3c6cfe8bb6c2cb3ce6ce',
  'app/js/analysis/checks.js': 'c94f2cac3c25c483149d',
  'app/js/analysis/deliveries.js': 'de51f292ff3db9fb7b49',
  'app/js/analysis/fixes.js': 'd196c2fc1fad580b1215',
  'app/js/analysis/index.js': '755927b49a30b15d13a3',
  'app/js/analysis/lists.js': '28ff6ab477c00a06ab1a',
  'app/js/core/builder.js': '21f5ea5b35ae11671981',
  'app/js/core/buildups.js': 'd66ddac7fdc6e986142e',
  'app/js/core/catalog.js': 'ae4b9ce14d47e6fd84f0',
  'app/js/core/finishes.js': '2ca97c6d8387f17ac48a',
  'app/js/core/furnish.js': 'fce766b5c7143b019509',
  'app/js/core/furnishplan.js': 'd1a652cf7d0eeff32504',
  'app/js/core/geom2d.js': '0be1fbeb50691d53195f',
  'app/js/core/geometry.js': '36b8832685f65509cdef',
  'app/js/core/model.js': '707de8795afc9b902ab9',
  'app/js/core/objects.js': '0767e3c42d1023b58c5c',
  'app/js/core/planedit.js': 'd7b431cea4badf03178a',
  'app/js/core/plot.js': 'db60c0ee9799d2e52e52',
  'app/js/core/project.js': 'd381bd06951199941ae6',
  'app/js/core/roles.js': '003946c156393c79bc3a',
  'app/js/core/sanitize.js': '563e0bfd847169b9709d',
  'app/js/generate/cladding.js': '3390d2af344fd0a29c23',
  'app/js/generate/common.js': 'e0d8f099b41c7e9f8e7b',
  'app/js/generate/fixings.js': '7f75f65b91fdb2b11a07',
  'app/js/generate/foundation.js': 'f3b7b00971e48bdb52f6',
  'app/js/generate/house/attictruss.js': '8cf3385eabd27a2aeb3e',
  'app/js/generate/house/bracing.js': 'f4a29f5b50ef2bcc6e2a',
  'app/js/generate/house/ceilingbattens.js': 'b3e98faa17b5ec6b6e65',
  'app/js/generate/house/ceilingline.js': '375d1791e78d607d3164',
  'app/js/generate/house/ceilingtie.js': '93d0206514b101f7fe31',
  'app/js/generate/house/chimneybay.js': '053e7f1489aa08e51557',
  'app/js/generate/house/collar.js': '5b10851a398904457ae4',
  'app/js/generate/house/conduits.js': 'f00e9d402a2efe05c847',
  'app/js/generate/house/connections.js': 'ed9eac470c6b606d319a',
  'app/js/generate/house/consumers.js': 'f37e7076fd5fe0317341',
  'app/js/generate/house/cooker.js': '0a90ddd20a1a29c612af',
  'app/js/generate/house/cornerboards.js': '160c30eeed0f96594013',
  'app/js/generate/house/crawl.js': 'b5eb8f0b745ce1e6bd08',
  'app/js/generate/house/crawlinner.js': 'ae34cb1678e9428c318f',
  'app/js/generate/house/crawlwalls.js': '0d2bff389956f21179a3',
  'app/js/generate/house/dormer.js': 'f5d1ba91f073935e0192',
  'app/js/generate/house/drainage.js': '10871bdf8a3efd8fccd8',
  'app/js/generate/house/ducts.js': 'd4db07b5629aee30be13',
  'app/js/generate/house/eavescladding.js': '9eb7add9ed0c9d7880cf',
  'app/js/generate/house/eavesfinish.js': 'a4ef3916c49b2b6892af',
  'app/js/generate/house/electrical.js': 'f20a4427c55fbc3f8222',
  'app/js/generate/house/facade.js': '2a39049979971ea09f2e',
  'app/js/generate/house/fire.js': 'b45fa76bce209b7a800e',
  'app/js/generate/house/fittings.js': 'd742122d0576b06338f0',
  'app/js/generate/house/floorbeam.js': '54c7e665119b4714ab98',
  'app/js/generate/house/floorceiling.js': '32d7991b3975a16e96af',
  'app/js/generate/house/floorgeom.js': '9891b2946cac9c3415fa',
  'app/js/generate/house/floorheating.js': 'a4d38e70553d4cb2b668',
  'app/js/generate/house/floorparts.js': 'd047aebb0346ad10cf22',
  'app/js/generate/house/footpost.js': '3c9bfceda2c398d802cb',
  'app/js/generate/house/frame.js': 'b988ac671927d22c7112',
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
  'app/js/generate/house/index.js': '289a37b713f61cf642f5',
  'app/js/generate/house/joints.js': '0a44c6bd591e16bde3e4',
  'app/js/generate/house/kneeframe.js': '1499ea61998d605c8802',
  'app/js/generate/house/landings.js': '31901e685b5fe6c13602',
  'app/js/generate/house/layers.js': '1f2f047996d01b9e8960',
  'app/js/generate/house/leanbeam.js': '38fb3f2bb345bb9dc624',
  'app/js/generate/house/leanrafters.js': '7bee2fa34c5d71475812',
  'app/js/generate/house/leanto.js': '767431b4dc760ae6576e',
  'app/js/generate/house/leanwall.js': '6362c06990919d41e818',
  'app/js/generate/house/leanwarm.js': '7a9e459856a3bc45fa42',
  'app/js/generate/house/loft.js': 'f647006d99779bd2d4c9',
  'app/js/generate/house/loftfloor.js': '0501317836aba3ae0d49',
  'app/js/generate/house/loftladder.js': '77c44b413f2a234e0bb0',
  'app/js/generate/house/lookout.js': 'd9721e347d9c4de32be4',
  'app/js/generate/house/meterroom.js': 'd19d2e3aec19c88b3d62',
  'app/js/generate/house/monorafters.js': '4fbef13a0b3ec8f66a20',
  'app/js/generate/house/monoroof.js': '69b3b70749170640dd98',
  'app/js/generate/house/nailers.js': '84b95f5d2fe69073f7d4',
  'app/js/generate/house/nailplates.js': '46df17b2e8d8c5e06e8a',
  'app/js/generate/house/openings.js': 'cd003e77b8e90fca2686',
  'app/js/generate/house/openingtrim.js': '21a984507ce4ac732b1c',
  'app/js/generate/house/outdoorunit.js': 'a18832feb5a52aa6b939',
  'app/js/generate/house/overhang.js': 'c8f4e09df4e53f9102c2',
  'app/js/generate/house/ownsupply.js': '850f72f8ab2ecd22a647',
  'app/js/generate/house/paint.js': '99040c0b8040177a3648',
  'app/js/generate/house/physics.js': 'ae4ee70c20cd1a89b663',
  'app/js/generate/house/piers.js': '0ee0e2d1bf0a857ed094',
  'app/js/generate/house/pipes.js': 'e2b1744edeec131918b0',
  'app/js/generate/house/plan.js': 'd49e3e024e62a0940281',
  'app/js/generate/house/planks.js': '1cea511849bf7b031c84',
  'app/js/generate/house/plotcheck.js': '878ff0fce8515a87a919',
  'app/js/generate/house/rafternotch.js': '3d7e1747fe18168195a0',
  'app/js/generate/house/rafterparts.js': '243c8671b99ab24757fa',
  'app/js/generate/house/railing.js': 'edd8412d948d553246af',
  'app/js/generate/house/ridgebeam.js': 'cee2be28773773452728',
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
  'app/js/generate/house/screens.js': 'bbe75aa0370628df1a75',
  'app/js/generate/house/servicefrost.js': '8617fe64396dc339e024',
  'app/js/generate/house/services.js': 'c528b18cfb461f48a582',
  'app/js/generate/house/setback.js': '4a905a28401f9437a8a1',
  'app/js/generate/house/showerheat.js': 'ae7d9ca6b38e5eb68e35',
  'app/js/generate/house/sitetruss.js': '4474b090131b4b7d8023',
  'app/js/generate/house/slab.js': '1a8ec64ac3a7eb289645',
  'app/js/generate/house/solar.js': 'dda5be42ce1db05d1496',
  'app/js/generate/house/sound.js': 'da11a5121ef7765b65f6',
  'app/js/generate/house/stability.js': 'd12d8e3ad6cf722bd9b7',
  'app/js/generate/house/stairdoors.js': '517d7cf769150313fd28',
  'app/js/generate/house/stairflight.js': '9a349811f139fe1e95d7',
  'app/js/generate/house/stairheadroom.js': '7777c951542efdded5fe',
  'app/js/generate/house/stairquarter.js': 'e6df4eda93438aabb2c4',
  'app/js/generate/house/stairrail.js': 'c2faf04a7ac2967355cb',
  'app/js/generate/house/stairs.js': '9daef60460bb6cd3b179',
  'app/js/generate/house/stairwall.js': '5cd1e85ca7888e648a56',
  'app/js/generate/house/stairwinder.js': '28b13def28498aecac5f',
  'app/js/generate/house/stepgable.js': 'c7bf06dc03dd1a01ef98',
  'app/js/generate/house/stepwall.js': '52b230a81637636ebe11',
  'app/js/generate/house/storey.js': '68a93bf19f4388024969',
  'app/js/generate/house/stove.js': 'b067b64e366998fa5445',
  'app/js/generate/house/studsplice.js': 'c213b624bf4374b28e5f',
  'app/js/generate/house/suction.js': 'dc429951fa491e480c73',
  'app/js/generate/house/terrace.js': '0dbcf5c6315583131394',
  'app/js/generate/house/tieroof.js': 'c32025de10e99b63749e',
  'app/js/generate/house/trussshape.js': '85402574f40d7668ed71',
  'app/js/generate/house/verge.js': 'e8a4565be8d627c67ec5',
  'app/js/generate/house/warmattic.js': 'c386f16ef180d233113f',
  'app/js/generate/house/warmbuildup.js': '5814abde1ebb2d317d5e',
  'app/js/generate/house/warmframe.js': '4bc27678ebeab45ac1e5',
  'app/js/generate/house/warmstep.js': '2de27589cee125a9cd63',
  'app/js/generate/house/waterpressure.js': 'b8f293681f305e449f00',
  'app/js/generate/house/wetfloor.js': 'c0cb5ae761c699b8b19d',
  'app/js/generate/house/wetlining.js': 'b1cae29e53ba0192ef2c',
  'app/js/generate/house/wetrooms.js': '864f8a3426db67b224ef',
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
  'app/js/import/rooms.js': 'a5158d42f435e1d025de',
  'app/js/output/buildupdrawing.js': 'd3f116f72acff144ca14',
  'app/js/output/ceilingplan.js': '72e4c96fd136bead7e8b',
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
  'app/js/output/junctiondetails.js': '198f974a11d47613d37f',
  'app/js/output/kneedetail.js': '63a5f3fe7e5095021c81',
  'app/js/output/loftdetails.js': 'b14f058086f06a36cd35',
  'app/js/output/nailing.js': 'e560ffd9698b0a5c08ab',
  'app/js/output/permitdoc.js': 'f7e41573d4c94f55accf',
  'app/js/output/permitplan.js': 'b1cb48f4f3a612f9499b',
  'app/js/output/permitset.js': 'ceefe2114b3f798fe398',
  'app/js/output/permitsite.js': 'd3a104a17dce3f05efe6',
  'app/js/output/permitviews.js': '50459f7b12796217e6c1',
  'app/js/output/plandrawing.js': 'bd17af22dc06a1b4bb8c',
  'app/js/output/planframe.js': 'dfc4136c8a7c3152fff0',
  'app/js/output/project2d.js': '26deee57930f780bb1d9',
  'app/js/output/report.js': '0e43e94789d755e355ee',
  'app/js/output/roofdetails.js': '1b6aa6b5ed51e8387cea',
  'app/js/output/servicesplan.js': 'f4ee28648b7d428f075c',
  'app/js/output/sheddetails.js': '90775ff96614577b2181',
  'app/js/output/sheets.js': 'ff2a200a233cdd0e8725',
  'app/js/output/slabplan.js': '6008f321913dbc8e576d',
  'app/js/output/stairdrawing.js': '35f5c748d1f386894ea2',
  'app/js/output/stovedetails.js': '88d69e8314468a05a6dd',
  'app/js/output/structuredetails.js': '4b0da7752afe4e131274',
  'app/js/output/surfaces3d.js': 'be0125051309a4a130de',
  'app/js/output/svgkit.js': '32354c5e287c17408786',
  'app/js/output/tables.js': 'b859e91b9d2233129850',
  'app/js/output/terracedrawing.js': '663faee2bc309e25c036',
  'app/js/output/trussdrawing.js': 'f78d060f2e89e48f96cd',
  'app/js/output/viewer3d.js': '9103aa40c971a6d70ac7',
  'app/js/output/walldetails.js': 'b5c2a6620c8b67647544',
  'app/js/output/walldrawing.js': 'bc6fee7155d7559ca522',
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
  'app/js/ui/cloud.js': 'cbcee72735cc55cabc84',
  'app/js/ui/cloudmenu.js': '0162b703e2a90d40225b',
  'app/js/ui/cloudsync.js': '07db28ba288232e3a295',
  'app/js/ui/common/direct.js': '562e966ad2f9f7793af6',
  'app/js/ui/common/icons.js': '7271ad0ddb1499c39ec9',
  'app/js/ui/common/onplan.js': 'cae1483712ae2361c063',
  'app/js/ui/common/shell.js': '64f29065042a5dc9b87e',
  'app/js/ui/drive.js': '9292b689c1390c39db40',
  'app/js/ui/drivemenu.js': 'f8e4a19033071f3e0a2b',
  'app/js/ui/fields.js': '447f645b5a0d554e9200',
  'app/js/ui/files.js': '2bf8554a76267e6e8f75',
  'app/js/ui/fixer.js': '8cd8bd27c7c5633b1164',
  'app/js/ui/fixtext.js': 'e1d823efe62c70026b9c',
  'app/js/ui/form.js': '2e66db93f7a4067453f9',
  'app/js/ui/framing.js': '33bce64f210f4dd5ad26',
  'app/js/ui/host.js': 'ada3de57a1cf609d281b',
  'app/js/ui/i18n.js': '3365e163e39049ebf0e8',
  'app/js/ui/importer.js': 'a794cfb09b81a425fc83',
  'app/js/ui/main.js': 'e4dd81bfbd94219d675b',
  'app/js/ui/objectpanel.js': '971130ec950c026f3399',
  'app/js/ui/offline.js': '8704c8facf6ce9af2b23',
  'app/js/ui/panel.js': 'f8bcd987c389e0ff8b66',
  'app/js/ui/planeditor.js': '450da7391684293ec19d',
  'app/js/ui/planview.js': '535504c1f72e5c206e4a',
  'app/js/ui/runner.js': 'c53e713f5b723bfa1589',
  'app/js/ui/store.js': '99bd6872b293c5b0350d',
  'app/js/ui/trial.js': '7f009958b20ae4622020',
  'app/js/ui/variants.js': '0a4d04c357f3d1943c8b',
  'app/js/ui/worker.js': '0db938e426e6d9c2db7e',
  'app/vendor/js-yaml.mjs': 'f8d4d413663bc40477cf',
  'app/vendor/three/OrbitControls.js': 'faabb4e8dfd9235ee4a9',
  'app/vendor/three/three.core.min.js': '05b2609338c76cd65daf',
  'app/vendor/three/three.module.min.js': '86bcee248b64f44bcfc2',
  'catalog/fasteners_se.yaml': '8c5b50a511d9ed94bb70',
  'catalog/materials_se.yaml': '214cc244c2a7fc37bbe5',
  'catalog/timber_se.yaml': 'c0effc73270fd9523c46',
  'rules/budget.yaml': 'b0c2e568b05070e5f7f2',
  'rules/building_types.yaml': '60f4c1728ae7f6b6777d',
  'rules/buildups.yaml': '2bd44b43adc4e0b1c6a6',
  'rules/climate.yaml': '5b3c9fc6a4f141aed9d4',
  'rules/deliveries.yaml': '30d2050aba1bcae3ccf8',
  'rules/framing.yaml': '4051c80bff8703af099c',
  'rules/permit.yaml': '1edd0fca4c6f68e656aa',
  'rules/physics.yaml': '9d10d5c89c2ada7e0bae',
  'rules/services.yaml': '9996741ca6632973f691',
  'rules/structure.yaml': 'b035781e9d8e5fd923c7',
};

const SCOPE = new URL(self.registration.scope).pathname, ROOT = new URL('../', self.registration.scope).href, PAGE = 'app/index.html';
const NAME = `timber-frame ${SCOPE} `, NOTES = `${NAME}notes`;   // more sites can share this address (github.io)
const MINUTE = 60000, LOOK = 6 * 60 * MINUTE, SURE = 15 * MINUTE;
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
  const had = await whole(), c = await caches.open(await current);
  try {
    await Promise.all(files.map(([f, r]) => c.put(ROOT + f, r)));
    await c.put(WHOLE, new Response('1'));
  } catch (e) { if (!had) await caches.delete(await current); throw e; }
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
  await store(await collect(!(await note('retired'))));   // any file that differs: no install, the version there was stays
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const version = await current, first = !(await versions()).some((n) => n !== version);
  const ours = new Set((await self.clients.matchAll({ type: 'window' })).map((c) => c.id));   // one of these without a note: no room for it, not known what it has
  for (const c of await pages()) {
    const was = await started(c.id);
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
  const kept = async () => {
    const version = (mode === 'navigate' ? null : await started(e.clientId)) ?? await current;
    await start(e.resultingClientId, version);   // a page, or a worker of a page
    return caches.match(ROOT + file, { cacheName: version });
  };
  e.respondWith(kept().catch(() => null).then((r) => r ?? fetch(e.request)));
});

// ---------- the site changed, but its list did not (tools/offline.mjs was forgotten) ----------
/**
 * Now and then compare every file with the site. A difference that is still there a quarter of an hour later (a deploy does not reach every
 * server at once) means that no update will ever come: step aside, so that the next load comes from the site.
 */
async function check() {
  if (await note('retired')) return;
  await tidy();
  const all = await whole(), suspect = await note('suspect'), last = await note('checked');   // not all: the browser cleaned up, or stopped halfway
  if (suspect ? Date.now() < suspect + SURE : all && Date.now() < (last ?? 0) + LOOK) return;
  try {
    const files = await collect(false);
    if (all) { await setNote('checked', Date.now()); await setNote('suspect', null); } else await store(files);
  } catch (e) {
    if (!(e instanceof Changed)) return;   // no network: nothing is known
    if (!suspect) { await setNote('suspect', Date.now()); return; }
    await setNote('retired', Date.now());
    await self.registration.unregister();
    for (const c of await pages()) c.postMessage({ offline: 'new' });
  }
}
/** One look at a time, also when more pages ask. */ let looking = Promise.resolve();
self.addEventListener('message', (e) => {
  if (e.data?.offline === 'go') e.waitUntil(self.skipWaiting());
  if (e.data?.offline !== 'check') return;
  e.waitUntil((async () => {
    // a new version that was in before the page could listen
    const from = /** @type {Client} */ (e.source), was = await started(from.id);
    if (was && was !== await current) from.postMessage({ offline: 'new' });
    await (looking = looking.then(check).catch(() => {}));
  })());
});
