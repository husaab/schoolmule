'use client'

import React, { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import { useUserStore } from '@/store/useUserStore'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { useNotificationStore } from '@/store/useNotificationStore'
import { getTermsBySchool, updateTermStatus } from '@/services/termService'
import { getSchoolByCode, updateSchool } from '@/services/schoolService'
import { refreshSession } from '@/services/sessionSync'
import type { TermPayload } from '@/services/types/term'
import type { SchoolPayload } from '@/services/types/school'
import { PlusIcon, PencilIcon, TrashIcon, BuildingOfficeIcon } from '@heroicons/react/24/outline'
import TermAddModal from '@/components/terms/add/termAddModal'
import TermEditModal from '@/components/terms/edit/termEditModal'
import TermDeleteModal from '@/components/terms/delete/termDeleteModal'
import SchoolLogoForm from '@/components/branding/SchoolLogoForm'
import ChecklistAgain from '@/components/getStarted/ChecklistAgain'
import SchoolYearsSection from '@/components/school-years/SchoolYearsSection'
import HighSchoolCard from '@/components/highSchool/HighSchoolCard'
import SchoolSignInCard from '@/components/twoStep/SchoolSignInCard'
import LeftBehindTerms from '@/components/highSchool/terms/LeftBehindTerms'
import { useSchoolGrades } from '@/hooks/useSchoolGrades'
import { splitTerms } from '@/lib/terms'
import ClassroomSettingsCard from '@/components/studentAccounts/ClassroomSettingsCard'
import StudentCustomFieldsCard from '@/components/settings/StudentCustomFieldsCard'
import PageHeader, { PAGE_BODY } from '@/components/shell/PageHeader'
import { useAccess } from '@/hooks/useAccess'
import { preparableTermIds } from '@/lib/nextTerm'
import { GET_STARTED_PATH } from '@/lib/authRouting'
import { torontoDateKey } from '@/lib/studentAccounts'
import { showDay } from '@/lib/calendarDay'
import { REPORT_WORDINGS, REPORT_WORDING_HINT, reportWordingLabel, type ReportWording } from '@/lib/reportWording'

const SchoolSettingsPage = () => {
  const router = useRouter()
  const user = useUserStore((state) => state.user)
  const hasHydrated = useUserStore((state) => state.hasHydrated)
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId)
  const showNotification = useNotificationStore((state) => state.showNotification)
  const { canOpen } = useAccess()

  const [terms, setTerms] = useState<TermPayload[]>([])
  const [schoolData, setSchoolData] = useState<SchoolPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  // School editing state
  const [isEditingSchool, setIsEditingSchool] = useState(false)
  const [schoolFormData, setSchoolFormData] = useState({
    name: '',
    address: '',
    phone: '',
    email: '',
    timezone: '',
    academicYearStartDate: '',
    academicYearEndDate: '',
    emailReplyTo: '',
    principalName: '',
    boardName: '',
    reportWording: undefined as ReportWording | undefined
  })
  
  // Term modal states
  const [showAddModal, setShowAddModal] = useState(false)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [selectedTerm, setSelectedTerm] = useState<TermPayload | null>(null)
  // A term with one before it can be filled from it (Prepare next term).
  const canPrepare = preparableTermIds(terms, torontoDateKey(new Date()))
  const highSchoolOn = useSchoolGrades().topGrade !== null
  const split = splitTerms(terms)

    const fetchSchoolData = useCallback(async () => {
    if (!user?.school) return

    try {
      const res = await getSchoolByCode(user.school)
      if (res.status === 'success') {
        setSchoolData(res.data)
        // Populate form data for editing
        setSchoolFormData({
          name: res.data.name || '',
          address: res.data.address || '',
          phone: res.data.phone || '',
          email: res.data.email || '',
          timezone: res.data.timezone || '',
          academicYearStartDate: res.data.academicYearStartDate ? res.data.academicYearStartDate.split('T')[0] : '',
          academicYearEndDate: res.data.academicYearEndDate ? res.data.academicYearEndDate.split('T')[0] : '',
          emailReplyTo: (res.data.emailReplyTo || []).join(', '),
          principalName: res.data.principalName || '',
          boardName: res.data.boardName || '',
          reportWording: res.data.reportWording
        })
      } 
    } catch (err) {
      console.error('Error fetching school data:', err)
    }
  }, [user.school]);

  const fetchTerms = useCallback(async () => {
    if (!user?.school) return

    try {
      const res = await getTermsBySchool(user.school)
      if (res.status === 'success') {
        setTerms(res.data)
      } else {
        setError('Failed to load terms')
      }
    } catch (err) {
      console.error('Error fetching terms:', err)
      setError('Error fetching terms')
    }
  }, [user.school, selectedYearId]); // refetch when the selected school year changes

  useEffect(() => {
    // Wait for hydration before checking user
    if (!hasHydrated) {
      return
    }

    if (!user?.school) {
      setError('Unable to determine your school')
      setLoading(false)
      return
    }

    const fetchData = async () => {
        if (!user?.school) return

        setLoading(true)
        setError(null)
        
        try {
          await Promise.all([fetchSchoolData(), fetchTerms()])
        } catch (err) {
          console.error('Error fetching data:', err)
          setError('Error loading data')
        } finally {
          setLoading(false)
        }
    }

    fetchData()
  }, [hasHydrated, user?.school, fetchSchoolData, fetchTerms])

  const handleSchoolSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!user?.school || !schoolData) {
      showNotification('Unable to determine your school', 'error')
      return
    }

    try {
      const payload = {
        name: schoolFormData.name.trim(),
        address: schoolFormData.address.trim(),
        phone: schoolFormData.phone.trim(),
        email: schoolFormData.email.trim(),
        timezone: schoolFormData.timezone.trim(),
        academicYearStartDate: schoolFormData.academicYearStartDate || undefined,
        academicYearEndDate: schoolFormData.academicYearEndDate || undefined,
        emailReplyTo: schoolFormData.emailReplyTo.split(/[,\n;]+/).map((e) => e.trim()).filter(Boolean),
        principalName: schoolFormData.principalName.trim(),
        boardName: schoolFormData.boardName.trim(),
        reportWording: schoolFormData.reportWording
      }

      const res = await updateSchool(schoolData.schoolId, payload)
      if (res.status === 'success') {
        showNotification('School information updated successfully', 'success')
        setIsEditingSchool(false)
        fetchSchoolData()
        // The menu and the sign-up poster take the school's name from the session, and the SK gradebook its rows.
        void refreshSession()
      } else {
        showNotification('Failed to update school information', 'error')
      }
    } catch (err) {
      console.error('Error updating school:', err)
      showNotification(err instanceof Error && err.message ? err.message : 'Error updating school information', 'error')
    }
  }

  const handleAddTerm = (newTerm: TermPayload) => {
    setTerms(prev => [newTerm, ...prev])
    void fetchTerms() // its place, and the one that is off now
  }

  const handleEditTerm = (term: TermPayload) => {
    setSelectedTerm(term)
    setShowEditModal(true)
  }

  const handleUpdateTerm = (updatedTerm: TermPayload) => {
    setTerms(prev => prev.map(term => 
      term.termId === updatedTerm.termId ? updatedTerm : term
    ))
    void fetchTerms()
  }

  const handleDeleteTerm = (term: TermPayload) => {
    setSelectedTerm(term)
    setShowDeleteModal(true)
  }

  const handleTermDeleted = (termId: string) => {
    setTerms(prev => prev.filter(term => term.termId !== termId))
  }

  const handleStatusChange = async (termId: string, newStatus: string) => {
    const isActive = newStatus === 'active'
    try {
      const res = await updateTermStatus(termId, isActive)
      if (res.status === 'success') {
        showNotification(`Term ${isActive ? 'activated' : 'deactivated'} successfully`, 'success')
        await fetchTerms()
      } else {
        showNotification(`Failed to ${isActive ? 'activate' : 'deactivate'} term`, 'error')
      }
    } catch (err) {
      console.error('Error updating term status:', err)
      showNotification('Error updating term status', 'error')
    }
  }


  const handleCancelSchoolEdit = () => {
    setIsEditingSchool(false)
    // Reset form to original data
    if (schoolData) {
      setSchoolFormData({
        name: schoolData.name || '',
        address: schoolData.address || '',
        phone: schoolData.phone || '',
        email: schoolData.email || '',
        timezone: schoolData.timezone || '',
        academicYearStartDate: schoolData.academicYearStartDate ? schoolData.academicYearStartDate.split('T')[0] : '',
        academicYearEndDate: schoolData.academicYearEndDate ? schoolData.academicYearEndDate.split('T')[0] : '',
        emailReplyTo: (schoolData.emailReplyTo || []).join(', '),
        principalName: schoolData.principalName || '',
        boardName: schoolData.boardName || '',
        reportWording: schoolData.reportWording
      })
    }
  }

  if (loading) {
    return (
      <>
        <Navbar />
        <Sidebar />
      <main className="lg:ml-sidebar pt-page-top bg-white min-h-screen text-black">
          <div className="text-center">
            <p>Loading school settings...</p>
          </div>
        </main>
      </>
    )
  }

  if (error) {
    return (
      <>
        <Navbar />
        <Sidebar />
      <main className="lg:ml-sidebar pt-page-top bg-white min-h-screen text-black">
          <div className="text-center">
            <p className="text-red-600">{error}</p>
            <button
              onClick={() => router.push('/admin-panel')}
              className="mt-4 px-4 py-2 bg-gray-300 text-black rounded hover:bg-gray-400 cursor-pointer"
            >
              Back to Admin Panel
            </button>
          </div>
        </main>
      </>
    )
  }

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-sidebar pt-page-top bg-white min-h-screen text-black">
        <PageHeader title="School Settings" back={<AdminBackLink />} />
        <div className={`${PAGE_BODY} max-w-7xl`}>

          {/* School Information Section */}
          <div className="bg-white border border-gray-200 rounded-lg shadow-sm mb-6">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold flex items-center gap-2">
                  <BuildingOfficeIcon className="h-6 w-6" />
                  School Information
                </h2>
                <p className="text-gray-600 text-sm mt-1">
                  Manage your school&apos;s basic information and settings
                </p>
              </div>
              {!isEditingSchool && (
                <button
                  onClick={() => setIsEditingSchool(true)}
                  className="flex items-center gap-2 px-3 py-1 bg-accent text-white rounded-lg hover:bg-accent-strong transition cursor-pointer"
                >
                  <PencilIcon className="h-4 w-4" />
                  Edit
                </button>
              )}
            </div>

            <div className="p-6">
              {!isEditingSchool ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">School Name</label>
                    <p className="text-gray-900">{schoolData?.name || 'Not set'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">School Code</label>
                    <p className="text-gray-900">{schoolData?.schoolCode || 'Not set'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
                    <p className="text-gray-900">{schoolData?.address || 'Not set'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                    <p className="text-gray-900">{schoolData?.phone || 'Not set'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                    <p className="text-gray-900">{schoolData?.email || 'Not set'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Timezone</label>
                    <p className="text-gray-900">{schoolData?.timezone || 'Not set'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Academic Year Start</label>
                    <p className="text-gray-900">
                      {schoolData?.academicYearStartDate ? showDay(schoolData.academicYearStartDate) : 'Not set'}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Academic Year End</label>
                    <p className="text-gray-900">
                      {schoolData?.academicYearEndDate ? showDay(schoolData.academicYearEndDate) : 'Not set'}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Principal</label>
                    <p className="text-gray-900" data-testid="school-principal">{schoolData?.principalName || 'Not set'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">School board</label>
                    <p className="text-gray-900" data-testid="school-board">{schoolData?.boardName || 'Not set'}</p>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Report wording</label>
                    <p className="text-gray-900" data-testid="school-report-wording">{reportWordingLabel(schoolData?.reportWording)}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Parent emails are sent from</label>
                    <p className="text-gray-900">{schoolData?.emailAddresses?.academics || 'Not set'}</p>
                    {schoolData?.emailAddresses && schoolData.emailAddresses.messages !== schoolData.emailAddresses.academics && (
                      <p className="text-gray-900">{schoolData.emailAddresses.messages} <span className="text-gray-500 text-sm">(messages and announcements)</span></p>
                    )}
                    <p className="text-gray-500 text-sm mt-1">
                      {schoolData?.emailSendingDomain
                        ? `Your school's own domain (${schoolData.emailSendingDomain}) is verified for sending.`
                        : 'Sent under your school\'s name from schoolmule.ca. Ask SchoolMule to verify your own domain to send from it instead.'}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Parent replies go to</label>
                    {(schoolData?.emailReplyTo?.length || schoolData?.email) ? (
                      <ul className="text-gray-900">
                        {(schoolData?.emailReplyTo || []).map((addr) => <li key={addr}>{addr}</li>)}
                        {schoolData?.email && !(schoolData.emailReplyTo || []).some((a) => a.toLowerCase() === schoolData.email?.toLowerCase()) && (
                          <li>{schoolData.email} <span className="text-gray-500 text-sm">(school email)</span></li>
                        )}
                      </ul>
                    ) : (
                      <p className="text-gray-900">Not set</p>
                    )}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSchoolSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">School Name</label>
                      <input
                        type="text"
                        value={schoolFormData.name}
                        onChange={(e) => setSchoolFormData(prev => ({ ...prev, name: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                        placeholder="Enter school name"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
                      <input
                        type="text"
                        value={schoolFormData.address}
                        onChange={(e) => setSchoolFormData(prev => ({ ...prev, address: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                        placeholder="Enter school address"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                      <input
                        type="tel"
                        value={schoolFormData.phone}
                        onChange={(e) => setSchoolFormData(prev => ({ ...prev, phone: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                        placeholder="Enter phone number"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                      <input
                        type="email"
                        value={schoolFormData.email}
                        onChange={(e) => setSchoolFormData(prev => ({ ...prev, email: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                        placeholder="Enter school email"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Timezone</label>
                      <input
                        type="text"
                        value={schoolFormData.timezone}
                        onChange={(e) => setSchoolFormData(prev => ({ ...prev, timezone: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                        placeholder="e.g., America/New_York"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Academic Year Start</label>
                      <input
                        type="date"
                        value={schoolFormData.academicYearStartDate}
                        onChange={(e) => setSchoolFormData(prev => ({ ...prev, academicYearStartDate: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Academic Year End</label>
                      <input
                        type="date"
                        value={schoolFormData.academicYearEndDate}
                        onChange={(e) => setSchoolFormData(prev => ({ ...prev, academicYearEndDate: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="school-principal" className="block text-sm font-medium text-gray-700 mb-1">Principal</label>
                      <input
                        id="school-principal"
                        type="text"
                        maxLength={120}
                        value={schoolFormData.principalName}
                        onChange={(e) => setSchoolFormData(prev => ({ ...prev, principalName: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                        placeholder="e.g., Jane Smith"
                      />
                      <p className="text-gray-500 text-sm mt-1">Printed on report cards that show the principal&apos;s name.</p>
                    </div>
                    <div>
                      <label htmlFor="school-board" className="block text-sm font-medium text-gray-700 mb-1">School board</label>
                      <input
                        id="school-board"
                        type="text"
                        maxLength={120}
                        value={schoolFormData.boardName}
                        onChange={(e) => setSchoolFormData(prev => ({ ...prev, boardName: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                        placeholder="e.g., Private"
                      />
                      <p className="text-gray-500 text-sm mt-1">The report cards&apos; &ldquo;Board:&rdquo; line. A public school writes its school board; a private school usually writes Private.</p>
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor="school-report-wording" className="block text-sm font-medium text-gray-700 mb-1">Report wording</label>
                      <select
                        id="school-report-wording"
                        value={schoolFormData.reportWording ?? ''}
                        onChange={(e) => setSchoolFormData(prev => ({ ...prev, reportWording: e.target.value as ReportWording }))}
                        className="w-full border border-gray-300 rounded-lg bg-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      >
                        {REPORT_WORDINGS.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
                      </select>
                      <p className="text-gray-500 text-sm mt-1">{REPORT_WORDING_HINT}</p>
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor="school-email-reply-to" className="block text-sm font-medium text-gray-700 mb-1">Parent replies go to</label>
                      <input
                        id="school-email-reply-to"
                        type="text"
                        value={schoolFormData.emailReplyTo}
                        onChange={(e) => setSchoolFormData(prev => ({ ...prev, emailReplyTo: e.target.value }))}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                        placeholder="principal@example.org, office@example.org"
                      />
                      <p className="text-gray-500 text-sm mt-1">
                        When a parent replies to a report card, grade update, message or announcement, it lands in these inboxes. Separate addresses with commas. The school email above is always included.
                      </p>
                    </div>
                  </div>
                  
                  <div className="flex justify-end space-x-3 pt-4">
                    <button
                      type="button"
                      onClick={handleCancelSchoolEdit}
                      className="px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-accent text-white rounded-lg hover:bg-accent-strong transition cursor-pointer"
                    >
                      Update School Information
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* The logo in the menu, on the sign-up page and in emails */}
          <div className="bg-white border border-gray-200 rounded-lg shadow-sm mb-6">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-xl font-semibold">School logo</h2>
            </div>
            <div className="p-6">
              <SchoolLogoForm hint="Shown in the menu, on your sign-up page and in emails. It also goes on report cards unless you set a different one in School Assets." />
            </div>
          </div>

          {/* Classroom & parent emails: the same settings as Student accounts → Classroom settings */}
          <HighSchoolCard />

          <ClassroomSettingsCard />

          <SchoolSignInCard />

          {/* The school's own fields on every student */}
          <StudentCustomFieldsCard />

          {/* School Years Section */}
          <SchoolYearsSection />

          {/* Terms Management Section */}
          <div className="bg-white border border-gray-200 rounded-lg shadow-sm">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold">Academic Terms</h2>
                <p className="text-gray-600 text-sm mt-1">
                  Manage your school&apos;s academic terms and their schedules
                  {highSchoolOn && !split && '. If Grades 9 to 12 run on other dates, add terms only for them.'}
                </p>
              </div>
              <button
                onClick={() => setShowAddModal(true)}
                className="flex items-center gap-2 px-4 py-2 bg-accent text-white rounded-lg hover:bg-accent-strong transition cursor-pointer"
              >
                <PlusIcon className="h-5 w-5" />
                Add Term
              </button>
            </div>

            <div className="p-6">
              {terms.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-gray-600">No terms have been created yet.</p>
                  <button
                    onClick={() => setShowAddModal(true)}
                    className="mt-4 px-4 py-2 bg-accent text-white rounded-lg hover:bg-accent-strong transition cursor-pointer"
                  >
                    Create Your First Term
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <LeftBehindTerms terms={terms} />
                  {terms.map((term) => (
                    <div
                      key={term.termId}
                      className={`p-4 border rounded-lg ${
                        term.isActive ? 'border-green-300 bg-green-50' : 'border-gray-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-3">
                            <h3 className="text-lg font-semibold">{term.name}</h3>
                            {split && (
                              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-line">
                                {term.highSchool ? 'Grades 9 to 12' : 'Up to Grade 8'}
                              </span>
                            )}
                          </div>
                          <p className="text-gray-600">Academic Year: {term.academicYear}</p>
                          <p className="text-gray-600">
                            {showDay(term.startDate)} - {showDay(term.endDate)}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          {canPrepare.includes(term.termId) && (
                            <Link
                              href={`/admin-panel/school-settings/next-term?to=${term.termId}`}
                              className="rounded-lg bg-accent-soft px-4 py-2 text-sm font-medium text-accent-strong transition-colors hover:bg-cyan-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                            >
                              Prepare {term.name}
                            </Link>
                          )}
                          <div className="flex flex-col items-end gap-2">
                            <label className="text-sm font-medium text-gray-700">Status</label>
                            <select
                              value={term.isActive ? 'active' : 'inactive'}
                              onChange={(e) => handleStatusChange(term.termId, e.target.value)}
                              className={`px-3 py-1 text-sm rounded-lg border transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-cyan-500 ${
                                term.isActive 
                                  ? 'bg-green-50 border-green-300 text-green-800' 
                                  : 'bg-white border-gray-300 text-gray-700'
                              }`}
                            >
                              <option value="inactive">Inactive</option>
                              <option value="active">Active</option>
                            </select>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleEditTerm(term)}
                              className="p-2 text-cyan-600 hover:bg-cyan-50 rounded-lg transition cursor-pointer"
                              title="Edit term"
                            >
                              <PencilIcon className="h-5 w-5" />
                            </button>
                            <button
                              onClick={() => handleDeleteTerm(term)}
                              className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                              title="Delete term"
                            >
                              <TrashIcon className="h-5 w-5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {canOpen(GET_STARTED_PATH) && <ChecklistAgain />}
        </div>
      </main>

      {/* Term Modals */}
      <TermAddModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onAdd={handleAddTerm}
        split={split}
      />

      {selectedTerm && (
        <TermEditModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          onUpdate={handleUpdateTerm}
          term={selectedTerm}
          split={split}
        />
      )}

      {selectedTerm && (
        <TermDeleteModal
          isOpen={showDeleteModal}
          onClose={() => setShowDeleteModal(false)}
          onDeleted={handleTermDeleted}
          term={selectedTerm}
        />
      )}
    </>
  )
}

export default SchoolSettingsPage