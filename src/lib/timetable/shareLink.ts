// "Share with staff" and "Stop sharing": the link each timetable has this visit, the "Turn this
// link off?" step, and "Link turned off." Busy and errors stay with the screen. Pure: the app
// copies this file.
//
// A link turned off is forgotten here, so the next Share asks the backend again, which makes a new
// link (the old one never works again).

export interface ShareLinks {
  /** The link made for each timetable this visit: Share again copies it, it doesn't make another. */
  links: Record<string, string>
  /** The timetable whose "Turn this link off?" is showing. */
  asking: string | null
  /** The timetable whose link was just turned off. */
  turnedOff: string | null
}

export type ShareLinkEvent =
  /** The backend made (or gave back) a link. */
  | { type: 'made'; scheduleId: string; url: string }
  /** Stop sharing: ask first. */
  | { type: 'stop'; scheduleId: string }
  /** Keep it. */
  | { type: 'keep' }
  /** Turn it off worked. */
  | { type: 'turnedOff'; scheduleId: string }
  /** The panel closed. */
  | { type: 'close' }

export const NO_LINKS: ShareLinks = { links: {}, asking: null, turnedOff: null }

export function shareLinks(state: ShareLinks, event: ShareLinkEvent): ShareLinks {
  switch (event.type) {
    case 'made':
      return { links: { ...state.links, [event.scheduleId]: event.url }, asking: null, turnedOff: null }
    case 'stop':
      return state.links[event.scheduleId] ? { ...state, asking: event.scheduleId, turnedOff: null } : state
    case 'keep':
      return state.asking === null ? state : { ...state, asking: null }
    case 'turnedOff': {
      const links = { ...state.links }
      delete links[event.scheduleId]
      return { links, asking: null, turnedOff: event.scheduleId }
    }
    case 'close':
      return state.asking === null && state.turnedOff === null ? state : { ...state, asking: null, turnedOff: null }
  }
}

/** What the panel shows for the timetable on screen. */
export function shareView(state: ShareLinks, scheduleId: string): { url: string | null; asking: boolean; turnedOff: boolean } {
  return {
    url: state.links[scheduleId] ?? null,
    asking: state.asking === scheduleId,
    turnedOff: state.turnedOff === scheduleId,
  }
}
