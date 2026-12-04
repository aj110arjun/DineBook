# DineBook motion system

Animations across the customer, manager, chef and admin portals are meant to be subtle and
consistent. They must never be the only signal of a change, never delay content or input, and
never show a state the backend has not confirmed.

## Library choice

No animation library is used. The app already animated with CSS keyframes and the Web Animations
API (`PageTransition`, `useAnimatedDismiss`, `RevealOnScroll`, skeletons, dialogs). Everything
needed here is transform/opacity motion, which CSS and `element.animate()` handle natively. Adding
Motion/Framer Motion would add bundle weight and a second animation approach for no capability
gain.

## Building blocks

| Piece | Where | What it does |
| --- | --- | --- |
| Timing, easing, variants | `src/lib/motion.js` | `DURATION` (micro 150, card 200, overlay 240, page 220, number 600 ms), `EASING`, `STAGGER` (40 ms step, cap 12), variants `fadeIn`, `fadeOut`, `slideUp`, `slideDown`, `scaleIn`, `pageTransition`, `staggerItem`, `modalTransition`, `statusChange`; `playVariant()`, `staggerDelay()`, `tweenValue()`, `motionDistance()` (4 px on phones, 8 px otherwise) |
| CSS tokens + keyframes | `src/assets/css/motion.css` (imported last in `main.jsx`) | `--motion-*` tokens, keyframes, per-portal rules, and a `prefers-reduced-motion` block that switches all of it off |
| `useReducedMotion()` | `src/hooks/useReducedMotion.js` | Live OS setting |
| `useChangeFlag(value, predicate, ms)` | `src/hooks/useChangeFlag.js` | Short-lived flag after a meaningful change (table just taken, new notifications); timers are cleaned up |
| `AnimatedPage` | existing `PageTransition` | Page entrance (unchanged; its test contract is kept) |
| `AnimatedNumber` | `components/motion/` | Shows the real value on first render (no count-up from zero) and eases only on later changes. The last frame is exact and screen readers get the real value |
| `AnimatedStatusBadge` / `ChangeHighlight` | `components/motion/` | The badge text always states the status. A short scale emphasis plays on change, and live announcements are optional |
| `AnimatedAccordion` | `components/motion/` | Real disclosure (`aria-expanded`/`aria-controls`). Content is unmounted when closed |
| `staggerProps(index, className)` | `components/motion/stagger.js` | Staggered entrance for list items, capped at 12 items and played once on mount |

The spec also listed `AnimatedModal`, `AnimatedDropdown` and `AnimatedToast`. Those were not
created because the existing `ConfirmActionDialog`, notification popover and toasts already
animate (`db-dialog-in`/`out`, focus traps, Escape, 140 ms exits) and are kept as they are. The
spec's `AnimatedButton` is the `db-inline-spinner` CSS class, because a component would be
unnecessary abstraction.

## By portal

**Customer**
- Restaurant cards enter with a stagger.
- Booking steps slide in.
- Switching floors re-enters the floor map, because the map is keyed by floor.
- Selecting a table gives a small pop; deselecting uses the existing colour transition.
- A table taken by someone else while the plan is open flashes a red ring. Its label and
  `aria-label` already say "Reserved" or "On hold".
- The payment button shows a spinner and "Opening secure payment…" or "Confirming with the
  restaurant…".
- The success icon animates only on a backend-confirmed `paid` result.
- Reservation status badges emphasise status changes, and the status timeline enters with a
  stagger.
- Table Queue cards enter with a stagger, a position change is highlighted, and offers scale in.
  The seating outcome panel also scales in.
- The mobile menu slides down.
- The notification bell rings once when the unread count rises.
- Native `<details>` sections reveal smoothly.

**Manager**
- KPI cards enter with a stagger, get a hover lift on pointer devices, and use `AnimatedNumber`.
- Charts fade in.
- Reservation list cards enter with a stagger (first 12 only), and the detail panel re-enters
  when another guest is selected.
- Status badges are emphasised on change.
- On the Seating & queue page, queue rows enter with a stagger, position changes are highlighted
  and status badges animate.
- The floor picker behaves as on the customer side.

**Chef**
- KPI cards enter with a stagger and use `AnimatedNumber`.
- Status badges are emphasised when the status changes, and upcoming arrivals enter with a
  stagger.
- Order details (`<details>`) expand smoothly.
- Busy views stay calm: nothing loops, and nothing delays or hides an update.

**Admin**
- KPI cards enter with a stagger and use `AnimatedNumber`.
- Trend charts fade in.
- Restaurant cards enter with a stagger.
- The existing confirmation dialogs and notification motion are kept.

## Rules (enforced by tests where possible)

- Keyframes animate only `opacity` and `transform` (`src/lib/motion.test.js` checks
  `motion.css`).
- Everything in `motion.css` is disabled under `prefers-reduced-motion`. The "taken" ring then
  shows statically instead of flashing.
- Animations never gate logic: nothing awaits an animation, and content is interactive while it
  plays.
- Values are never invented: `AnimatedNumber` starts at the real value, and the success state
  depends on backend status.
- Long lists are never delayed: the stagger is capped at 12 items.
- Business logic was not changed. Table coordinates, adjacency, capacity, allocation, payments,
  permissions and API calls are untouched. The only logic-adjacent change is a `key={floorId}` on
  the floor map element (a visual remount on floor switch). Selection, focus handling and refs
  behave as before.
