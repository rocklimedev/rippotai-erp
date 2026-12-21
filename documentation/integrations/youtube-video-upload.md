# Private YouTube uploads for site reports

Daily Site Reports, Admin DPR reports and Admin DPR logs accept one MP4 or MOV per save, up to 100 MiB. Select a file, review the verified channel name and ID, enter a title, declare the audience and check the private upload confirmation. Saving a draft also sends the confirmed file. Keep the page open until completion. Edit and save again to add another clip.

Site Recce and Client Brief references, pasted links, photos and chat attachments never trigger this workflow. A private video remains subject to YouTube viewing permissions, including when links appear in exported reports.

## 1. Deploy and connect one channel per backend

1. Apply [the existing link migration](../../backend/migrations/20261214_video_links.sql) if missing. Apply [the site video migration](../../backend/migrations/20261219_site_youtube.sql) once before starting the updated backend. Allow multipart requests slightly larger than 100 MiB and a proxy timeout covering both transfers. Provide private writable OS temporary storage.
2. Enable YouTube Data API v3 in [Google Cloud Console](https://console.cloud.google.com/). Configure OAuth branding, audience, test users and any required production verification. Create a Web application OAuth client with the exact redirect URI `http://127.0.0.1:8765/oauth`.
3. On a trusted workstation set YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET and YOUTUBE_CHANNEL_ID in the shell environment. Use the intended channel's UC ID. From the repository root run `node backend/scripts/connect-youtube.mjs` with Node 22+. Open the printed URL locally within five minutes and authorize the correct owner/channel. The [OAuth helper](../../backend/scripts/connect-youtube.mjs) requests offline access with youtube.upload and youtube.readonly scopes, checks state and verifies [channels.list](https://developers.google.com/youtube/v3/docs/channels/list) before writing a token. See [Google OAuth](https://developers.google.com/identity/protocols/oauth2/web-server).
4. Store those three settings and YOUTUBE_REFRESH_TOKEN from backend/.env.youtube.local in the backend secret manager. Remove the local token file after import. Never commit credentials or put them in Vite. Restart the backend. Apply [the YouTube permission migration](../../backend/migrations/20261221_youtube_permission.sql) once per database. In Admin Console → Roles & Permissions, select the role and expand Build → YouTube video uploads. Choose View & Edit to grant youtube:upload or No Access to revoke it. This applies to everyone assigned to the role. Daily reports also require site-ops-daily-reports:upload. Admin reports and logs require dpr-admin-reports:update and dpr-admin-logs:update respectively.
5. Test with an authorized user and a non-sensitive clip. Verify the channel, private visibility and playback in YouTube Studio. To disconnect, revoke the Google grant, clear the backend credentials and restart. Removing ERP links does not delete YouTube videos.

## 2. Transfer and recovery

The UI calls GET /api/v1/site-videos/{kind}/channel for daily, reports or logs. Only after a successful record save does it POST multipart file, channel, title and audience to /api/v1/site-videos/{kind}/{id}. A video failure does not roll back the report.

The server checks the record, container signature and SHA-256 digest, refreshes authorization and checks the channel again. It opens a [resumable session](https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol) via [videos.insert](https://developers.google.com/youtube/v3/docs/videos/insert), explicitly sets private visibility and disables subscriber notifications. It sends the file in one PUT and removes the temporary file on request completion. YouTube processes the video asynchronously. The ERP records the returned link after checking the response, before processing completes.

The youtube_uploads table reserves each channel and digest before transfer. A repeat for the same record with a known video ID restores the link without uploading again. Cross-record duplicates are blocked. A null video_id after interruption requires manual reconciliation. Check Studio and the audit row, verify the matching clip and channel before recording a recovered ID, or release the reservation only after confirming no upload occurred. Never retry blindly.

There is no background worker, automatic resume, processing monitor or automatic channel-wide pause in this version. The following operational controls require administrator oversight.

## 3. Channel safety and automated activity

Google authenticates the ERP through its OAuth client and the channel owner's grant. Viewers see the channel as publisher. Keep an internal audit log of the approving employee, timestamp, file version, channel ID, visibility and resulting video ID so the company can trace each upload. Authentication does not guarantee immunity from spam enforcement.

- Require explicit confirmation per video. Show the destination and metadata before submission. Follow [YouTube developer policies](https://developers.google.com/youtube/terms/developer-policies) on transparency and consent.
- Check for duplicate file hashes across records and offer to reuse an existing link. Review repetitive, mass-produced clips and misleading titles or thumbnails under the [YouTube spam policy](https://support.google.com/youtube/answer/2801973). Private visibility is a review step, not a policy exemption.
- Start with one active transfer per channel. Alert the admin and disable uploads on unexpected volume or a channel restriction. This is an operational recommendation, not a guaranteed safe posting rate.
- For a [daily upload limit](https://support.google.com/youtube/answer/10383400?hl=en), pause for 24 hours before retrying. Channel limits vary and are separate from API project quotas. Never rotate accounts or projects to bypass restrictions.
- If YouTube issues a warning or strike, disable uploads and review the notice in YouTube Studio before resuming. Avoid automatic reuploads of removed content.

## 4. Verify before launch

- Connect the wrong channel and confirm that no bytes reach YouTube. Change the channel after selection and verify that the job stops.
- Select one of two clips, double-click upload and interrupt the transfer. Verify exactly one video in the configured channel's YouTube Studio. Compare its content, title, channel ID and visibility with the selection.
- Confirm the original ERP links remain and the new link appears once after processing. Test a private video's access with an unauthorized viewer.
- Test a non-video file, an unauthorized employee and an expired grant. Verify processing separately in YouTube Studio.

## Internal Google connector

Open Settings → Connectors → Google and select **Check Connection**. This read-only check uses the server's configured Google account and verifies the YouTube channel without uploading a file. It requires settings:read, like NAS. A connected status does not grant upload access. The administrator manages credentials and authorized uploaders on the server.
