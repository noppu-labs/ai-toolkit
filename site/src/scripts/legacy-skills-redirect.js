// Old catalogue links (`/?skill=`, `/?plugin=`, `/?q=`) now live at /skills. Inlined in the home
// page's head, because Cloudflare's _redirects cannot match a query string and a head script runs
// before first paint. The parameters are written in the order /skills URLs use.
(() => {
  const params = new URLSearchParams(location.search);
  const kept = new URLSearchParams();
  for (const name of ["skill", "plugin", "q"]) {
    const value = params.get(name);
    if (value !== null && value !== "") {
      kept.set(name, value);
    }
  }

  const query = kept.toString();
  if (query !== "") {
    location.replace(`/skills?${query}`);
  }
})();
