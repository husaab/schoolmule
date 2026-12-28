// The class page keeps its tabs on screen while the page scrolls: from lg they
// follow the title row, which is stuck too (PageHeader), and on a phone they
// follow the bar at the top. Both heights are the page's --page-bar.

/** The tab row's fixed height, its bottom line included. */
export const CLASS_TABS_PX = 45
/** The title row's usual height from lg (PageHeader, one line). */
const TITLE_ROW_PX = 64

/** Where the stuck class bars end, plus `extra`: the sticky `top` of anything below them. */
export const classStickyTop = (extra = 0): string => `calc(var(--page-bar) + ${CLASS_TABS_PX + extra}px)`

/** The same place in pixels, for scrolling a section to just under the bars. */
export const CLASS_STICKY_BOTTOM_PX = TITLE_ROW_PX + CLASS_TABS_PX
