// The website's own sections (the free timetable generator and its shared
// timetables too), /start, /get-started and /billing are never a school. The
// public routes under src/app/(public)/[schoolSlug] match any first segment, so
// /for/anything or /about/shop would render a school's page with a 200; they
// answer a real 404 instead. Lowercased in case.

const WEBSITE_SECTIONS = new Set(['for', 'about', 'product', 'features', 'pricing', 'guides', 'compare', 'high-school', 'demo', 'contact', 'privacy', 'terms', 'delete-account', 'bell', 'timetable-generator', 'timetable', 'start', 'get-started', 'billing'])

export const isWebsiteSection = (segment: string): boolean => WEBSITE_SECTIONS.has(segment.toLowerCase())
