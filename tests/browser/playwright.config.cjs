const path = require("node:path");
const {defineConfig} = require("@playwright/test");

const baseURL = "http://127.0.0.1:8765";
module.exports = defineConfig({
  testDir: __dirname,
  testMatch: "researcher.spec.cjs",
  use: {baseURL, browserName: "chromium"},
  webServer: {
    command: "python -B tools/preview_site.py build/researcher-site --port 8765",
    cwd: path.resolve(__dirname, "../.."),
    url: baseURL + "/explorer/index.html",
    reuseExistingServer: false,
  },
});
