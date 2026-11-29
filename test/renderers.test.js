import test from "node:test";
import assert from "node:assert/strict";
import { JSONUIGenerator } from "../src/json-ui-generator.js";
import {
  applyCSPPolicy,
  escapeHtml,
  renderResourceHtml,
} from "../src/resource-renderer.js";

test("JSONUIGenerator renders tables, lists, objects, and escapes dangerous values", () => {
  const gen = new JSONUIGenerator();

  const tableHtml = gen.generate([
    { id: 1, name: "Alice", homepage: "https://example.com" },
    { id: 2, name: "<script>alert(1)</script>", homepage: "javascript:alert(1)" },
  ]);
  assert.match(tableHtml, /<table class="json-table">/);
  assert.match(tableHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(tableHtml, /<a href="https:\/\/example\.com"/);
  assert.doesNotMatch(tableHtml, /href="javascript:/);

  const listHtml = gen.generate(["alpha", "beta"]);
  assert.match(listHtml, /<ul class="json-list">/);
  assert.match(listHtml, /alpha/);

  const objHtml = gen.generate({
    created: "2026-01-15T10:30:00Z",
    active: true,
    empty: null,
  });
  assert.match(objHtml, /class="date-value"/);
  assert.match(objHtml, /class="boolean-value">true</);
  assert.match(objHtml, /class="null-value">null</);

  assert.equal(gen.generate([]), '<div class="empty-array">Empty array</div>');
  assert.equal(gen.isUrl("https://example.com/path"), true);
  assert.equal(gen.isUrl("javascript:alert(1)"), false);
  assert.equal(gen.isUrl("data:text/html,<h1>x</h1>"), false);
  assert.equal(gen.escapeHtml('a"b\'c<d>&e'), "a&quot;b&#39;c&lt;d&gt;&amp;e");
});

test("resource-renderer safely escapes srcdoc quotes and renders JSON, markdown, and CSP", () => {
  assert.equal(escapeHtml('<a href="x">'), "&lt;a href=&quot;x&quot;&gt;");

  const htmlOutput = renderResourceHtml({
    mimeType: "text/html",
    text: '<p class="greeting">Hello</p>',
    _meta: {
      "openai/widgetCSP": {
        connect_domains: ["https://api.example.com"],
        resource_domains: ["https://cdn.example.com"],
      },
    },
  });
  assert.match(htmlOutput, /<iframe/);
  // Double quotes inside srcdoc must be entity-encoded so the attribute stays intact
  assert.match(htmlOutput, /srcdoc="[^"]*&quot;UTF-8&quot;[^"]*"/);
  assert.match(htmlOutput, /connect-src https:\/\/api\.example\.com/);

  const jsonOutput = renderResourceHtml({
    mimeType: "application/json",
    text: '{"ok":true,"count":3}',
  });
  assert.match(jsonOutput, /&quot;ok&quot;: true/);

  const mdOutput = renderResourceHtml({
    mimeType: "text/markdown",
    text: "# Title\n**bold** [good](https://example.com) [bad](javascript:alert(1))",
  });
  assert.match(mdOutput, /<h1>Title<\/h1>/);
  assert.match(mdOutput, /<strong>bold<\/strong>/);
  assert.match(mdOutput, /<a href="https:\/\/example\.com"/);
  assert.doesNotMatch(mdOutput, /href="javascript:/);

  const cspHtml = applyCSPPolicy("<html><head><title>x</title></head></html>", {
    connect_domains: ["https://api.example.com"],
  });
  assert.match(cspHtml, /Content-Security-Policy/);
  assert.match(cspHtml, /connect-src https:\/\/api\.example\.com/);
});
