// Before the first paint, so that the screen never flashes in the other colour.
try { document.documentElement.dataset.theme = localStorage.getItem('theme') ?? ''; } catch {}
