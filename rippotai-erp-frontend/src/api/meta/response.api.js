import { baseApi } from '@/store/baseApi';
import { exportAwareFetch } from '@/lib/export-fetch';

export const responseApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // Streaming responses stay with the caller, outside Redux state.
    requestResponse: builder.mutation({
      async queryFn({ url, options, signal, anonymous, onResponse }, api) {
        try {
          const request = new Request(new URL(url, document.baseURI), {
            ...options,
            signal: signal ? AbortSignal.any([signal, api.signal]) : api.signal,
          });
          const response = await exportAwareFetch(request, { anonymous });
          onResponse(response);
          return { data: null };
        } catch (error) {
          return { error: { name: error.name, message: error.message } };
        }
      },
    }),
  }),
});
