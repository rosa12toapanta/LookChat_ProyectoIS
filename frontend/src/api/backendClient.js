/** Adapta el contrato social existente a la API C# sin modificar las pantallas de React. */
export function createBackendClient(supabase, baseUrl = import.meta.env.VITE_API_URL || '/api') {
  async function request(path, options = {}) {
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error || !data?.session) return { error: { code: 'P0001', message: 'Inicia sesión para continuar.' } };
      const response = await fetch(`${baseUrl}${path}`, {
        ...options,
        headers: { ...options.headers, Authorization: `Bearer ${data.session.access_token}` },
        signal: AbortSignal.timeout(45000),
      });
      const body = response.status === 204 ? null : await response.json();
      if (!response.ok) return { error: { code: 'P0001', message: body?.message || 'No se pudo completar la operación en la API.' } };
      return { data: body, error: null };
    } catch {
      return { error: { code: 'P0001', message: 'No se pudo conectar con la API C#. Comprueba que el backend esté iniciado.' } };
    }
  }
  const json = (body) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return {
    rpc(name, body) {
      if (name === 'lc_snapshot') return request('/social');
      if (name === 'lc_mutate') return request('/social/operations', json(body));
      throw new Error('Operación no disponible.');
    },
    storage: { from() { return {
      async upload(_path, blob, options = {}) {
        const result = await request(`/media?purpose=${encodeURIComponent(options.purpose || 'post')}`, { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob });
        return result;
      },
      createSignedUrl(path) { return request('/media/sign', json({ path })); },
    }; } },
  };
}

