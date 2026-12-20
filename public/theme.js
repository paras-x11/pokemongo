// Start in the catalogue's dark theme and keep the visitor's explicit choice.
var selectedTheme = 'dark'
try {
  if (localStorage.getItem('theme') === 'light') selectedTheme = 'light'
} catch (e) {}
document.documentElement.classList.toggle('dark', selectedTheme === 'dark')
var themeMeta = document.querySelector('meta[name="theme-color"]')
if (themeMeta) themeMeta.setAttribute('content', selectedTheme === 'dark' ? '#0b1321' : '#f5f8fa')
