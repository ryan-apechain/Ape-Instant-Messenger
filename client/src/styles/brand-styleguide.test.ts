import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import postcss, { type Root } from "postcss";

const globalCSS = postcss.parse(readFileSync(new URL("../index.css", import.meta.url), "utf8"));
const landingCSS = postcss.parse(readFileSync(new URL("./chat-landing.css", import.meta.url), "utf8"));

function declarations(css: Root, selector: string) {
  const values = new Map<string, string>();
  css.walkRules(rule => {
    if (rule.selector === selector && rule.parent?.type === "root") {
      rule.walkDecls(declaration => { values.set(declaration.prop, declaration.value); });
    }
  });
  return values;
}

test("brand type tokens preserve the supplied desktop point sizes and palette", () => {
  const tokens = declarations(globalCSS, ":root");
  const pointSizes = {
    "--type-navigation": 26, "--type-h1": 160, "--type-h2": 88,
    "--type-h3": 18, "--type-eyebrow": 16, "--type-body": 16, "--type-button": 22,
  };
  for (const [token, points] of Object.entries(pointSizes)) {
    const value = tokens.get(token) || "";
    const remSizes = [...value.matchAll(/([\d.]+)rem/g)].map(match => Number(match[1]));
    assert.ok(remSizes.length, `${token} must declare its desktop size`);
    assert.ok(Math.abs(remSizes.at(-1)! * 16 - points * 4 / 3) < .03, `${token} must match ${points}pt`);
  }
  for (const [token, color] of Object.entries({
    "--brand-blue": "#0054fa", "--brand-ink": "#020315", "--brand-pale": "#e2f0ff", "--brand-white": "#ffffff",
    "--brand-gn-blue": "#002787", "--brand-anchor-black": "#000000",
  })) assert.equal(tokens.get(token)?.toLowerCase(), color);
});

test("marketing headings and body roles use the intended brand font families", () => {
  const h1 = declarations(landingCSS, ".landing-hero h1").get("font") || "";
  const h2 = declarations(landingCSS, ".landing-features h2, .landing-developers h2").get("font") || "";
  const h3 = declarations(landingCSS, ".landing-feature-grid h3").get("font") || "";
  const body = declarations(landingCSS, ".landing-feature-grid p").get("font") || "";
  const eyebrows = declarations(landingCSS, ".ape-chat--landing .ape-chat__eyebrow").get("font") || "";
  assert.match(h1, /700.*var\(--type-h1\)\/1 var\(--font-display\)/);
  assert.match(h2, /700.*var\(--type-h2\)\/1 var\(--font-display\)/);
  assert.match(h3, /700.*var\(--type-h3\)\/1\.2 var\(--font-body\)/);
  assert.match(body, /400.*var\(--type-body\)\/1\.4 var\(--font-body\)/);
  assert.match(eyebrows, /700.*var\(--type-eyebrow\).*var\(--font-body\)/);
});

test("brand fonts are self-hosted and the placeholder Black font is not mapped", () => {
  const faces: string[] = [];
  globalCSS.walkAtRules("font-face", rule => { faces.push(rule.toString()); });
  assert.ok(faces.some(face => face.includes("Manuka-Bold.otf?v=b8eda085") && face.includes("font-weight: 700")));
  assert.ok(faces.some(face => face.includes("DM-Sans-400-700-latin.woff2") && face.includes("font-weight: 400 700")));
  assert.ok(!faces.some(face => face.includes("Manuka-Black")));
});

test("shared buttons use Manuka labels, blue primary fills and transparent outlines", () => {
  const labels = declarations(globalCSS, ".brand-button-label");
  assert.equal(labels.get("font-family"), "var(--font-display)");
  assert.equal(labels.get("font-weight"), "700");
  assert.equal(labels.get("font-size"), "var(--type-button)");
  const primary = declarations(globalCSS, ".retro-button.retro-button--primary");
  assert.equal(primary.get("background"), "var(--brand-blue)");
  assert.equal(primary.get("color"), "var(--brand-white)");
  assert.equal(primary.get("background-image"), "none");
  const outline = declarations(globalCSS, ".brand-button-outline");
  assert.equal(outline.get("background-color"), "transparent");
  assert.equal(outline.get("border-color"), "currentColor");
});

test("mobile type tokens follow desktop tokens without depending on route import order", () => {
  let mobileBody = "";
  let mobileButton = "";
  let responsivePosition = -1;
  globalCSS.nodes.forEach((node, index) => {
    if (node.type !== "atrule" || node.name !== "media" || node.params !== "(max-width: 760px)") return;
    responsivePosition = index;
    node.walkDecls(declaration => {
      if (declaration.prop === "--type-body") mobileBody = declaration.value;
      if (declaration.prop === "--type-button") mobileButton = declaration.value;
    });
  });
  const desktopPosition = globalCSS.nodes.findIndex(node => node.type === "rule" && node.selector === ":root");
  assert.ok(responsivePosition > desktopPosition);
  assert.equal(mobileBody, "1rem");
  assert.equal(mobileButton, "1.375rem");
});

test("landing sign-in actions stay on one line with a touch-friendly target", () => {
  const headerButton = declarations(landingCSS, ".ape-chat.ape-chat--landing .landing-nav .retro-button");
  assert.equal(headerButton.get("white-space"), "nowrap");
  assert.equal(headerButton.get("flex-shrink"), "0");
  assert.ok(parseFloat(headerButton.get("min-height") || "0") >= 44);
  assert.equal(declarations(landingCSS, ".ape-chat.ape-chat--landing").get("overflow-x"), "clip");
});

test("holographic borders are decorative and use the official gradient", () => {
  const edge = declarations(globalCSS, ".holo-border::before");
  assert.equal(edge.get("pointer-events"), "none");
  assert.equal(edge.get("position"), "absolute");
  assert.equal(edge.get("inset"), "0");
  let gradient = "";
  globalCSS.walkAtRules("supports", rule => {
    rule.walkDecls("background", declaration => {
      if (declaration.parent?.type === "rule" && declaration.parent.selector === ".holo-border::before") {
        gradient = declaration.value.toUpperCase();
      }
    });
  });
  for (const stop of ["#A281FF 10%", "#EB8280 33%", "#EBBF9A 66%", "#89D0FF 90%"]) {
    assert.ok(gradient.includes(stop), `Missing official stop ${stop}`);
  }
});

test("holographic hover respects disabled controls and reduced motion", () => {
  let enhanced = false;
  let reduced = false;
  globalCSS.walkRules(rule => {
    if (rule.selector.startsWith(".holo-border:hover")) {
      assert.ok(rule.selector.includes(":focus-visible"));
      for (const selector of rule.selector.split(",")) {
        assert.ok(selector.includes(":not(:disabled)"));
        assert.ok(selector.includes(':not([aria-disabled="true"])'));
      }
      enhanced = true;
    }
  });
  globalCSS.walkAtRules("media", rule => {
    if (rule.params === "(prefers-reduced-motion: reduce)") {
      rule.walkDecls("transition-duration", declaration => {
        if (declaration.parent?.type === "rule" && declaration.parent.selector === ".holo-border::before") {
          reduced = parseFloat(declaration.value) <= .01;
        }
      });
    }
  });
  assert.ok(enhanced);
  assert.ok(reduced);
});
