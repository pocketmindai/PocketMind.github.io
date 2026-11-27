# PocketMind — Offline On-Device AI Chat (PWA)

A 100% private, offline-capable personal AI assistant that runs open-source quantized LLMs directly in your browser using **WebGPU** with automatic **WASM/CPU fallback**—no backend server and no API keys required.

## Host for Free on GitHub Pages

1. **Create a GitHub repository** (e.g., `pocketmind`) and push these project files.
2. If deploying to a project subpath (`https://<username>.github.io/pocketmind/`), open `vite.config.ts` and add `base: '/pocketmind/',` inside `defineConfig`. (If deploying to a root custom domain or `<username>.github.io`, keep `base: '/'`).
3. Build the static production bundle:
   ```bash
   npm install
   npm run build
   ```
   This outputs the complete static PWA in `dist/`, including `index.html`, `sw.js` (Service Worker), `manifest.json`, icons, bundled fonts, and local ONNX WASM files (`dist/ort/`).
4. **Deploy to GitHub Pages**:
   - **Option A (GitHub Actions)**: Enable **Settings → Pages → Source: GitHub Actions** and add a workflow running `npm ci && npm run build` and deploying `./dist` with `actions/deploy-pages@v4`.
   - **Option B (Branch deploy)**: Push the contents of `dist/` to a `gh-pages` branch and set **Settings → Pages** to serve from `gh-pages`.

## Test 100% Offline Mode

1. Open your deployed HTTPS URL (or `npm run preview` locally) while connected to the internet.
2. Select a model (default: **Qwen2.5 0.5B**, ~460–490 MB; or **SmolLM2 360M**, ~260–350 MB for phones) and click **Download**.
3. Wait for the progress bar to reach `100%` and show the model as ready.
4. *(Optional)* Click **Install App** in the top bar (or Safari **Share → Add to Home Screen** on iOS).
5. **Turn off Wi-Fi / enable Airplane Mode** (or in Chrome DevTools open **Network → Offline**), then **reload the page**.
6. The top status indicator switches to **Offline**, and the app loads from the Service Worker while the AI model continues responding 100% locally.
