import type { Metadata } from 'next'
import { APP_STORE_URL, CHAPTERS, CONTACT_EMAIL, FILM, FOUNDER, GOOGLE_PLAY_URL, SITE_URL } from './site'

// Per-page metadata for the marketing website. Each page gets its own
// canonical (the root layout used to point every page at the homepage) and
// shares the Open Graph image its route generates (opengraph-image.tsx).
//
// The root layout adds " - SchoolMule" to a title. Google cuts a title off at
// about 60 characters and shows the site's name above it anyway, so a long
// title goes without.
const BRAND = ' - SchoolMule'
export const TITLE_LIMIT = 60
const ownTitle = (title: string, path: string) => path === '/' || title.length + BRAND.length > TITLE_LIMIT

export function pageMetadata({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  const url = `${SITE_URL}${path === '/' ? '' : path}`
  return {
    title: ownTitle(title, path) ? { absolute: title } : title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: 'SchoolMule', type: 'website', locale: 'en_CA' },
    twitter: { card: 'summary_large_image', title, description },
  }
}

const ORG_ID = `${SITE_URL}/#organization`

// Tells Google the site's name for its results. Google reads it on the
// homepage only, so only the homepage renders it, as a plain <script> in the
// HTML (next/script kept it out of the HTML).
export const websiteSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${SITE_URL}/#website`,
  name: 'SchoolMule',
  alternateName: ['School Mule', 'schoolmule.ca'],
  url: `${SITE_URL}/`,
  publisher: { '@id': ORG_ID },
}

export const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': ORG_ID,
  name: 'SchoolMule',
  url: SITE_URL,
  logo: `${SITE_URL}/logo/trimmedlogo.png`,
  email: CONTACT_EMAIL,
  founder: { '@type': 'Person', name: FOUNDER.name },
  areaServed: { '@type': 'AdministrativeArea', name: 'Ontario, Canada' },
  // Pages elsewhere that are ours.
  sameAs: [APP_STORE_URL, GOOGLE_PLAY_URL],
}

// No rating: the site shows none. The pages that show the prices add them (lib/marketing/pricing pricedSoftwareSchema).
export const softwareSchema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'SchoolMule',
  applicationCategory: 'BusinessApplication',
  applicationSubCategory: 'School management software',
  operatingSystem: 'Web browser, iOS, Android',
  url: SITE_URL,
  description:
    'School management software for small private schools in Ontario: attendance, gradebook, report cards and parent messaging, with a view for the office, teachers, parents and students.',
  publisher: { '@id': ORG_ID },
}

// The film, with its chapters as key moments.
export function filmSchema(pagePath: string) {
  const page = `${SITE_URL}${pagePath === '/' ? '/' : pagePath}`
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: 'SchoolMule: one school, every view',
    description:
      'A 101-second tour of SchoolMule with a demo school: a teacher takes attendance and publishes grades, a student sees the grade and feedback, a parent asks the teacher about it, and the office runs the rest.',
    thumbnailUrl: [`${SITE_URL}${FILM.poster}`],
    uploadDate: FILM.uploadDate,
    duration: `PT1M${FILM.seconds - 60}S`,
    contentUrl: `${SITE_URL}${FILM.src1080}`,
    publisher: { '@id': ORG_ID },
    hasPart: CHAPTERS.map((c) => ({
      '@type': 'Clip',
      name: c.label,
      startOffset: c.start,
      endOffset: c.end,
      url: `${page}#t=${c.start}`,
    })),
  }
}

/** A guide or a comparison. `updated` is the page's own date (PAGE_UPDATED). */
export function articleSchema({ title, description, path, updated }: { title: string; description: string; path: string; updated: string }) {
  const url = `${SITE_URL}${path}`
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
    description,
    mainEntityOfPage: url,
    url,
    image: [`${SITE_URL}${FILM.poster}`],
    datePublished: '2027-01-02',
    dateModified: updated,
    inLanguage: 'en-CA',
    author: { '@type': 'Organization', '@id': ORG_ID, name: 'SchoolMule', url: SITE_URL },
    publisher: { '@id': ORG_ID },
  }
}

export function breadcrumbSchema(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [{ name: 'Home', path: '/' }, ...items].map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: `${SITE_URL}${item.path === '/' ? '/' : item.path}`,
    })),
  }
}

export function faqSchema(items: { q: string; a: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })),
  }
}
