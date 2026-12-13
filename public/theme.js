// Sets light/dark mode before the page paints, so there is no flash.
// This is a separate file (not inline in index.html) because the site's security policy
// only allows scripts that come from the site itself.
try {
  var saved = localStorage.getItem('theme')
  var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches
  if (dark) document.documentElement.classList.add('dark')
} catch (e) {}
