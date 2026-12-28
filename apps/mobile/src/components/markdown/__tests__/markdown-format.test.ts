import { describe, expect, it } from "bun:test";
import {
  applyMarkdownFormat,
  handleSmartListContinuation,
} from "../markdown-format";

describe("applyMarkdownFormat", () => {
  it("wraps and unwraps selected text with bold/italic/code", () => {
    const wrapped = applyMarkdownFormat("hello world", { start: 6, end: 11 }, "bold");
    expect(wrapped.text).toBe("hello **world**");
    expect(wrapped.selection).toEqual({ start: 8, end: 13 });

    const unwrapped = applyMarkdownFormat(wrapped.text, wrapped.selection, "bold");
    expect(unwrapped.text).toBe("hello world");
    expect(unwrapped.selection).toEqual({ start: 6, end: 11 });
  });

  it("inserts empty delimiters around a collapsed cursor", () => {
    const res = applyMarkdownFormat("hello ", { start: 6, end: 6 }, "italic");
    expect(res.text).toBe("hello **");
    expect(res.selection).toEqual({ start: 7, end: 7 });
  });

  it("wraps multi-line selection in a fenced code block for code action", () => {
    const res = applyMarkdownFormat("line 1\nline 2", { start: 0, end: 13 }, "code");
    expect(res.text).toBe("```\nline 1\nline 2\n```");
  });

  it("toggles line prefixes for heading, quote, list, and checklist", () => {
    const h = applyMarkdownFormat("Title", { start: 2, end: 2 }, "heading");
    expect(h.text).toBe("## Title");
    expect(h.selection).toEqual({ start: 5, end: 5 });

    const hOff = applyMarkdownFormat(h.text, h.selection, "heading");
    expect(hOff.text).toBe("Title");

    const q = applyMarkdownFormat("Thought", { start: 0, end: 0 }, "quote");
    expect(q.text).toBe("> Thought");

    const cl = applyMarkdownFormat("Buy milk", { start: 8, end: 8 }, "checklist");
    expect(cl.text).toBe("- [ ] Buy milk");
  });

  it("switches between h1-h4 levels and toggles off when re-applied", () => {
    const h2 = applyMarkdownFormat("Section", { start: 3, end: 3 }, "h2");
    expect(h2.text).toBe("## Section");

    const h4 = applyMarkdownFormat(h2.text, h2.selection, "h4");
    expect(h4.text).toBe("#### Section");

    const h1 = applyMarkdownFormat(h4.text, h4.selection, "h1");
    expect(h1.text).toBe("# Section");

    const off = applyMarkdownFormat(h1.text, h1.selection, "h1");
    expect(off.text).toBe("Section");
  });
});

describe("handleSmartListContinuation", () => {
  it("continues bullet, ordered, and checklist items on Enter", () => {
    const bullet = handleSmartListContinuation("- first", "- first\n");
    expect(bullet?.text).toBe("- first\n- ");

    const ordered = handleSmartListContinuation("1. step one", "1. step one\n");
    expect(ordered?.text).toBe("1. step one\n2. ");

    const check = handleSmartListContinuation("- [x] done", "- [x] done\n");
    expect(check?.text).toBe("- [x] done\n- [ ] ");
  });

  it("exits the list when pressing Enter on an empty list item", () => {
    const exitBullet = handleSmartListContinuation("- first\n- ", "- first\n- \n");
    expect(exitBullet?.text).toBe("- first\n");

    const exitCheck = handleSmartListContinuation("- [ ] ", "- [ ] \n");
    expect(exitCheck?.text).toBe("");
  });
});
