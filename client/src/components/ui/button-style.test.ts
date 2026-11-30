import assert from "node:assert/strict";
import { test } from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeProvider } from "../../contexts/ThemeContext";
import { RetroButton } from "../retro/RetroButton";
import { Button, type ButtonProps } from "./button";

test("shared buttons decorate only labeled primary and outline actions", () => {
  for (const variant of [undefined, "default", "outline", "destructive", "secondary", "ghost"] as const) {
    for (const size of [undefined, "sm", "lg", "icon"] as const) {
      const html = renderToStaticMarkup(React.createElement(Button, { variant, size }, "Action"));
      const expected = size !== "icon" && (variant === undefined || variant === "default" || variant === "outline");
      assert.equal(html.includes("holo-border"), expected, `${variant ?? "default"}/${size ?? "default"}`);
    }
  }
});

test("decorated buttons preserve asChild links and disabled form attributes", () => {
  const link = renderToStaticMarkup(React.createElement(Button, { asChild: true, variant: "outline" },
    React.createElement("a", { href: "/docs", "aria-disabled": true }, "Docs")));
  assert.match(link, /^<a /);
  assert.match(link, /href="\/docs"/);
  assert.match(link, /aria-disabled="true"/);
  assert.match(link, /holo-border/);
  assert.doesNotMatch(link, /<button|<span/);

  const props: ButtonProps = { disabled: true, type: "submit", name: "send", value: "message" };
  const button = renderToStaticMarkup(React.createElement(Button, props, "Send"));
  assert.match(button, /disabled=""/);
  assert.match(button, /type="submit"/);
  assert.match(button, /name="send"/);
  assert.match(button, /value="message"/);
});

test("icon-only buttons stay undecorated even without the explicit icon size", () => {
  const icon = React.createElement("svg", { "aria-hidden": true });
  for (const size of [undefined, "sm", "lg"] as const) {
    const html = renderToStaticMarkup(React.createElement(Button, { size, "aria-label": "Settings" }, icon));
    assert.ok(!html.includes("holo-border"));
  }
  const labeled = renderToStaticMarkup(React.createElement(Button, null,
    React.createElement(React.Fragment, null, icon, React.createElement("span", null, "Send"))));
  assert.match(labeled, /holo-border/);
});

test("RetroButton retains its variants and excludes ghost and icon controls", () => {
  // The CLI's classic JSX transform needs React in scope for legacy components.
  // Vite uses the automatic runtime; keep this shim confined to synchronous SSR.
  const runtime = globalThis as typeof globalThis & { React?: typeof React };
  const previous = runtime.React;
  runtime.React = React;
  try {
    for (const variant of ["default", "primary", "ghost"] as const) {
      for (const size of ["sm", "md", "lg", "icon"] as const) {
        const html = renderToStaticMarkup(React.createElement(ThemeProvider, null,
          React.createElement(RetroButton, { variant, size, disabled: true, children: "Action" })));
        assert.equal(html.includes("holo-border"), variant !== "ghost" && size !== "icon", `${variant}/${size}`);
        assert.match(html, new RegExp(`retro-button--${variant}`));
        assert.match(html, /disabled=""/);
      }
    }
    const iconOnly = renderToStaticMarkup(React.createElement(ThemeProvider, null,
      React.createElement(RetroButton, {
        size: "sm", "aria-label": "Settings", children: React.createElement("svg", { "aria-hidden": true }),
      })));
    assert.ok(!iconOnly.includes("holo-border"));
  } finally {
    if (previous === undefined) delete runtime.React;
    else runtime.React = previous;
  }
});
