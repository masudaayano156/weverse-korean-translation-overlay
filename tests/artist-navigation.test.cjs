"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../content.js"), "utf8")
  .replace(/\r\n?/g, "\n");
const from = source.indexOf("  function guardArtistNavigation(");
const to = source.indexOf("  const HOOK_MESSAGE_SOURCE", from);
assert.ok(from >= 0 && to > from);
const guardSource = source.slice(from, to);
assert.match(source, /window\.addEventListener\("click", guardArtistNavigation, true\)/);
assert.doesNotMatch(guardSource, /fetch\(|sendMessage|storage|location\.(?:assign|replace)|\.click\(/);

class Element {
  constructor({ classes = [], role = null, tag = "DIV", href = null, disabled = null } = {}) {
    Object.assign(this, { classes, role, tag, href, disabled, children: [], parentElement: null });
  }
  append(child) { child.parentElement = this; this.children.push(child); return child; }
  matches(selector) {
    return selector.split(",").some((part) => {
      const s = part.trim();
      if (s.startsWith(".")) return this.classes.includes(s.slice(1));
      if (s === '[role="button"]') return this.role === "button";
      if (s === "button") return this.tag === "BUTTON";
      if (s === "a[href]") return this.tag === "A" && this.href !== null;
      throw new Error(`Unexpected selector ${s}`);
    });
  }
  closest(selector) {
    for (let node = this; node; node = node.parentElement) if (node.matches(selector)) return node;
    return null;
  }
  contains(child) {
    for (let node = child; node; node = node.parentElement) if (node === this) return true;
    return false;
  }
  querySelector(selector) {
    for (const child of this.children) {
      if (child.matches(selector)) return child;
      const found = child.querySelector(selector);
      if (found) return found;
    }
    return null;
  }
  getAttribute(name) { return name === "aria-disabled" ? this.disabled : null; }
}

function harness(layout = "live", confirm = false) {
  const host = new Element();
  const profiles = new Element({ classes: [`${layout}-post-detail-layout-_-post_profiles`] });
  const artist = profiles.append(new Element({ role: "button", classes: ["DivAsButton-_-div_as_button"] }));
  const image = artist.append(new Element({ tag: "IMG" }));
  const name = artist.append(new Element({ classes: ["media-post-profile-_-profile"] }));
  const community = artist.append(new Element({ tag: "BUTTON" }));
  const context = vm.createContext({
    Element, host, state: { privacyConsent: true, settings: { visible: true } },
    isWeversePage: () => true, isLiveRoute: () => true,
    isTrustedUiEvent: (event) => event?.isTrusted === true,
    window: { confirm(message) { context.prompts.push(message); return confirm; } },
    prompts: []
  });
  vm.runInContext(guardSource, context);
  function click(target = artist, extras = {}) {
    const event = {
      target, type: "click", button: 0, isTrusted: true, prevented: false, stopped: false,
      preventDefault() { this.prevented = true; },
      stopImmediatePropagation() { this.stopped = true; }, ...extras
    };
    context.guardArtistNavigation(event);
    return event;
  }
  return { context, click, host, profiles, artist, image, name, community };
}

for (const layout of ["live", "media"]) {
  for (const answer of [false, true]) {
    const h = harness(layout, answer);
    for (const target of [h.artist, h.image, h.name, h.community, { parentElement: h.name }]) {
      const event = h.click(target);
      assert.equal(event.prevented, !answer);
      assert.equal(event.stopped, !answer);
    }
    assert.equal(h.context.prompts.length, 5);
  }
}
for (const setup of [
  h => { h.context.state.privacyConsent = false; },
  h => { h.context.isWeversePage = () => false; },
  h => { h.context.isLiveRoute = () => false; },
  h => { h.artist.disabled = "true"; },
  h => { h.name.classes = []; }
]) {
  const h = harness(); setup(h);
  const event = h.click();
  assert.equal(h.context.prompts.length, 0);
  assert.equal(event.stopped, false);
}
for (const extras of [{ isTrusted: false }, { button: 1 }, { button: 2 }, { type: "pointerdown" }, { type: "keydown", key: "Enter" }]) {
  const h = harness();
  assert.equal(h.click(h.artist, extras).stopped, false);
  assert.equal(h.context.prompts.length, 0);
}
const h = harness();
for (const target of [h.profiles, h.host, h.host.append(new Element({ tag: "BUTTON" })),
  new Element({ tag: "VIDEO" }), new Element({ tag: "BUTTON" }), new Element({ tag: "A", href: "/kawaii_lab/profile/other" })]) {
  assert.equal(h.click(target).stopped, false);
}
assert.equal(h.context.prompts.length, 0, "Other controls, comment authors and menus are untouched");
assert.equal(h.click(h.community, { detail: 0 }).stopped, true, "Keyboard-generated native button clicks are protected");
h.context.state.settings.visible = false;
assert.equal(h.click().stopped, true, "Hiding subtitles does not disable navigation protection");
h.context.window.confirm = () => { throw new Error("Dialog unavailable"); };
assert.equal(h.click().stopped, true, "A failed dialog does not navigate");
console.log("artist navigation: targeted cancel/confirm, nested controls, keyboard clicks and excluded surfaces passed");
