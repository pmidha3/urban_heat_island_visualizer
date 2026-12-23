export const BLANK_SEARCH_MESSAGE = "Type a neighborhood or address to search.";

export interface SearchFormOptions {
  // Called with what the visitor typed, without surrounding spaces.
  onSearch: (query: string) => void;
  // Called with a message to show when there's nothing to search for. The map
  // stays as it is, since the visitor hasn't asked it for anything yet.
  onBlank: (message: string) => void;
}

export function buildSearchForm({ onSearch, onBlank }: SearchFormOptions): HTMLFormElement {
  const form = document.createElement("form");
  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = "Search an address or neighborhood…";
  form.appendChild(input);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = input.value.trim();
    if (query) onSearch(query);
    else onBlank(BLANK_SEARCH_MESSAGE);
  });
  return form;
}
