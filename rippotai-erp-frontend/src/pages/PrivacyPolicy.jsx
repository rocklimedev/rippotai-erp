import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ShieldCheck,
  Lock,
  Database,
  CalendarDays,
  CheckCircle2,
  Mail,
} from "lucide-react";

const sections = [
  {
    title: "1. Who operates INOS",
    content: (
      <>
        <p>
          Rippotai Architecture operates INOS, our internal ERP for architecture and construction
          projects. This policy covers staff who use the workspace and people whose information
          appears in project records, including clients, vendors and people recorded on site.
        </p>
        <p>
          Project teams use INOS to manage client briefs, site surveys, drawings, approvals,
          purchasing, tasks and progress reports. Administrators assign access by role.
        </p>
      </>
    ),
  },

  {
    title: "2. Information we collect",
    content: (
      <>
        <p>
          We collect information necessary to provide and improve the services offered through INOS.
        </p>

        <h3>Account Information</h3>
        <p>
          Depending on how you use INOS, this may include your name, email address, organization
          information, role, authentication information, and other information provided when
          creating or managing an account.
        </p>

        <h3>Business and Operational Information</h3>
        <p>
          Information entered into INOS may include project information, clients, vendors,
          procurement records, documents, tasks, notes, schedules, and other business information
          that you or your organization choose to store in the platform.
        </p>

        <h3>Technical Information</h3>
        <p>
          We may collect technical information such as browser type, device information, IP address,
          application activity, error logs, and information required to maintain the security and
          reliability of the platform.
        </p>
      </>
    ),
  },

  {
    title: "3. Google authorization and YouTube API Services",
    content: (
      <>
        <p>
          The company channel owner authorizes the shared YouTube connection through Google OAuth.
          INOS requests read-only YouTube access (youtube.readonly) to check the authorized channel
          ID and display its name, and upload access (youtube.upload) to send selected videos.
          Settings users can check the connection without uploading a file.
        </p>
        <p>
          The backend uses a refresh token to obtain short-lived access tokens. Staff do not enter a
          Google password or connect a personal account to upload. The YouTube connection does not
          request access to Gmail, Drive, Calendar or Tasks.
        </p>
        <h3>What leaves the workspace</h3>
        <p>
          Staff need both report access and the YouTube upload permission. They select a clip in a
          Daily Site Report, Admin DPR report or Admin DPR log, review the channel, set a title and
          audience, and confirm the upload. After the record saves, even as a draft, INOS sends the
          recording, title, audience choice and private visibility setting to YouTube. The recording
          can contain faces, voices, addresses or details of a client’s property.
        </p>
        <p>
          INOS checks that the authorized channel matches the configured company channel before
          sending the clip. Pasting a link, attaching photos or entering a Site Recce or Client
          Brief reference does not send a video file to YouTube.
        </p>
        <h3>What we store</h3>
        <p>
          The server temporarily stores the selected file during transfer and attempts to remove it
          when the request ends. YouTube hosts the video. INOS adds the watch link to the report and
          records the channel ID, file fingerprint, report type and ID, uploader ID, time and
          returned video ID to trace uploads and prevent duplicates.
        </p>
        <h3>Who can watch</h3>
        <p>
          People who receive a report or an export may see its links. YouTube checks access to
          private videos separately. The embedded player can contact Google when it loads, even
          before playback. Google may receive the viewer’s IP address, browser information and
          referring site, and use cookies or similar technologies under the{" "}
          <a className="underline" href="https://policies.google.com/privacy">
            Google Privacy Policy
          </a>
          .
        </p>
        <h3>Other Google connections</h3>
        <p>
          Where separately enabled and authorized, calendar and task integrations can read and
          update events and tasks. They use their own authorization. Our use and transfer of
          information from Google APIs is subject to the{" "}
          <a
            className="underline"
            href="https://developers.google.com/terms/api-services-user-data-policy"
          >
            Google API Services User Data Policy
          </a>
          , including its Limited Use requirements.
        </p>
      </>
    ),
  },

  {
    title: "4. How we use information",
    content: (
      <>
        <p>We may use collected information to:</p>

        <ul>
          <li>Provide and operate INOS services.</li>
          <li>Authenticate users and maintain account security.</li>
          <li>Provide project and business management functionality.</li>
          <li>Synchronize connected third-party services.</li>
          <li>Display calendar and task information requested by users.</li>
          <li>Improve application functionality and reliability.</li>
          <li>Detect and prevent security incidents and unauthorized access.</li>
          <li>Provide technical support.</li>
          <li>Communicate important service-related information.</li>
          <li>Comply with applicable legal obligations.</li>
        </ul>

        <p>We do not use Google account or YouTube data for advertising purposes.</p>
      </>
    ),
  },

  {
    title: "5. Google User data",
    content: (
      <>
        <p>
          INOS's use of information received from Google APIs is limited to providing and improving
          features that are directly related to the functionality requested by the user.
        </p>

        <p>We do not sell Google user data to third parties.</p>

        <p>
          We do not use Google user data for advertising, behavioral profiling, or unrelated
          marketing purposes.
        </p>

        <p>
          Access to Google data is limited to the permissions granted by the user through Google's
          OAuth consent process.
        </p>
      </>
    ),
  },

  {
    title: "6. Data sharing",
    content: (
      <>
        <p>We do not sell or rent personal information to third parties.</p>

        <p>
          Information may be shared with trusted service providers where necessary to operate INOS,
          such as infrastructure, hosting, authentication, security, database, monitoring, or
          communication providers.
        </p>

        <p>
          Service providers are expected to process information only for the purposes for which they
          are engaged and to maintain appropriate security controls.
        </p>

        <p>
          Information may also be disclosed where required by law, legal process, court order, or to
          protect the rights, safety, and security of INOS, our users, or others.
        </p>
      </>
    ),
  },

  {
    title: "7. Data storage and security",
    content: (
      <>
        <p>
          We use reasonable technical and organizational measures to protect information against
          unauthorized access, alteration, disclosure, or destruction.
        </p>

        <p>
          Security measures may include authentication controls, access controls, encrypted
          connections, secure token handling, database security, logging, and monitoring.
        </p>

        <p>
          No internet-based service can guarantee absolute security. Users should also take
          reasonable steps to protect their account credentials and devices.
        </p>
      </>
    ),
  },

  {
    title: "8. Data retention",
    content: (
      <>
        <p>
          We retain information for as long as reasonably necessary to provide the services,
          maintain business records, comply with legal obligations, resolve disputes, and enforce
          agreements.
        </p>

        <p>
          When a user disconnects a third-party service, INOS will stop using the associated
          authorization credentials for that service, subject to any information that must be
          retained for legitimate operational or legal purposes.
        </p>
      </>
    ),
  },

  {
    title: "9. Revoking access and requesting deletion",
    content: (
      <>
        <p>
          The channel owner can revoke INOS access in{" "}
          <a className="underline" href="https://myaccount.google.com/permissions">
            Google Account permissions
          </a>
          . The server administrator can remove the shared credentials. An ERP administrator can
          remove upload permission from a staff role without disconnecting the company channel.
        </p>
        <p>
          Revoking access or removing a report link does not delete a video from YouTube. The
          channel owner can remove it in YouTube Studio. Removing a video from YouTube can leave a
          link and upload record in INOS.
        </p>
        <p>
          To request removal of footage, report links or stored data, email{" "}
          <a className="underline" href="mailto:privacy@rippotaiarchitecture.com">
            privacy@rippotaiarchitecture.com
          </a>
          . Include the report or video ID if known, or the site and recording date. Please do not
          send passwords or access tokens.
        </p>
      </>
    ),
  },

  {
    title: "10. Cookies and Similar Technologies",
    content: (
      <>
        <p>
          INOS may use cookies, local storage, session technologies, and similar mechanisms where
          necessary for authentication, security, preferences, application functionality, and
          performance.
        </p>

        <p>
          These technologies help us maintain authenticated sessions and provide a reliable user
          experience.
        </p>
      </>
    ),
  },

  {
    title: "11. Your rights",
    content: (
      <>
        <p>
          Depending on applicable law, users may have rights relating to their personal information,
          including the right to request access, correction, deletion, or information about how
          their data is processed.
        </p>

        <p>Requests may be submitted using the contact information provided below.</p>
      </>
    ),
  },

  {
    title: "12. Children's privacy",
    content: (
      <>
        <p>
          INOS is intended for business and organizational use and is not directed toward children.
        </p>

        <p>
          We do not knowingly collect personal information from children in violation of applicable
          law.
        </p>
      </>
    ),
  },

  {
    title: "13. Changes to this privacy policy",
    content: (
      <>
        <p>
          We may update this Privacy Policy from time to time to reflect changes to our services,
          technology, legal requirements, or business practices.
        </p>

        <p>
          When changes are made, the updated policy will be published on this page with an updated
          effective date.
        </p>
      </>
    ),
  },

  {
    title: "14. Contact Us",
    content: (
      <>
        <p>
          If you have questions about this privacy policy, data practices, or your information,
          please contact us.
        </p>

        <div className="mt-5 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <Mail className="h-5 w-5 text-[#1F453B]" />
          <div>
            <p className="font-medium text-slate-900">Privacy enquiries</p>
            <a
              href="mailto:privacy@rippotaiarchitecture.com"
              className="text-sm text-[#1F453B] hover:underline"
            >
              privacy@rippotaiarchitecture.com
            </a>
          </div>
        </div>
      </>
    ),
  },
];

export default function PrivacyPolicy() {
  return (
    <div className="min-h-screen bg-[#F7F9F8] text-slate-800">
      <title>Privacy Policy | INOS · Rippotai ERP</title>
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/about" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1F453B]">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>

            <div>
              <div className="text-lg font-semibold tracking-tight text-[#1F453B]">INOS</div>
              <div className="text-[11px] normal-case tracking-wider text-slate-400">
                Privacy & Security
              </div>
            </div>
          </Link>

          <Link
            to="/about"
            className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-[#1F453B]"
          >
            <ArrowLeft className="h-4 w-4" />
            About INOS
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <div className="max-w-3xl">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#1F453B]/10 bg-[#1F453B]/5 px-3 py-1.5 text-xs font-medium text-[#1F453B]">
              <Lock className="h-3.5 w-3.5" />
              Your Privacy Matters
            </div>

            <h1 className="text-4xl font-semibold tracking-tight text-slate-950 md:text-5xl">
              Privacy Policy
            </h1>

            <p className="mt-5 text-lg leading-8 text-slate-600">
              This policy explains how INOS handles information when you use our business operations
              platform and connect third-party services such as YouTube for private site videos.
            </p>

            <p className="mt-6 text-sm text-slate-500">
              Effective date: September 9, 2026 · Updated December 21, 2026
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <ShieldCheck className="h-5 w-5 text-[#1F453B]" />
              <p className="mt-3 font-semibold text-slate-900">Secure by design</p>
              <p className="mt-1 text-sm leading-6 text-slate-500">
                We use reasonable safeguards to protect application data.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <Database className="h-5 w-5 text-[#1F453B]" />
              <p className="mt-3 font-semibold text-slate-900">Responsible data use</p>
              <p className="mt-1 text-sm leading-6 text-slate-500">
                Data is used to provide the functionality requested by users.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <CalendarDays className="h-5 w-5 text-[#1F453B]" />
              <p className="mt-3 font-semibold text-slate-900">OAuth controlled</p>
              <p className="mt-1 text-sm leading-6 text-slate-500">
                The channel owner authorizes YouTube access.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Content */}
      <main className="mx-auto max-w-4xl px-6 py-14">
        <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm md:p-10">
          <div className="mb-10 rounded-2xl border border-[#1F453B]/10 bg-[#1F453B]/5 p-5">
            <div className="flex gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#1F453B]" />
              <p className="text-sm leading-6 text-slate-600">
                Account owners authorize access to connected services. The company administrator
                manages the shared YouTube connection.
              </p>
            </div>
          </div>

          <div className="space-y-10">
            {sections.map((section) => (
              <section key={section.title}>
                <h2 className="text-xl font-semibold tracking-tight text-slate-950">
                  {section.title}
                </h2>

                <div className="mt-4 space-y-4 text-[15px] leading-7 text-slate-600 [&_h3]:mt-6 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-slate-900 [&_li]:ml-5 [&_li]:list-disc">
                  {section.content}
                </div>
              </section>
            ))}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-8 text-sm text-slate-500 md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} Rippotai Architecture. All rights reserved.</p>

          <div className="flex gap-5">
            <Link reloadDocument to="/privacy-policy" className="font-medium text-[#1F453B]">
              Privacy Policy
            </Link>

            <Link reloadDocument to="/terms-and-conditions" className="hover:text-[#1F453B]">
              Terms & Conditions
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
