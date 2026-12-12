// Dispatch through RTK Query even when a caller needs the response stream or headers.
export async function requestResponse(url, { signal, anonymous = false, ...options } = {}) {
  const [{ store }, { responseApi }] = await Promise.all([
    import('../store/index'),
    import('../api/meta/response.api'),
  ]);
  signal?.throwIfAborted();

  let response;
  await store.dispatch(responseApi.endpoints.requestResponse.initiate({
    url,
    options,
    signal,
    anonymous,
    onResponse: (value) => { response = value; },
  }, { track: false })).unwrap();
  return response;
}
