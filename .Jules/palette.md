## 2023-10-24 - Accessibility improvements for icon-only buttons
**Learning:** Icon-only buttons without `aria-label` are inaccessible to screen readers. Relying only on `title` is not enough for proper screen reader support.
**Action:** Adding `aria-label` to all icon-only buttons across the app to ensure they are accessible.

## 2023-10-24 - Form inputs accessibility
**Learning:** Form inputs should explicitly associate their `<label>` with the `<input>` element using the `htmlFor` (on the label) and `id` (on the input) attributes. This ensures clicking the label focuses the input, which is a key UX and accessibility standard.
**Action:** Associate all form inputs with their labels via `id`/`htmlFor`.
