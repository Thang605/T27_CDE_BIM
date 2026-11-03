## 2024-11-03 - Improve Accessibility of Close Buttons
**Learning:** Found multiple close (X icon) buttons across dialogs and panels in the client app that lacked ARIA labels and titles. This degrades the experience for screen reader users and those seeking tooltips for icon-only buttons.
**Action:** Added `aria-label="Đóng"` and `title="Đóng"` to icon-only close buttons in various components like `AiAssistantPanel`, `ClashPanel`, `ModelComparePanel`, `SearchBar`, `UploadDialog`, etc., to align with the application's localized (Vietnamese) UI standards and improve accessibility.
