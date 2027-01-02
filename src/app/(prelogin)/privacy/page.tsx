import type { Metadata } from 'next'
import LegalPage from '@/components/legal/LegalPage'
import { pageMetadata } from '@/lib/marketing/seo'

export const metadata: Metadata = pageMetadata({
  title: 'Privacy Policy',
  description: 'What SchoolMule collects, why, who processes it, and how schools and families can reach us about their information.',
  path: '/privacy',
})

export default function PrivacyPolicyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="Last updated 2 January 2027">
      <p>
        SchoolMule is school administration software used by schools to manage student
        records, attendance, grades, report cards and registration forms. This policy
        explains what we collect, why, and what we do with it.
      </p>
      <p>
        Schools are the owners of the data they put into SchoolMule. We process it on
        their behalf and at their direction.
      </p>

      <h2>Information we collect</h2>

      <h3>Information schools provide</h3>
      <ul>
        <li><strong>Student records</strong> — name, grade, date of birth, student identifiers, address, medical or allergy notes, and emergency contacts.</li>
        <li><strong>Guardian details</strong> — names, email addresses and phone numbers.</li>
        <li><strong>Academic records</strong> — assessments, grades, attendance, report card comments and progress reports.</li>
        <li><strong>Accounts</strong> — for staff, families and, where a school turns on the student portal, students: name, email address, role and a password stored only as a hash.</li>
        <li><strong>Classwork</strong> — where a school uses the student portal: work students turn in, quiz answers, and messages between students and teachers.</li>
        <li><strong>Photos, videos and files</strong> — what staff add to the school&apos;s Media Library. The original is kept as it was added, which can include the date and place the camera recorded.</li>
        <li><strong>Form submissions</strong> — the answers families give on registration and other forms a school publishes.</li>
      </ul>

      <h3>Information we collect automatically</h3>
      <ul>
        <li>Basic technical logs needed to operate and secure the service, including IP address and timestamps.</li>
        <li>The IP address attached to a public form submission, retained to prevent spam and abuse.</li>
        <li>Page views on our website and in the application, counted with Vercel Web Analytics, which does not use cookies.</li>
        <li>If you allow notifications in the SchoolMule app, the push token your phone issues for the app, and which kinds of notification you have switched on, so we can send them. Signing out removes it.</li>
      </ul>

      <p>
        We do not use advertising trackers, and we do not build advertising profiles from
        anything in SchoolMule.
      </p>

      <h2>How we use information</h2>
      <ul>
        <li>To provide the features a school has chosen to use.</li>
        <li>To send email a school initiates, such as report cards or account verification.</li>
        <li>To secure the service, investigate abuse and diagnose faults.</li>
        <li>To meet legal obligations.</li>
      </ul>
      <p>
        <strong>We do not sell personal information, and we never share one school&apos;s data
        with another.</strong> Each school&apos;s records are isolated, and staff accounts can
        only reach the school they belong to.
      </p>

      <h2>Photos and videos shared with families</h2>
      <p>
        A school can share photos and videos of students with families, as albums in the parent
        portal. The school decides what is shared, and whether with the whole school, some grades
        or some classes. It is responsible for having the permission it needs for the students shown.
      </p>
      <ul>
        <li>Parents and guardians see an album only while their child is in the grades or classes it is shared with. Students and the public have no access.</li>
        <li>Families are given copies. Before a photo or video can be opened or saved by a family, we remove the place it was taken and the camera&apos;s details from the copy.</li>
        <li>A parent can save a photo or video. The school can hide one or stop sharing an album at any time, but can&apos;t take back what a family has already saved.</li>
        <li>We count how much is downloaded, to run the service. We do not analyse photos or videos to recognise people, and we do not use them to train AI.</li>
      </ul>

      <h2>Google user data</h2>
      <p>
        SchoolMule uses Google in two optional ways: signing in with your Google account, and
        an integration that keeps a school&apos;s Google Sheet up to date with the submissions
        received on one of its forms. This section describes exactly what each one does,
        because both involve your Google account.
      </p>

      <h3>Signing in with Google</h3>
      <p>
        You can sign in to SchoolMule, or create an account, with your Google account instead
        of a password. For this we ask Google only for your basic profile: your name, your email
        address and Google&apos;s identifier for your account. We do not request access to your
        Gmail, Drive, contacts, calendar or any other Google data.
      </p>
      <ul>
        <li>We use your email address to find your SchoolMule account, or to create one when you sign up, and to match a parent account to their children&apos;s school records.</li>
        <li>We keep Google&apos;s account identifier so that your Google account keeps opening the same SchoolMule account. We store no Google password or access token for sign-in.</li>
        <li>When you sign up with Google, we fill in your name from your Google profile. Your school still reviews every new account before it can be used.</li>
      </ul>
      <p>
        You can stop using Google sign-in at any time by removing SchoolMule from your Google
        account permissions page, and you can set a password instead with &ldquo;Forgot your
        password?&rdquo; on the sign-in page.
      </p>

      <h3>Signing in with Apple</h3>
      <p>
        In the SchoolMule iPhone app you can sign in with your Apple ID. Apple tells us an
        identifier for your Apple ID and, the first time, your name and email address. If you
        choose Hide My Email, the address is a private relay address that Apple forwards to you.
      </p>
      <ul>
        <li>We use the email address to find your SchoolMule account, or to create one when you sign up.</li>
        <li>We keep Apple&apos;s identifier so that your Apple ID keeps opening the same SchoolMule account. We receive no Apple password.</li>
      </ul>

      <h3>Google Sheets integration: what we request</h3>
      <p>
        When a school connects Google, we request a single permission:{' '}
        <strong>
          <code>drive.file</code>
        </strong>{' '}
        — described by Google as access to &ldquo;only the specific Google Drive files you
        use with this app&rdquo;.
      </p>

      <h3>What that permission does and does not allow</h3>
      <ul>
        <li>We can write to a spreadsheet <strong>only</strong> if you explicitly select it through Google&apos;s own file picker, or if SchoolMule created it for you.</li>
        <li>We <strong>cannot</strong> see, open, or list any other file in your Google Drive. The permission does not grant access to your Drive as a whole.</li>
        <li>We do not read your email, contacts, calendar or any other Google service.</li>
      </ul>

      <h3>What we do with it</h3>
      <ul>
        <li>We write form submission data — submission date, status, and the answers given — into the sheet you selected.</li>
        <li>We write only to the columns SchoolMule owns. Columns you add alongside ours are never read or modified.</li>
        <li>We read back only our own identifier column, in order to update the correct row.</li>
      </ul>

      <h3>Storage and revocation</h3>
      <p>
        We store an encrypted Google refresh token so the sheet can stay current without
        you signing in again. It is encrypted at rest, never written to logs, and never
        returned by our API.
      </p>
      <p>
        You can disconnect at any time from within SchoolMule, or revoke access directly at{' '}
        <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer">
          your Google account permissions page
        </a>
        . Disconnecting stops all future writes; the spreadsheet itself and everything
        already in it remain yours and are left untouched.
      </p>
      <p>
        SchoolMule&apos;s use of information received from Google APIs adheres to the{' '}
        <a
          href="https://developers.google.com/terms/api-services-user-data-policy"
          target="_blank"
          rel="noopener noreferrer"
        >
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements. We do not transfer Google user data to
        third parties, do not use it for advertising, and do not allow humans to read it
        except where required for security, to comply with the law, or with your explicit
        permission.
      </p>

      {/* The import page links here (AI_PRIVACY_PATH). The margin clears the website's bar. */}
      <h2 id="ai" className="scroll-mt-28">AI features</h2>
      <p>
        Some features use OpenAI&apos;s API to write text. The weekly summary parents see sends a
        child&apos;s name, the grades published that week, attendance counts, missing work and
        that week&apos;s teacher comments. Staff tools that draft report card comments or explain
        analytics send the student names, ratings and grades involved. For these, only what the
        feature needs is sent, never passwords or contact details. The summary is labelled
        as written by AI. Under OpenAI&apos;s API terms, data sent through its API is not used to
        train its models by default.
      </p>
      <p>
        When a school brings in its own lists of students, parents, staff or classes, the
        file&apos;s name, each sheet&apos;s name and number of rows, the column headings and
        the first rows of each list are sent to OpenAI through the same API, on our behalf, so it
        can work out what each column holds. The rows are sent as they are in the file, so they
        can include names, contact details and anything else the file has in it, such as dates of
        birth or medical notes. We keep a copy of the lists in SchoolMule for 30 days, so an
        import can be finished or undone.
      </p>
      <p>
        When staff describe a form they need, their words, the school&apos;s name and the grades
        it teaches are sent to OpenAI through the same API to draft the questions. No student
        information is added. The draft is shown to them first, and nothing is saved until they
        choose to use it.
      </p>
      <p>
        Muley is an assistant that school staff, and parents and guardians where their school
        switches it on for families, can ask about their classes or their children and about where
        things are in SchoolMule. It answers with the person&apos;s own access: a parent sees only
        their own children&apos;s information that the school shares with families. It sends OpenAI
        the question and the records it looks up to answer it, such as class lists, published
        grades, marks and attendance, identified by student name. It never sends Ontario
        Education Numbers, contact details, health information or passwords. For staff, Muley can
        prepare changes (attendance, marks, who counts in a class average, or a new school stamp,
        logo or signature from an image they attach), but nothing changes until the staff member
        presses Save, and every change is listed for the school&apos;s administrators. Images attached
        in Muley are deleted after two days. If someone speaks to Muley, the recording is sent to
        OpenAI to turn it into text and is not kept by SchoolMule. Muley&apos;s conversations are
        stored by SchoolMule, visible only to the person who had them, and deleted 90 days after
        their last message unless the school sets a different period. Requests to OpenAI are sent
        with storage turned off; OpenAI may keep them for up to 30 days to monitor for abuse.
      </p>

      {/* The free timetable generator's own words (components/timetableGenerator/copy.ts PRIVACY_LINE,
          HOME.deleted) must agree with this section. */}
      <h2 id="timetable-generator" className="scroll-mt-28">Free timetable generator</h2>
      <p>
        Anyone can make a timetable on our website, without a SchoolMule account. You describe your
        school, camp, event or league in your own words, and can add files such as a PDF or a photo.
        Your words and what is in your files are sent to OpenAI through its API, on our behalf, to
        work out your setup, and so are the changes you ask for afterwards, with your setup. A photo
        is sent without the place it was taken or the camera&apos;s details. Files are deleted from
        SchoolMule once they&apos;re read. Only what was read from them is kept, as part of your
        setup. OpenAI may keep requests for up to 30 days to monitor for abuse. Under OpenAI&apos;s
        API terms, data sent through its API is not used to train its models by default.
      </p>
      <ul>
        <li><strong>What we keep</strong>: to save your work, your email address, the name of your school or organization, your name and role, your setup (the classes, people, rooms and activities you gave us), the timetables you make, whether you asked for timetable tips and SchoolMule news, and the network address your workspace was made from. We email tips only if you ticked the box for them.</li>
        <li><strong>Who sees it</strong>: the SchoolMule team can see your name, role, email address and organization, and is told when you save your work or ask to move your school. Anyone with a link you share can see that timetable, but not change it.</li>
        <li><strong>How long</strong>: your workspace is kept until you delete it, so you can come back to it.</li>
        <li><strong>Deleting it</strong>: Delete my workspace deletes your setup, your timetables and every name in them, and your email address with them. We keep only a scrambled form of your email address, which we can match but can&apos;t read back, with how many free timetables it used, so the 3 free timetables can&apos;t be claimed twice. It holds no name, no setup and no timetable.</li>
      </ul>
      <p>
        Inside SchoolMule, staff who make their school&apos;s timetable can describe their school the
        same way in the schedule planner. What they type and add is sent to OpenAI in the same way,
        with the names of the school&apos;s classes, teachers, rooms and subjects, so it spells them
        the same.
      </p>

      <h2>Service providers</h2>
      <p>
        We rely on a small number of providers to run the service, each with access only
        to what their function requires:
      </p>
      <ul>
        <li><strong>Supabase</strong> — database and file storage.</li>
        <li><strong>Railway</strong> — application hosting.</li>
        <li><strong>Vercel</strong> — website hosting and page-view analytics.</li>
        <li><strong>Resend</strong> — transactional email.</li>
        <li><strong>Expo</strong> — delivers the app&apos;s push notifications, through Apple&apos;s and Google&apos;s notification services.</li>
        <li><strong>OpenAI</strong> — the AI features described above, including Muley and the timetable generator.</li>
        <li><strong>Intuit QuickBooks</strong> — where a school connects QuickBooks Online, to show tuition balances.</li>
        <li><strong>Calendly</strong> — booking a demo from our website.</li>
        <li><strong>Google</strong> — when you choose to sign in with Google, and where a school has connected the optional Sheets integration described above.</li>
      </ul>

      <h2>Retention</h2>
      <p>
        We keep school data for as long as the school maintains an account with us. On
        request, or after an account closes, we delete or return it within a reasonable
        period, except where we are required to retain something by law.
      </p>

      <h2>Security</h2>
      <p>
        Passwords are hashed and never stored in readable form. Tokens for connected
        services (Google and QuickBooks) are encrypted at rest. Access is scoped so a staff account can only reach its own
        school&apos;s records. No system is perfectly secure, but we take these obligations
        seriously and design for isolation by default.
      </p>

      <h2>Children&apos;s information</h2>
      <p>
        SchoolMule holds information about students, supplied by their school. Where a
        school turns on the student portal, students sign in and add their own work, quiz
        answers and messages to their teachers; this becomes part of the school&apos;s record and
        is handled the same way. Requests concerning a student&apos;s information should go to the
        school, which is the owner of that record; we assist schools in responding.
      </p>

      <h2>Your rights</h2>
      <p>
        Depending on where you live, you may have the right to access, correct, or delete
        personal information we hold, or to object to how it is processed. Because schools
        control their own data, please contact your school first. You can also reach us
        and we will help.
      </p>

      <h2>Changes</h2>
      <p>
        If we make a material change to this policy we will update the date at the top and
        notify schools through the application.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about this policy or your information:{' '}
        <a href="mailto:info@schoolmule.ca">info@schoolmule.ca</a>.
      </p>
    </LegalPage>
  )
}
