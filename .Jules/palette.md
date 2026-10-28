## 2025-02-28 - Add missing ARIA labels to icon-only buttons
**Learning:** Found multiple icon-only buttons like `<button><X /></button>` or `<button><RefreshCw /></button>` missing 'aria-label' and 'title' attributes. This is an accessibility issue because screen readers cannot interpret the button's purpose without these properties. I've gone ahead and added 'aria-label' and 'title' to these buttons throughout the client application.
**Action:** Always ensure that icon-only buttons have descriptive 'aria-label' and 'title' properties for better accessibility and usability.
