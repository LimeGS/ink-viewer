const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');

const bootstrap = fs.readFileSync(path.join(__dirname, '../../static/pages.js'), 'utf8');
const page = 'https://example.org/ink-viewer/';
const root = 'https://data.example.org/run/';
const frame = '../catalog/PHerc123/segments/segment/ink-detection/map.tif';
const entries = [{id: 'series', scroll: 'PHerc123', frames: {0: frame}}];

async function open(source, files, version, decoder = false) {
  const html = '<header><span id="count"></span></header><footer><span id="title"></span></footer><div id="notice"></div><button id="etiq"></button><a id="download"></a>';
  const dom = new JSDOM(html, {url: page + '?source=' + encodeURIComponent(source), runScripts: 'outside-only'});
  const w = dom.window;
  if (version) Object.defineProperty(w.document, 'currentScript', {value: {src: page + 'pages.js?v=' + version}});
  w.fetch = async (target, options) => {
    assert.equal(options.credentials, 'omit');
    const url = new URL(target, page);
    assert(!url.pathname.startsWith('/api/'));
    const body = files[url.href];
    if (body instanceof Response) return body.clone();
    if (typeof body === 'string') return new Response(body, {headers: {'Content-Type':'application/xml'}});
    return Object.hasOwn(files, url.href) ? Response.json(body) : new Response(null, {status: 404});
  };
  if (decoder) Object.defineProperty(w.navigator, 'serviceWorker', {
    value: {register: async () => ({}), controller: {scriptURL: page + 'raster-worker.js'}},
  });
  w.OFFICIAL_FRAME = /^\.\.\/catalog\/.+\/ink-detection\//;
  w.etiqOn = false;
  w.previewOf = () => null;
  await w.eval(bootstrap);
  return w;
}

test('official catalog uses its published preview, locks labeling and retains the original TIFF URL', async () => {
  const file = 'PHerc123/segments/segment/ink-detection/map.tif';
  const w = await open('official', {[page + 'official.json']: {root: root.slice(0,-1), entries, previews: {[file]: 'small.jpg'}}}, 'test-version');
  try {
    assert.equal(w.VISOR_STATIC.defaultSeriesId, 'official_0181c8dd4c267c2b5e04');
    const map = w.VISOR_STATIC.select(frame, 'fixed');
    assert.equal(map.original, root + file);
    assert.equal(w.VISOR_STATIC.mapUrl(frame, 'fixed'), root + 'small.jpg?viewer=cors');
    assert.equal(w.document.querySelector('#etiq').disabled, true);
    assert.equal(w.visorPuedeGuardar, false);
    assert(w.document.querySelector('#count').hidden);
    assert(w.document.querySelector('#title').hidden);
    assert.equal(w.document.querySelector('script').src, page + 'viewer-static.js?v=test-version');
  } finally { w.close(); }
});

test('sample and document roots resolve maps, metadata and labels against the chosen dataset', async () => {
  for (const layout of ['sample', 'docroot']) {
    const files = layout === 'sample' ? {
      [root + '_viewer/index-info.json']: {schema: 'vesuvius.viewer-index.v1', layout, scroll: 'PHerc123'},
      [root + '_viewer/manifest.json']: entries
    } : {[root + 'all-gallery/manifest.json']: entries};
    files[root + 'rollos/PHerc123.json'] = {scroll: 'PHerc123', voxel_um: 8.2};
    const w = await open(root, files);
    try {
      assert.equal(w.VISOR_STATIC.defaultSeriesId, null);
      const folder = layout === 'sample' ? '' : 'catalog/PHerc123/';
      const png = frame.replace(/\.tif$/, '');
      assert.equal(w.VISOR_STATIC.mapUrl(png, 'global'), root + folder + 'segments/segment/ink-detection/map-global.png');
      assert.equal(w.VISOR_STATIC.select(png, 'fixed').preview, false);
      assert.equal(w.document.querySelector('#etiq').disabled, false);
      assert.equal(w.VISOR_BOOTSTRAP.rollos.PHerc123.voxel_um, 8.2);
      assert(w.visorKey('drawing').includes(root));
    } finally { w.close(); }
  }
});

test('unavailable remote index leaves the source picker usable', async () => {
  const w = await open(root, {});
  try {
    assert.match(w.document.querySelector('#notice').textContent, /Could not open this dataset/);
    assert(w.document.querySelector('header input'));
    assert.equal(w.document.querySelector('script'), null);
  } finally { w.close(); }
});

test('source picker exposes the presets and asks for a path only in custom mode', async () => {
  const preview = 'https://huggingface.co/datasets/test/resolve/main/entry/preview.jpg';
  const w = await open('ink-labels', {[page + 'ink-labels.json']: {root, entries}});
  try {
    const select = w.document.querySelector('header select'), input = w.document.querySelector('header input');
    assert.deepEqual(Array.from(select.options, o => o.value), ['official', 'ink-labels', 'custom']);
    assert.equal(select.value, 'ink-labels');
    assert.equal(select.selectedOptions[0].textContent, 'VSKinox Label Collection');
    assert(input.hidden);
    select.value = 'custom'; select.dispatchEvent(new w.Event('change'));
    assert(!input.hidden && input.required);
    assert.equal(w.VISOR_STATIC.select(preview, 'fixed').preview, true);
    assert.equal(w.VISOR_STATIC.mapUrl(preview, 'fixed'), preview);
    assert(w.document.querySelector('#etiq').disabled);
  } finally { w.close(); }
});

test('S3 image paths and a standalone HTTP manifest resolve to the published objects', async () => {
  const s3 = await open('s3://demo.bucket/images/paper.png', {});
  const http = await open(root + 'scans.json', {[root + 'scans.json']: [{...entries[0], frames: {0: 'nested/paper.png'}}]});
  try {
    assert.equal(s3.manifest[0].frames[0], 'https://s3.amazonaws.com/demo.bucket/images/paper.png');
    assert.equal(http.VISOR_STATIC.mapUrl('nested/paper.png','fixed'), root + 'nested/paper.png');
  } finally { s3.close(); http.close(); }
});

test('unindexed S3 prefix consumes every result page and preserves encoded image keys', async () => {
  const bucket = 'https://example-bucket.s3.amazonaws.com/';
  const list = bucket + '?list-type=2&encoding-type=url&prefix=maps%2F';
  const w = await open('s3://example-bucket/maps/', {
    [list]: '<ListBucketResult><Contents><Key>maps%2Fa%2Bb.png</Key></Contents><IsTruncated>true</IsTruncated><NextContinuationToken>next</NextContinuationToken></ListBucketResult>',
    [list + '&continuation-token=next']: '<ListBucketResult><Contents><Key>maps%2Fb%20c.tif</Key></Contents><Contents><Key>maps%2Findex.txt</Key></Contents><IsTruncated>false</IsTruncated></ListBucketResult>'
  });
  try {
    assert.deepEqual(Array.from(w.manifest, e => e.frames[0]), [bucket + 'maps/a%2Bb.png',bucket + 'maps/b%20c.tif']);
  } finally { w.close(); }
});

test('Label on a TIFF preview picks a crop and requests its native grid', async () => {
  const file = 'PHerc123/segments/segment/ink-detection/map.tif';
  const w = await open('official', {[page + 'official.json']: {root: root.slice(0,-1), entries, previews: {[file]: 'small.jpg'}}}, undefined, true);
  try {
    let choosing = false;
    const tool = {state: {crop: null}, choose() { choosing = true; }};
    w.recorteVista = tool;
    const viewer = w.VISOR_STATIC;
    assert.equal(viewer.select(frame, 'fixed').preview, true);
    viewer.prepareLabel();
    assert.equal(choosing, true);
    assert.equal(viewer.mapUrl(frame, 'fixed'), root + 'small.jpg?viewer=cors');
    tool.state.crop = {original: root + file, x:1024, y:2048, ancho:2048, alto:2048};
    assert.equal(viewer.select(frame, 'fixed').preview, false);
    const route = new URL(viewer.mapUrl(frame, 'fixed'));
    assert.equal(route.searchParams.get('crop'), '1024,2048,2048,2048');
    assert.equal(viewer.mapUrl(frame, 'fixed', 8), root + 'small.jpg?viewer=cors');
  } finally { w.close(); }
});

test('Label switches the published comparison to the native style A grid', async () => {
  const preview = 'https://huggingface.co/datasets/test/resolve/main/entry/preview.jpg';
  const w = await open('ink-labels', {[page + 'ink-labels.json']: {root, entries}}, undefined, true);
  try {
    const viewer = w.VISOR_STATIC, button = w.document.querySelector('#etiq');
    const style = w.document.querySelector('select[aria-label="Ink-label view"]');
    style.value = 'preview';
    w.show = () => viewer.select(preview, 'fixed');
    assert.equal(viewer.select(preview, 'fixed').preview, true);
    assert.equal(button.disabled, false);
    viewer.prepareLabel();
    assert.equal(viewer.reduced, false);
    const label = new URL('labels/style_A.png', preview).href;
    assert.equal(viewer.publishedLabel, label);
    assert.equal(new URL(viewer.mapUrl(preview, 'fixed')).searchParams.get('src'), label);
  } finally { w.close(); }
});

test('with a decoder the collection opens on the CT layer with style A as the mask', async () => {
  const preview = 'https://huggingface.co/datasets/test/resolve/main/entry/preview.jpg';
  const w = await open('ink-labels', {[page + 'ink-labels.json']: {root, entries}}, undefined, true);
  try {
    const viewer = w.VISOR_STATIC, style = w.document.querySelector('select[aria-label="Ink-label view"]');
    assert.deepEqual(Array.from(style.options, o => o.value), ['ct', 'preview', 'A', 'B', 'C', 'D']);
    assert.equal(style.value, 'ct');
    w.show = () => viewer.select(preview, 'fixed');
    assert.equal(viewer.select(preview, 'fixed').preview, false);
    assert.equal(w.document.querySelector('#etiq').disabled, false);
    assert.equal(viewer.publishedLabel, new URL('labels/style_A.png', preview).href);
    const ct = new URL(viewer.mapUrl(preview, 'fixed'));
    assert.equal(ct.href.split('?')[0], page + 'ink-ct.png');
    assert.equal(ct.searchParams.get('src'), new URL('layers.zarr/', preview).href);
    assert.equal(viewer.mapUrl(preview, 'fixed', 8), preview);
  } finally { w.close(); }
});

test('whole-segment entries fall back to a reduced, browse-only label with the reason', async () => {
  const preview = 'https://huggingface.co/datasets/test/resolve/main/big/preview.jpg';
  const zarray = new URL('layers.zarr/.zarray', preview).href;
  const w = await open('ink-labels', {[page + 'ink-labels.json']: {root, entries},
    [zarray]: {zarr_format: 2, shape: [21, 7280, 6800], chunks: [21, 256, 256], dtype: '|u1'}}, undefined, true);
  try {
    const viewer = w.VISOR_STATIC;
    let shown = 0;
    w.show = () => { shown++; };
    assert.equal(viewer.select(preview, 'fixed').preview, false);
    await new Promise(done => setTimeout(done, 20));
    assert.equal(shown, 1);
    const map = viewer.select(preview, 'fixed');
    assert.equal(map.preview, true);
    assert.match(map.caption, /Whole segment \(6800 × 7280 px\)/);
    assert.equal(viewer.publishedLabel, null);
    assert(w.document.querySelector('#etiq').disabled);
    assert.equal(new URL(viewer.mapUrl(preview, 'fixed')).href.split('?')[0], page + 'ink-label.png');
  } finally { w.close(); }
});

test('a decoder error explains itself instead of blaming CORS', async () => {
  const route = page + 'ink-ct.png?src=x';
  const w = await open('ink-labels', {[page + 'ink-labels.json']: {root, entries},
    [route]: new Response('This entry is a whole segment', {status: 422})}, undefined, true);
  try {
    assert.equal(await w.VISOR_STATIC.explainError(route), 'Cannot display this map: This entry is a whole segment');
    assert.equal(await w.VISOR_STATIC.explainError('https://elsewhere.example/ink-ct.png'), null);
  } finally { w.close(); }
});

test('png-grey decodes label classes from the PNG bytes, without a canvas', async () => {
  const zlib = require('node:zlib');
  const {decodeGreyPng} = require('../../static/png-grey.js');
  const crc = buffer => { let c = ~0; for (const b of buffer) { c ^= b; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (type, data) => { const out = Buffer.alloc(12 + data.length); out.writeUInt32BE(data.length);
    out.write(type, 4); data.copy(out, 8); out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length); return out; };
  const w = 4, h = 3, values = [0, 1, 2, 255, 1, 1, 0, 2, 255, 255, 0, 1];
  // Row filters 0 (none), 2 (up) and 1 (sub) exercise the unfiltering.
  const rows = [[0, ...values.slice(0, 4)], [2, ...values.slice(4, 8).map((v, x) => (v - values[x]) & 255)],
    [1, ...values.slice(8, 12).map((v, x) => (v - (x ? values[8 + x - 1] : 0)) & 255)]];
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(Buffer.from(rows.flat()))), chunk('IEND', Buffer.alloc(0))]);
  const label = await decodeGreyPng(png);
  assert.deepEqual([label.w, label.h, Array.from(label.data)], [w, h, values]);
  ihdr[9] = 2; // RGB: refused rather than misread
  await assert.rejects(decodeGreyPng(Buffer.concat([png.subarray(0, 8), chunk('IHDR', ihdr), png.subarray(33)])));
});

test('a browser that noises canvas readback gets a visible warning', async () => {
  const html = '<header><span id="count"></span></header><footer><span id="title"></span></footer><div id="notice"></div><button id="etiq"></button><a id="download"></a>';
  const dom = new JSDOM(html, {url: page + '?source=ink-labels', runScripts: 'outside-only'});
  const w = dom.window;
  w.HTMLCanvasElement.prototype.getContext = () => ({
    createImageData: (cw, ch) => ({data: new Uint8ClampedArray(cw * ch * 4)}),
    putImageData() {},
    getImageData: (x, y, cw, ch) => ({data: new Uint8ClampedArray(cw * ch * 4).fill(3)}),
  });
  w.fetch = async target => new URL(target, page).href === page + 'ink-labels.json'
    ? Response.json({root, entries}) : new Response(null, {status: 404});
  w.OFFICIAL_FRAME = /^$/; w.etiqOn = false; w.previewOf = () => null;
  await w.eval(bootstrap);
  try {
    assert.match(w.document.querySelector('header .staticWarning').textContent, /alters canvas pixels/);
  } finally { w.close(); }
});
