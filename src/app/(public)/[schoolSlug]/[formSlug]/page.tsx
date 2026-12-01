import { notFound } from 'next/navigation'
import PublicFormPage from '@/components/registration/PublicForm/PublicFormPage'
import { isWebsiteSection } from '@/lib/publicRoutes'

// The website's own sections are never a school, but this route matches any
// two-part path, so /for/anything or /about/anything rendered a "Loading
// form..." page with a 200. Send those to a real 404.
export default async function Page({ params }: { params: Promise<{ schoolSlug: string }> }) {
  const { schoolSlug } = await params
  if (isWebsiteSection(schoolSlug)) notFound()
  return <PublicFormPage />
}
