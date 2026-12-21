import { Routes, Route } from "react-router-dom";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsAndConditions from "./pages/TermsAndConditions";

function About() {
  return (
    <main className="min-h-screen bg-[#F7F9F8] px-6 py-16 text-slate-800">
      <title>INOS | Rippotai ERP</title>
      <article className="mx-auto max-w-2xl space-y-6 rounded-3xl border border-slate-200 bg-white p-7 leading-7 sm:p-12">
        <p className="font-semibold text-[#1F453B]">Rippotai Architecture</p>
        <h1 className="text-4xl font-semibold tracking-tight">INOS · Rippotai ERP</h1>
        <p>
          INOS is Rippotai Architecture’s internal workspace for managing architecture and
          construction projects. Our teams record client briefs and site surveys, review drawings,
          track procurement and document progress on site.
        </p>
        <p>
          Staff sign in with an account issued by Rippotai Architecture. Administrators assign roles
          that determine which records staff can see and what they can change.
        </p>
        <h2 className="text-xl font-semibold">How site videos reach YouTube</h2>
        <p>
          We use YouTube API Services to keep a video record of site progress. The company channel
          owner gives INOS permission to read channel information and upload videos. Staff use this
          shared connection without connecting their own Google accounts.
        </p>
        <ol className="list-decimal space-y-3 pl-5">
          <li>
            Staff with upload permission select a video in a Daily Site Report, Admin DPR report or
            Admin DPR log.
          </li>
          <li>
            INOS checks the channel ID. Staff review the destination, title and audience, then
            confirm the upload.
          </li>
          <li>
            After the report saves, including as a draft, INOS sends the selected video to YouTube
            as private and adds the returned link to the report.
          </li>
        </ol>
        <p>
          Site Recce and Client Brief references stay as references. Pasting a link never uploads a
          copy. Report viewers can use the embedded YouTube player or open the link on YouTube.
          Private playback requires a Google account with access to that video.
        </p>
        <a
          href="/login"
          className="inline-block rounded-xl bg-[#1F453B] px-5 py-3 font-medium text-white"
        >
          Staff sign in
        </a>
        <nav
          aria-label="Legal"
          className="flex flex-wrap gap-5 border-t border-slate-200 pt-5 text-[#1F453B] underline"
        >
          <a href="/privacy-policy">Privacy Policy</a>
          <a href="/terms-and-conditions">Terms and Conditions</a>
        </nav>
      </article>
    </main>
  );
}

export default function PublicRoutes() {
  return (
    <Routes>
      <Route path="/about" element={<About />} />
      <Route path="/privacy-policy" element={<PrivacyPolicy />} />
      <Route path="/terms-and-conditions" element={<TermsAndConditions />} />
    </Routes>
  );
}
