## 2024-10-28 - Add Aria Labels to Icon-Only Close Buttons
**Learning:** Found a recurring pattern where icon-only modal close buttons (`<X />`) lacked both `aria-label` and `title` attributes. This made screen reader navigation ambiguous and missed an opportunity to give sighted users helpful tooltip context.
**Action:** When creating or reviewing components with icon-only buttons (like `btn-ghost` close buttons), ensure they always have appropriate `aria-label` (e.g., "Đóng") and `title` attributes for improved accessibility and UX.
