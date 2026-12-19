# Optional development tools

Run these scripts from the tools directory. Use Node 22 or later and run `npm install` here. Browser checks expect local Google Chrome and the website running at http://127.0.0.1:4173/ via `npm start` from the repository root.

- `node check-book.mjs` checks saving, reopening and filtering Passport entries with a simulated camera. Additional browser checks include `mirror-test.mjs`, `live.mjs`, `loop.mjs`, `switch.mjs`, `book-preview.mjs`, `check-sienna.mjs` and `smoke.mjs`. They use a temporary browser profile. PNG outputs in this directory are ignored by Git.
- The simulated AR stream uses the [scikit-image astronaut sample](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.astronaut), a public-domain photograph from NASA, under `fixtures/`. No personal camera footage is included.
- `node render-frames.mjs` regenerates the WebP thumbnails under `../dist/assets/frames/`. The file `three-kit.js` lists the exports bundled for the browser.
- `node export.mjs` builds the Orion Ink GLB in `generated/`. Use Blender in background mode with `--python finish.py` to rebuild Sienna from the raw Meshy model in `../design/models/`. The Blender inspection scripts `meshstudy.py` and `check_blender.py` take a GLB path after `--`. The front geometry check is in `front.py`.

None of these tools run on the public site.

## Track 03

- Run `node render-front.mjs` to rebuild the transparent frontal WebPs in `dist/assets/front` from the bundled 3D assets. Only the front portion of the frame is rendered, with the arms clipped behind the hinges.
- Run `node verify-portrait.mjs` to test decoding, the real image-mode detector, frame replacement, an unsuitable frame input, PNG download, evaluation rules, scenario entry and narrow layouts. An optional HTTPS URL targets a deployed instance. The test uses a temporary profile and the NASA sample.
- `node verify-demo.mjs` also checks that Compare transfers the current frame and a still into the portrait flow and releases the camera.
- `node verify-upload.mjs` covers cropping a simulated product page, starting live with an unfamiliar frame, fitting two styles independently, downloading a portrait and returning from AR. Pass an HTTPS base URL with a trailing slash to test a deployment. Set `FRAME_TEST` to a local product image to replace the default RF-101 input in the second pass. Set `MOTION=1` to test the full animation. The camera uses the NASA fixture. Local test screenshots may contain your product image.
- Rebuild the checked-in browser bundle from this directory with `npx esbuild three-kit.js --bundle --minify --format=esm --outfile=../dist/assets/three.js` after installing the development dependencies.
