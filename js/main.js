/* Start the app */
(async () => {
  if (S.token) { try { S.user = await api('/me'); await enter(); return; } catch { localStorage.removeItem('cg_token'); S.token = null; } }
  renderAuth();
})();
