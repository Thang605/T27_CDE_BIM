## 2025-02-23 - Accessibility improvements for icon-only buttons
**Learning:** Found multiple instances of icon-only close buttons (<button><X /></button>) lacking `aria-label` or `title` attributes in React components. This violates accessibility guidelines as screen readers cannot interpret the button's purpose, and keyboard users lack context.
**Action:** Always add `aria-label` (and ideally `title`) to icon-only buttons for better accessibility and usability across all components.
