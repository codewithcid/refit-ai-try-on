# Optional development tools

## Store sharing and monitoring

Run `npm ci --prefix tools` from the project root with Node 22 and Chrome installed. Run `node tools/verify-cloud.mjs` for a local browser rehearsal. It checks consent, decodes the actual QR pixels with jsQR and pngjs, opens an isolated staff view, then verifies revocation. `node tools/build-passport.mjs` uses esbuild to create the ignored deployment template. The [AWS guide](../aws/README.md) explains how to deploy it and how the explicit `--live` rehearsal writes synthetic data to the hosted demo.

## Browser replay

From the project root, run `npm ci --prefix tools` once with Node 22 or later. This installs the pinned optional development tools. The website and `npm test` need no install.

```sh
npm run evaluate
npm run evaluate -- portrait.jpg round@132mm.png dark.webp
```

The first command uploads a public NASA fixture and studio front images. It runs separate cases for a single product, ten products, five illustrative widths of the same product and nine valid products plus one empty file. The second accepts a portrait and 1–10 named product files. Use distinct names before any width suffix. The runner starts a clean loopback server on an available port and launches installed Chrome, Edge or Playwright Chromium. Set `REFIT_BROWSER` to a Chromium executable to select a different installation.

The runner submits the real file pickers, checks that visible preview counts match the log, downloads **Save all**, verifies each PNG signature and dimensions, and compares the displayed pixels against the original. A missing output, unchanged image or late preview fails the run, with one expected failed slot in the mixed fixture. The five-width test checks increasing pixel span on one input. These checks cannot establish physical sizing, likeness, optical correctness or preference.

Each run writes numbered PNGs and `report.json` to an ignored `local-results/` subdirectory. Keep private outputs local. The saved [public example](../evidence/browser.json) contains no images or filenames. Timings include the queue. Separate navigation-to-controls, navigation-to-previews and navigation-through-export timings include setup. Browser launches and post-export validation are outside those timings.

Default **example** rates are ₹8/GB, ₹360/machine-hour and ₹0.02/attempt. Override all three together with `REFIT_INR_GB`, `REFIT_INR_HOUR` and `REFIT_INR_ATTEMPT`. Each slot reports the conservative elapsed and transfer estimate. The batch average shares those costs across successful images. The script preserves individual over-limit estimates in the report. Its exit status covers functional checks and speed. No sample rate can verify official cost.

## Other browser checks

Run the following scripts from the tools directory with local Google Chrome and the website running at http://127.0.0.1:4173/ via `npm start` from the repository root.

- `node check-book.mjs` checks saving, reopening and filtering Passport entries with a simulated camera. Additional browser checks include `mirror-test.mjs`, `live.mjs`, `loop.mjs`, `switch.mjs`, `book-preview.mjs`, `check-sienna.mjs` and `smoke.mjs`. They use a temporary browser profile. PNG outputs in this directory are ignored by Git.
- The simulated AR stream uses the [scikit-image astronaut sample](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.astronaut), a public-domain photograph from NASA, under `fixtures/`. No personal camera footage is included.
- `node render-frames.mjs` regenerates the WebP thumbnails under `../dist/assets/frames/`. The file `three-kit.js` lists the exports bundled for the browser.
- `node export.mjs` builds the Orion Ink GLB in `generated/`. Use Blender in background mode with `--python finish.py` to rebuild Sienna from the raw Meshy model in `../design/models/`. The Blender inspection scripts `meshstudy.py` and `check_blender.py` take a GLB path after `--`. The front geometry check is in `front.py`.

None of these tools run on the public site.

## Opening the studio

Run **Start Practice.cmd** in the extracted project folder on Windows, or run `npm run practice` from the project root. Open [Your picks](http://127.0.0.1:4173/#picks) and keep the server running. A browser opening `dist/index.html` directly from disk cannot import the app modules. The launcher checks for RE:FIT on the two local demo ports, 4173 and 4189, then shows offline instructions if neither is available. The online link requires an explicit click.

With the local studio running, use `node verify-startup.mjs` from the tools directory to test file launch, offline help and recovery from a failed module load.

## Track 03

- Run `node verify-cases.mjs` to check a single bad frame on a narrow screen, reset the collection, re-upload a renamed file and inspect the anonymous evidence export. It uses the NASA fixture.
- Run `node benchmark-picks.mjs --all --detail` to attempt one pair per product in the prepared gallery. The product stride is coprime to 448. The portrait stride is coprime to 321, so every portrait occurs once before any repeats. This includes the two groups of 40. The script prints aggregate results only.

- Run `node verify-picks.mjs` to check one failed product among ten, individual replacement, sizing, ZIP export, mobile widths and A/B comparison. Set `GALLERY` to a local gallery ZIP to test the sample browser. For event data use the loopback site.
- Run `node verify-studio.mjs` to test the built-in AI portrait and demo exclusions. Pass the loopback URL and `--detail` to check high-detail requests and the mobile sample dialog.
- With an authorised thumbnail archive in `source-data/gallery.zip`, run `python tools/prepare-originals.py "path/to/directory-with-three-Part-ZIPs"` from the project root using Python 3.13 and Pillow 12.2. This checks the expected groups of products and prepares local front views and portrait files up to 1,600 px. No Python code is needed to run the app. Start with `npm run practice`, use **Load event samples**, then check **High detail**. The ordinary ZIP picker uses only the gallery previews.
- Run `node benchmark-picks.mjs` against the local practice server. It reads 40 fixed pairs, times decoding through PNG export and prints aggregate data. The shared archive load is separate. Add `--holdout` for 40 other pairs with distinct faces and products. Both sets have been seen during development. Use `--detail` for the locally prepared higher-resolution inputs. Appearance, identity, per-machine cost and size accuracy require additional evidence. Pass a loopback base URL with a trailing slash for a non-default port.
- Run `node verify-gallery.mjs` and `node verify-gallery.mjs --detail` for extraction counts. Run `node verify-matrix.mjs` for six portraits covering three head directions and two relative brightness ranges. The resulting contact sheet in `source-data/matrix.jpg` is for private visual inspection. Keep the entire directory outside public Git and the deployed build.
- To recreate the ZIP helper, install fflate 0.8.2 and esbuild in a temporary directory, export `unzipSync` and `zipSync` from fflate in an entry module, then bundle it to `dist/assets/archive.js` using ESM and minification. Retain the MIT licence.

- Run `node render-front.mjs` to rebuild the transparent frontal WebPs in `dist/assets/front` from the bundled 3D assets. Only the front portion of the frame is rendered, with the arms clipped behind the hinges.
- Run `node verify-portrait.mjs` to test decoding, the real image-mode detector, frame replacement, an unsuitable frame input, PNG download, evaluation rules, scenario entry and narrow layouts. An optional HTTPS URL targets a deployed instance. The test uses a temporary profile and the NASA sample.
- `node verify-demo.mjs` also checks that Compare transfers the current frame and a still into the portrait flow and releases the camera.
- `node verify-upload.mjs` covers cropping a simulated product page, starting live with an unfamiliar frame, fitting two styles independently, downloading a portrait and returning from AR. Pass an HTTPS base URL with a trailing slash to test a deployment. Set `FRAME_TEST` to a local product image to replace the default RF-101 input in the second pass. Set `MOTION=1` to test the full animation. The camera uses the NASA fixture. Local test screenshots may contain your product image.
- Rebuild the checked-in browser bundle from this directory with `npx esbuild three-kit.js --bundle --minify --format=esm --outfile=../dist/assets/three.js` after installing the development dependencies.
