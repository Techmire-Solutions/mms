const { test } = require("node:test");
const assert = require("node:assert/strict");

test("enrichIsland fills tenant name, greeting and tagline", async () => {
  const { enrichIsland } = await import("./ssr-island/enrich.mjs");
  const html = `<!doctype html><html><body>
    <div class="mms-shimmer-box" style="width: 120px; height: 18px"></div>
    <h1 class="mms-boot-title">Welcome back to your madrasa dashboard</h1>
    <div class="mms-shimmer-box" style="width: 180px; height: 14px"></div>
  </body></html>`;

  const { html: out, replacements } = enrichIsland(html, {
    tenantName: "Responsive Shell Madrasa",
    greeting: "Assalamu Alaikum, Resp Admin",
    tagline: "Nurturing Knowledge & Character",
  });

  // A short greeting must not replace the deliberately larger generic heading.
  assert.deepEqual(replacements, ["tenantName", "tagline"]);
  assert.match(out, /Responsive Shell Madrasa/);
  assert.match(out, /Nurturing Knowledge &amp; Character/);
  assert.match(out, /Welcome back to your madrasa dashboard/);
});

test("enrichIsland escapes hostile values", async () => {
  const { enrichIsland } = await import("./ssr-island/enrich.mjs");
  const html = '<h1 class="mms-boot-title">x</h1>';
  const { html: out } = enrichIsland(html, { greeting: '<img src=x onerror="alert(1)">' });
  assert.doesNotMatch(out, /<img/);
  assert.match(out, /&lt;img/);
});

test("enrichIsland leaves html untouched when anchors or data are missing", async () => {
  const { enrichIsland } = await import("./ssr-island/enrich.mjs");
  const plain = "<html><body>no island here</body></html>";
  const { html: out, replacements } = enrichIsland(plain, { greeting: "hi" });
  assert.equal(out, plain);
  assert.deepEqual(replacements, []);
});

test("islandDataFrom exposes only header content", async () => {
  const { islandDataFrom } = await import("./ssr-island/enrich.mjs");
  const data = islandDataFrom(
    { user: { name: " Resp Admin ", email: "a@b.c", role: "super_admin" } },
    { workspace: { madrasaName: "Madrasa", tagline: "Tag", email: "x" } },
  );
  assert.deepEqual(data, {
    greeting: "Assalamu Alaikum, Resp Admin",
    tenantName: "Madrasa",
    tagline: "Tag",
  });
  assert.equal(JSON.stringify(data).includes("a@b.c"), false);
});
