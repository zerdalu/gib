import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { injectPrerenderedHtml, resolveOutputHtmlPath } from "./prerender.ts";

const SAMPLE_TEMPLATE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Gib</title>
    <meta name="description" content="Default description." />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="https://gib.zerdalu.com/" />
    <meta property="og:title" content="Gib Default" />
    <meta property="og:description" content="Default OG description." />
    <meta property="og:image" content="https://gib.zerdalu.com/og.png" />
    <meta name="twitter:title" content="Gib Default" />
    <meta name="twitter:description" content="Default OG description." />
    <meta name="twitter:image" content="https://gib.zerdalu.com/og.png" />
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

describe("prerender helpers", () => {
  it("maps static route paths to Cloudflare auto-trailing-slash HTML paths", () => {
    expect(resolveOutputHtmlPath("/out", "/")).toBe(join("/out", "index.html"));
    expect(resolveOutputHtmlPath("/out", "/about")).toBe(join("/out", "about.html"));
    expect(resolveOutputHtmlPath("/out", "/docs/getting-started")).toBe(join("/out", "docs", "getting-started.html"));
  });

  it("injects prerendered markup, data attribute, and escaped SEO tags safely", () => {
    const html = injectPrerenderedHtml(SAMPLE_TEMPLATE, {
      routePath: "/pricing",
      appHtml: "<main><h1>Pro $19 &amp; $&amp;</h1></main>",
      meta: {
        title: 'Pricing <"$19">',
        description: "Transparent plans starting at $19/mo.",
        robots: "index, follow",
      },
    });

    expect(html).toContain(
      '<div id="root" data-prerendered-path="/pricing"><main><h1>Pro $19 &amp; $&amp;</h1></main></div>',
    );
    expect(html).toContain("<title>Pricing &lt;&quot;$19&quot;&gt;</title>");
    expect(html).toContain('<meta name="description" content="Transparent plans starting at $19/mo." />');
    expect(html).toContain('<meta property="og:url" content="https://gib.zerdalu.com/pricing" />');
    expect(html).toContain('<link rel="canonical" href="https://gib.zerdalu.com/pricing" />');
    expect(html).toContain('<meta name="robots" content="index, follow" />');
  });
});
