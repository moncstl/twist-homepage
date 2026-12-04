# V3 Trading Desk homepage
The public root renders one of the latest v3 delivered desktop/mobile templates at the 780px breakpoint. The two templates are adapted directly from the December 5 design export. The narrow preview's three device frames are a theme showcase, not three simultaneous phone views; production renders one handset layout with theme switching.

- `v3-public-data.js` maps existing, read-only public JSON. No design samples are loaded at runtime. Missing observations and unverifiable fields are left unfilled. The highlighted scenario band is based on the published calendar, not a current recommendation.
- `v3-runtime.js` interprets plain data bindings in reviewed local templates. No design-editor runtime, eval, or script injection is used. React and the Pretendard font retain their applicable licenses in `vendor/`.
- Existing detailed routes remain accessible on `market-detail.html` for the time-series chart and related tools; the old dashboard is not loaded in the new home.
- Manual responsive regression: serve the checkout, with `playwright-core` available run `CHROMIUM_PATH=/path/to/chrome node tests/v3-original.cjs http://localhost:8000/index.html`. Optional `V3_SCREENSHOTS` points to a writable output directory. The separate chart regression continues to run unchanged.
- Studio 01 is unchanged. Before enabling it, confirm that the publisher does not overwrite this public entry point, templates or assets.
