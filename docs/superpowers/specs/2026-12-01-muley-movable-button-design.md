# Muley's button: move it, hide it

**Why:** the owner: Muley's round button sits in the bottom-right corner of every page and covers whatever is there. Teachers should be able to put it somewhere else, or hide it.

**Asked for:** drag the button anywhere on the screen; a hide button that appears at the circle's top right on hover.

**Approaches for hiding** (the circle is the only way into Muley, so hiding needs a way back):
1. Shrink to a small tab on the screen edge, one click brings the button back. **Chosen by the owner.**
2. Hidden until the page reloads: simplest, but it keeps coming back.
3. Hidden until switched back on from the account menu / Settings: cleanest screen, but easy to lose.

**Design (owner-approved calls, 2026-12-01):**
- Dragging follows the pointer; let go, the button snaps to the nearer left or right side of the page at the drop height. The left side starts beside a docked sidebar (web `lg`+, app wide tablets), never under it. Remembered per person per device.
- On touch there is no hover, so a long press shows the × (the app also has a "Hide Muley" screen-reader action; the web shows the × on keyboard focus).
- The compact Muley window opens in the bottom corner on the button's side; the full-height panel stays on the right; the phone sheet is unchanged.
- Hidden, it is a thin tab on that edge at the same height with Muley peeking out; pressing it brings the button back (it does not open Muley).

**Builder's calls:** height kept as a 0–1 share between the lowest and highest spot so a window resize keeps it in place (`lib/muley/launcher.ts`); a running Muley tour shows a tucked button so its first step has something to point at; the app hides the button and tab while the keyboard is up, as before.
