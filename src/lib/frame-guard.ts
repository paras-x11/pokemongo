/**
 * True when this page is shown inside a frame of another page. The admin panel refuses to run
 * in that case, so another site cannot trick the owner into clicking things in it ("clickjacking").
 */
export function isFramed(win: Pick<Window, 'self' | 'top'> = window): boolean {
  try {
    return win.self !== win.top
  } catch {
    return true // reading window.top was blocked: we are framed by another site
  }
}
