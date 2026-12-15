# Repository Instructions for AI Coding Assistants

When making any UI, layout, component, or CSS change in this repository:

1. **Read `/DESIGN.md` first** and strictly follow every visual rule in it.
2. **Hard Visual Bans (Never generate "AI Slop"):**
   - **NO neon glows:** Never add colored `box-shadow` halos (`rgba` of amber, purple, cyan, blue, etc.) on buttons, cards, or inputs. Use neutral black shadows (`rgba(0, 0, 0, ...)`) and crisp `1px` borders only.
   - **NO gradient soup:** Never use multi-stop purple/indigo/blue gradients on buttons, cards, or `bg-clip-text` gradient headlines. Use solid matte colors (`#F59E0B` amber, `#772CE8` Twitch purple, `#090C15` canvas).
   - **NO pill-badge spam or over-rounding:** Never wrap static tags, counts, or metadata in `rounded-full` pills. Use clean inline text separated by `·` and `rounded-lg` for buttons/controls.
   - **NO cards-within-cards or heavy blur:** Avoid nesting bordered glassmorphism cards inside bordered containers. Separate sections with spacing and `1px` hairline dividers (`border-white/[0.08]`).
   - **NO decorative clichés:** Never add pulsing dots (`animate-pulse`) on static headers, `// 01` fake code prefixes, or fallback `Inter`/`Space Grotesk` fonts.
3. **Typography:** Keep `Outfit` (`font-display`), `Plus Jakarta Sans` (`font-sans`), and `JetBrains Mono` (`font-mono tabular-nums` for all numbers/timers/counts).
4. **Primary CTA Buttons:** For game launch / primary host actions, use `.launch-btn-amber` or `.launch-btn-twitch` from `src/index.css` with `rounded-lg` and a clean hairline-separated `tabular-nums` metric when applicable.
