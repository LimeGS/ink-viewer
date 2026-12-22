# Ink Viewer

[![Dependency audit](https://github.com/LimeGS/ink-viewer/actions/workflows/audit.yml/badge.svg?branch=main)](https://github.com/LimeGS/ink-viewer/actions/workflows/audit.yml)
[![Coverage ≥90%](https://github.com/LimeGS/ink-viewer/actions/workflows/tests.yml/badge.svg?branch=main&label=coverage%20%E2%89%A590%25)](https://github.com/LimeGS/ink-viewer/actions/workflows/tests.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Explore, compare and annotate 2D ink-detection maps from Vesuvius scroll datasets in your browser.**

By Leonel Wainer and Paulo Sergio Camillo. The visual front end of [ink-sdk](https://github.com/LimeGS/ink-sdk): run any of its ink models on a segment from the viewer, compare the maps side by side, and check a suspected letter against the CT before trusting it.

Run on macOS, Linux, Windows or your own server with local, HTTP or S3 data. No GPU or cloud provider is required. Browse the maps the Vesuvius Challenge team publishes with no setup, or bring your own prepared dataset; maps, annotations, credentials and machine settings stay outside this repository.

![The viewer browsing the official Vesuvius Challenge ink maps, read straight from the open-data bucket](docs/images/ui-overview.jpg)

A two-minute tour: official maps, labeling a full-resolution crop, Super filters and running an ink-sdk model.

https://github.com/user-attachments/assets/d47ffca1-7ff0-44b8-ae6c-ada94b753237

## Features

- Search and filter scrolls, segments, model runs and depth offsets in one explorer.
- Compare models side by side and inspect contrast, gamma, thresholds and colour-map treatments.
- Review existing v5 scores, quality gates and calibrated measurements when supplied by the dataset.
- Paint ink and reviewed non-ink, undo edits, import masks and export matched annotation pairs with grid provenance.
- Browse with lazy thumbnails and previews; annotate on the full-resolution original raster.
- Run a public ink model on the open segment through [ink-sdk](https://github.com/LimeGS/ink-sdk) (optional) and add its maps to the list.
- Click a map point to see the CT cross-section through it, with the segment's mesh drawn on top (optional).
- Browse every ink map the Vesuvius Challenge team publishes, indexed from the open-data bucket's own catalog and refreshed daily; gigapixel maps open as a reduced view and are labeled one full-resolution crop at a time.
- Review and correct VSkinox's [Herculaneum ink-label dataset](https://huggingface.co/datasets/vincentl065/herculaneum-ink-labels) on its own CT layers, read straight from Hugging Face.
- Mirror saved annotations to a Hugging Face dataset (optional).

The frontend uses JavaScript, HTML and CSS; Python serves data and validates saves. There is no frontend build step. The viewer does not train models or render 3D meshes; inference runs only through the optional ink-sdk integration, and CT is read only for cross-sections. Missing scores and calibration remain unknown.

![Cross-sections: the mesh on its sheet (left) and cutting across the layers (right)](docs/images/cross-sections.jpg)

![Labeling ink and no-ink on a full-resolution crop of a 2.4 Gpx PHercParis4 map](docs/images/annotate.jpg)

![Running an ink-sdk model on the open segment from the viewer: the list of public models](docs/images/inksdk.jpg)

To run models from the viewer, install [ink-sdk](https://github.com/LimeGS/ink-sdk) in its own environment and point the viewer at it, with a writable folder for the new maps:

```bash
INK_SDK_PYTHON=/path/to/ink-sdk/.venv/bin/python ink-viewer --source official --annotations /path/to/annotations
```

<details>
<summary><b>How it helps when hunting for letters</b></summary>

- **Compare models on the same segment.** Public ink models disagree, and a shape seen by one model only is weak evidence. Run several ink-sdk models (Reader V3, Argus V3, TRACE v3B, the A-hn seeds and others) on the open segment and flip between their maps without leaving the page.
- **Check the layer order.** ink-sdk writes both depth directions; real ink shows up in one of them, while material texture and noise tend to look alike in both.
- **Look under a mark before believing it.** Click a point to see the CT cross-section with the mesh drawn on it: a mark where the mesh leaves its sheet, crosses a gap or follows a crack is not ink.
- **Turn what you see into labels.** Paint ink and reviewed non-ink on the full-resolution map and export the masks on the map's own grid, ready for fine-tuning.

</details>

## Quick start

Requires **Python 3.10+**, Git, macOS, Linux or Windows, and a current browser with Canvas and IndexedDB support. Node.js is needed only for development tests.

```sh
git clone https://github.com/LimeGS/ink-viewer.git
cd ink-viewer
python3 -m venv .venv
source .venv/bin/activate
python -m pip install .
ink-viewer --source /absolute/path/to/dataset
```

<details>
<summary><b>Windows (PowerShell, no WSL needed)</b></summary>

```powershell
git clone https://github.com/LimeGS/ink-viewer.git
cd ink-viewer
py -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install .
ink-viewer --source official
```

If PowerShell refuses to run `Activate.ps1`, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once. Saving annotation pairs uses directory links: with Developer Mode on they are symlinks, otherwise directory junctions, which need no administrator rights. The managed-release tool (`ink-viewer-deploy`) is aimed at Linux servers.

</details>

Open **[http://127.0.0.1:8797/all-gallery/index.html](http://127.0.0.1:8797/all-gallery/index.html)**. Keep the process running; stop it with `Ctrl+C`. `python -m ink_viewer` is an equivalent entry point.

The dataset must have a compatible viewer manifest. For a local catalog containing `PHerc.../segments/<segment>/ink-detection/` with catalog-named PNG or single-page integer TIFF maps, inspect discovery and generate its index first:

```sh
ink-viewer-manifest --source /absolute/path/to/catalog --dry-run
ink-viewer-manifest --source /absolute/path/to/catalog
ink-viewer --source /absolute/path/to/catalog
```

This creates `_viewer/manifest.json` and `_viewer/index-info.json`, without rewriting maps. The Spanish flag names (`--origen`, `--anotaciones`, `--s3-perfil`, `--ct-origen`) still work. See [dataset layout and naming](docs/guide.md#prepare-a-dataset) for requirements and existing manifest formats.

<details>
<summary><b>Save annotations</b></summary>

Create a separate local directory and supply it at startup:

```sh
mkdir -p "$HOME/ink-viewer-annotations"
ink-viewer --source /absolute/path/to/dataset \
  --annotations "$HOME/ink-viewer-annotations"
```

Omitting `--annotations` disables server saves; browser-local editing and downloads remain available. Browser storage is not a backup. Saves go to the configured folder on the server, even when maps come from S3; the source bucket is not modified. Add `--annotations-hf user/dataset` to also mirror each saved pair to a private Hugging Face dataset ([details](docs/guide.md#mirror-annotations-to-hugging-face)).

Masks retain the original image grid. Binary-pair, ink-only and tri-state imports have different meanings for unknown pixels; read [annotation formats and integrity](docs/guide.md#annotation-formats-and-integrity) before exchanging labels.

</details>

## Try it in two minutes

No data of your own needed. After installing, open a small public sample: one crop of the PHerc0211 segment that won a First Letters prize, with maps from four ink models (Studio softloss, Argus V3, Reader V3, TRACE v3B) in both layer orders, plus the CT surface.

```sh
ink-viewer --source https://huggingface.co/datasets/pscamillo/ink-viewer-sample/resolve/main
```

Open http://127.0.0.1:8797. The Greek letters show in the `-order-a` maps; switch to `-order-b` to see what the same models give with the depth order flipped. See the [dataset card](https://huggingface.co/datasets/pscamillo/ink-viewer-sample) for credits and licence (CC BY-NC 4.0).

To browse every ink map the team has published instead (around 700 maps from 14 scrolls, read straight from the public bucket, no credentials):

```sh
ink-viewer --source official
```

The first start takes a few seconds to build the index from the bucket's `metadata.json`; see [the guide](docs/guide.md#browse-the-official-vesuvius-challenge-maps).

## Data sources

### Official Vesuvius Challenge maps

```sh
ink-viewer --source official
```

Indexes every ink map in the public open-data bucket from its `metadata.json` (no credentials, no manifest to prepare) and refreshes the index daily. Maps too large to label in a browser open as a reduced view; **Label a crop** opens an 8192 px full-resolution window to label. See [the guide](docs/guide.md#browse-the-official-vesuvius-challenge-maps). Cropping these TIFF maps needs the `crop` extra: `python -m pip install ".[crop]"`.

### Herculaneum ink labels (VSkinox)

```sh
python -m pip install ".[corte]"
ink-viewer --source ink-labels --annotations /path/to/annotations
```

Opens [VSkinox's ink-label dataset](https://huggingface.co/datasets/vincentl065/herculaneum-ink-labels) (1,609 squares from 10 scrolls and fragments, one labelling rule for every source) straight from Hugging Face, with nothing to download first. Each entry is one series whose depth offsets are its 21 CT surface layers; search by entry name, or by quality and role (`q5`, `reference`). In **Label**, **Mask files → load saved mask** brings in the dataset label as a mask pair (ink, sure background, and ignore left unpainted) to review and correct; corrections are saved as ordinary pairs in the annotations folder. CC BY-NC 4.0: when you use the labels, credit VSkinox and the original label authors listed on the [dataset card](https://huggingface.co/datasets/vincentl065/herculaneum-ink-labels). See [the guide](docs/guide.md#review-the-herculaneum-ink-label-dataset).

<details>
<summary><b>Screenshot</b></summary>

![A PHerc0500P2 entry of the ink-label dataset in the viewer: its dataset label loaded as a mask pair, ink in green, sure background in red, ignore unpainted](docs/images/inklabels.jpg)

</details>

<details>
<summary><b>Public S3 or HTTP, without credentials</b></summary>

Use the dataset's HTTPS object endpoint, replacing the placeholders:

```sh
ink-viewer --source \
  "https://YOUR_BUCKET.s3.YOUR_REGION.amazonaws.com/YOUR_DATASET_PREFIX"
```

Point to the indexed dataset root, not a PNG or AWS Console page. The index and referenced maps must be publicly readable. HTTP cannot discover a catalog by directory listing: public objects alone are insufficient without a viewer manifest. The same command accepts another HTTP server or CDN root.

</details>

<details>
<summary><b>Authenticated S3 and compatible storage</b></summary>

```sh
ink-viewer --source s3://YOUR_BUCKET/YOUR_DATASET_PREFIX \
  --s3-profile research --s3-region YOUR_REGION
```

Omit `--s3-profile` to use the standard SDK credential chain. Add `--s3-endpoint https://storage.example.org` for a compatible store. The current `s3://` mode uses SDK authentication; use HTTPS for anonymous public browsing.

</details>

See the guide for [public index preparation and publication](docs/guide.md#connect-to-public-s3), [authenticated storage](docs/guide.md#authenticated-s3-and-compatible-storage), and [configuration flags, environment variables and JSON](docs/guide.md#configuration).

## Self-hosting

Install and run the same application on your server; it listens on **127.0.0.1:8797**.

<details>
<summary><b>SSH tunnel, ports and services</b></summary>

To access it from your laptop:

```sh
ssh -N -o ExitOnForwardFailure=yes \
  -L 127.0.0.1:8797:127.0.0.1:8797 user@your-server
```

Open the same localhost URL on the laptop and keep both the server and tunnel running. Use matching local and remote ports because the application checks the Host header. If `8797` is occupied, choose another port on both sides and start the viewer with that `--port`.

The guide covers [persistent Linux services](docs/guide.md#deploy-on-your-own-server) and optional [managed releases, previews and rollback](docs/guide.md#managed-releases-previews-and-rollback). For public datasets, the same viewer also runs on GitHub Pages.

### GitHub Pages

Use the source menu in the header to switch datasets. Each selection has a shareable URL.

- **All official maps** opens the Vesuvius Challenge catalog. Published JPEGs are browse-only previews with a link to the original TIFF. **Full resolution** decodes supported TIFFs over HTTPS or localhost (single-page unsigned grayscale or RGB, up to 16 bits, 32 MiB and 16 million pixels, at most 16,384 pixels per side).
- **VSKinox Label Collection** opens every entry on its CT surface layer (layer 11 of `layers.zarr`, decoded in the browser) with label style A loaded as the working mask, ready to label: green ink, red background, ignore and outside left unpainted. **CT + labels A / C** shows VSkinox’s published comparison; a label style (A–D) shows its native pixels with a class palette and opens the original PNG. Whole-segment entries (over 16 Mpx, the `machine_1um` role) open as a reduced, browse-only label; label them in the Python viewer. Individual CT depth layers are available in the Python viewer. [Dataset and attribution](https://huggingface.co/datasets/vincentl065/herculaneum-ink-labels)
- **Custom HTTP / S3** accepts an image URL, a JSON viewer manifest, an indexed dataset root or a public `s3://bucket/prefix/`. A prefix in the official bucket filters the catalog when matching maps exist. Other unindexed S3 prefixes need public `ListBucket` access to discover images. An indexed source only needs readable objects. Remote hosts must allow cross-origin GET requests from the Pages origin; use HTTPS URLs on the public site.

On a native-resolution map, **Label** opens the editor. For an official TIFF preview, select **Label**, enter the crop width and height in pixels (up to 6144 each), then click the map. Use the same dimensions and position to reopen an earlier crop. **Whole map** returns to the preview. In the VSKinox collection, entries open ready to label; from the comparison, **Label** opens native style A. Choose another style if needed and use **Load published label** to start from its pixels. Ignored and outside pixels stay unsupervised.

Use **Download masks** to save the ink and supervision PNGs locally, or **Upload masks** to send the same pair to one of these destinations:

- **Hugging Face** commits both files together to an existing dataset with a token that has write access. Each export goes into a new folder named for its scroll, segment and depth.
- **Amazon S3** takes one HTTPS presigned PUT URL per PNG. Sign for `image/png` or leave the content type unsigned. The bucket must allow PUT requests with `Content-Type` from the viewer's origin in its CORS configuration. Use fresh object keys to retain previous uploads.

GPU inference, CT cross-sections and server crops require the Python service.

To publish, select **Settings → Pages → Build and deployment → GitHub Actions**, then run **Static viewer on GitHub Pages** from the Actions tab. Each build refreshes both catalog indexes. To try the same build locally:

```sh
npm ci
python3 scripts/build_pages.py build/ink-viewer
python3 -m http.server 8000 --directory build
```

Open `http://localhost:8000/ink-viewer/`. For an offline build, pass a saved official `metadata.json` or `metadata.json.gz` with `--metadata` and the ink-labels `entries.csv` with `--ink-labels-csv`. The browser reads the images directly from their data hosts.

</details>

## Security

Ink Viewer assumes a **trusted operator**. It has no user accounts or per-user authorization. The source picker acts with the server account's filesystem and network permissions, so application access grants more than access to the selected dataset.

<details>
<summary><b>Hardening, reporting and audits</b></summary>

Keep access private through loopback/SSH, run with least privilege, keep credentials outside Git and browser code, and back up annotations. Shared deployments need access control and integration with Host/Origin checks; HTTPS alone is not authentication. See the [security guidance](docs/guide.md#security) for details.

Report vulnerabilities privately using **Report a vulnerability** on the [Security tab](https://github.com/LimeGS/ink-viewer/security), if available. Otherwise, open a minimal issue requesting a private contact without publishing exploit details or sensitive data. Include the affected commit, impact and a synthetic reproduction in the private report.

Dependency audits run on pushes and pull requests. A passing badge means the tools found no known dependency advisories at that time; it is not a complete security assessment.

</details>

## Contributing

Bug fixes, documentation and synthetic test fixtures are welcome. Use [issues](https://github.com/LimeGS/ink-viewer/issues) for ordinary bugs or proposals; include reproduction steps, expected/actual behaviour and relevant software versions. Discuss substantial changes first, then submit a focused pull request from a branch on your fork against `main`.

<details>
<summary><b>Development setup and checks</b></summary>

For development, use Node 24 (CI's version), activate the Python virtual environment above, and install test dependencies:

```sh
python -m pip install -e '.[test]'
npm ci
ruff check . && ruff format --check .
python -m unittest discover -s tests/python -p 'test_*.py'
npm test
```

CI enforces **≥90% line coverage separately for Python and browser JavaScript**, Ruff lint and formatting for Python, plus dependency audits. Use the [full coverage and audit commands](docs/guide.md#run-checks) before submitting. Add meaningful tests for changed behaviour and screenshots for UI changes; also verify UI changes in a real browser, since DOM unit tests do not establish visual correctness.

Keep code under `src/` and research data, generated reports, local settings and secrets outside Git. Preserve native image coordinates, mask ownership and calibration. Explain the problem, resulting behaviour and validation in your pull request. See [architecture and source layout](docs/architecture.md) and the [development reference](docs/guide.md#development-reference).

</details>

## Documentation

- [User and deployment guide](docs/guide.md): dataset formats, S3 publishing, configuration, systemd, releases, annotations, troubleshooting and development checks.
- [Architecture](docs/architecture.md): component boundaries, browser loading and source releases.
- CLI reference: `ink-viewer --help`, `ink-viewer-manifest --help`, `ink-viewer-deploy --help`.

## Licenses

Application code uses the [MIT License](LICENSE). The bundled Inter font retains its [SIL Open Font License](LICENSE-Inter.txt). Third-party datasets and research assets keep their owners' licenses; MIT does not grant rights to those assets.
