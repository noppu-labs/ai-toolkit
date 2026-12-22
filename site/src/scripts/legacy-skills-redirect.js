// Old catalogue links (`/?skill=`, `/?plugin=`, `/?q=`) now live at /skills. Inlined in the home
// page's head, because Cloudflare's _redirects cannot match a query string and a head script runs
// before first paint. The page is hidden first, so a slow /skills response shows no home content,
// and shown again after 3 s in case the navigation is stopped or fails.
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
    document.documentElement.style.visibility = "hidden";
    location.replace(`/skills?${query}${location.hash}`);
    setTimeout(() => {
      document.documentElement.style.visibility = "";
    }, 3000);
  }
})();
