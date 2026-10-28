## 2026-10-28 - Missing Accessible Close Buttons in Dialogs
**Learning:** Found a recurring accessibility pattern across multiple custom dialogs and panels where the 'close' button (represented by an 'X' icon) lacked 'title' and 'aria-label' attributes.
**Action:** Added 'title' and 'aria-label' using localized strings (e.g., 'Đóng' instead of 'Close') to ensure both tooltip display for sighted users and proper announcement for screen readers. Next time I create or review a dialog component, I will check that icon-only buttons have descriptive aria-labels and titles.
