// Resolve the saved theme before the browser paints the page.
{
  const root = document.documentElement
  let choice = root.dataset.default
  try {
    if (root.dataset.switch === 'true') choice = localStorage.getItem('ringo-theme') || choice
  } catch {}
  root.dataset.theme = choice === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : choice
}
