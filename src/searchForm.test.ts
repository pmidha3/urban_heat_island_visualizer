// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BLANK_SEARCH_MESSAGE, buildSearchForm } from "./searchForm";

let searches: string[];
let messages: string[];
let form: HTMLFormElement;

function submitSearch(typed: string) {
  form.querySelector("input")!.value = typed;
  form.requestSubmit();
}

beforeEach(() => {
  searches = [];
  messages = [];
  form = buildSearchForm({
    onSearch: (query) => searches.push(query),
    onBlank: (message) => messages.push(message),
  });
  document.body.appendChild(form);
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("search form", () => {
  // A blank search used to do nothing at all, so it looked broken.
  it.each(["", "   "])("says what to type when the search is blank (%j)", (typed) => {
    submitSearch(typed);
    expect(messages).toEqual([BLANK_SEARCH_MESSAGE]);
    expect(searches).toEqual([]);
  });

  it("searches for what was typed, without surrounding spaces", () => {
    submitSearch("  Russell ");
    expect(searches).toEqual(["Russell"]);
    expect(messages).toEqual([]);
  });
});
