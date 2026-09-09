/** Escucha avisos del servidor y vuelve a consultar los datos con los permisos de la sesión. */
export function watchActivity(supabase, changed) {
  const controller = new AbortController();
  let timer;
  async function connect() {
    try {
      const { data } = await supabase.auth.getSession();
      if (controller.signal.aborted || !data?.session) return;
      const response = await fetch(`${(import.meta.env?.VITE_API_URL || '/api').replace(/\/$/, '')}/events`, {
        headers: { Authorization: `Bearer ${data.session.access_token}` },
        signal: controller.signal,
      });
      if (!response.ok || !response.body) throw new Error('stream unavailable');
      changed();
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let pending = '';
      while (!controller.signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        pending += decoder.decode(value, { stream: true });
        let boundary;
        while ((boundary = pending.indexOf('\n\n')) !== -1) {
          const event = pending.slice(0, boundary);
          pending = pending.slice(boundary + 2);
          if (event === 'data: changed') changed();
        }
      }
    } catch { /* El refresco periódico mantiene la recuperación si se pierde la conexión. */ }
    finally {
      if (!controller.signal.aborted) timer = setTimeout(connect, 3000);
    }
  }
  connect();
  return () => { controller.abort(); clearTimeout(timer); };
}
