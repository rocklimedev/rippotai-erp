import { forwardRef, useImperativeHandle, useState } from 'react';
import { toast } from 'sonner';
import { baseApi } from '@/store/baseApi';
import { VideoLinks } from './VideoLinks';
import { useAccess } from '@/hooks/use-permission';

const reportPermissions = {
  daily: 'site-ops-daily-reports:upload',
  reports: 'dpr-admin-reports:update',
  logs: 'dpr-admin-logs:update',
};

const api = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    siteVideoChannel: builder.query({ query: (kind) => '/site-videos/' + kind + '/channel' }),
    sendSiteVideo: builder.mutation({
      query: ({ kind, id, body }) => ({
        url: '/site-videos/' + kind + '/' + id,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['DailySiteReports', 'AdminDpr'],
    }),
  }),
});

export const SiteVideoField = forwardRef(function SiteVideoField({ kind, links, busy }, ref) {
  const { can } = useAccess();
  const allowed = can('youtube:upload') && can(reportPermissions[kind]);
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [audience, setAudience] = useState('');
  const [approved, setApproved] = useState(false);
  const {
    currentData: data,
    error,
    isFetching,
  } = api.useSiteVideoChannelQuery(kind, { skip: !allowed || !file, refetchOnMountOrArgChange: true });
  const [send, upload] = api.useSendSiteVideoMutation();
  useImperativeHandle(ref, () => ({
    ready() {
      if (!allowed || !file) return true;
      if (
        file.size &&
        file.size <= 100 * 1024 * 1024 &&
        data &&
        !error &&
        !isFetching &&
        approved &&
        audience &&
        title.trim() &&
        !/[<>]/.test(title)
      )
        return true;
      toast.error(
        'Check the video size, title, audience and YouTube confirmation or remove the video.',
      );
      return false;
    },
    async transfer(id) {
      if (!allowed || !file) return;
      const body = new FormData();
      body.append('file', file);
      body.append('title', title.trim());
      body.append('channel', data.channel);
      body.append('audience', audience);
      try {
        await send({ kind, id, body }).unwrap();
        toast.success('Private video received by YouTube. Processing may take a few minutes.');
      } catch (e) {
        toast.error(
          'Report saved. Video upload unconfirmed. ' +
            (e?.data?.message || 'Check YouTube Studio before retrying.'),
          { duration: 12000 },
        );
      }
    },
  }));
  if (!allowed) return links?.length ? <VideoLinks embed links={links} /> : null;
  return (
    <fieldset
      disabled={busy || upload.isLoading}
      style={{
        display: 'grid',
        gap: 10,
        padding: 14,
        border: '1px solid #ccd5df',
        borderRadius: 10,
        minWidth: 0,
        gridColumn: '1 / -1',
      }}
    >
      <legend>Site video · Private YouTube upload</legend>
      {links?.length > 0 && <VideoLinks embed links={links} />}
      <small>Optional · MP4 or MOV up to 100 MB. Only viewers with YouTube access can watch.</small>
      {!file ? (
        <input
          aria-label="Site video"
          type="file"
          accept=".mp4,.mov"
          onChange={(e) => {
            const clip = e.target.files[0];
            if (!clip) return;
            setFile(clip);
            setTitle(clip.name.replace(/\.[^.]+$/, '').slice(0, 100));
            setApproved(false);
            setAudience('');
          }}
        />
      ) : (
        <>
          <div>
            {file.name}{' '}
            <button type="button" onClick={() => setFile(null)}>
              Remove video
            </button>
          </div>
          {file.size > 104857600 ? (
            <strong>File exceeds 100 MB.</strong>
          ) : error ? (
            <strong>{error.data?.message || 'Channel unavailable'}</strong>
          ) : !data || isFetching ? (
            'Checking channel…'
          ) : (
            <>
              <label>
                Video title{' '}
                <input
                  maxLength={100}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setApproved(false);
                  }}
                />
              </label>
              <label>
                Made for kids?{' '}
                <select
                  value={audience}
                  onChange={(e) => {
                    setAudience(e.target.value);
                    setApproved(false);
                  }}
                >
                  <option value="">Select audience</option>
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={approved}
                  onChange={(e) => setApproved(e.target.checked)}
                />{' '}
                Upload privately to {data.title} ({data.channel}) when I save, including drafts
              </label>
              {upload.isLoading && <span role="status">Uploading video. Keep this page open…</span>}
            </>
          )}
        </>
      )}
    </fieldset>
  );
});
