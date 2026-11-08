## 2023-11-08 - Icon-only Close Buttons Missing ARIA Labels
**Learning:** Found a systemic pattern where icon-only buttons (like Close '<X />') across all panel/dialog components lack descriptive 'aria-label' and 'title' attributes, impacting screen reader usability.
**Action:** Always include `aria-label="Đóng"` and `title="Đóng"` on icon-only close buttons in new components to ensure consistent accessibility.
