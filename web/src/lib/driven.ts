// A browser run by a tool or a test, even a hidden one, really captures the mouse of whoever is at the computer when a
// page asks for pointer lock, and then moves their pointer. Such a browser gets a stand-in: the page believes it has the
// mouse, and movement comes from the tool. A real user's browser is never touched, nor is a test's own stand-in.
// Imported first, before anything can ask for the mouse.
if (navigator.webdriver && /\[native code\]/.test(String(Element.prototype.requestPointerLock))) {
  let holder: Element | null = null
  const change = (next: Element | null) => {
    if (next === holder) return
    holder = next
    setTimeout(() => document.dispatchEvent(new Event('pointerlockchange')))
  }
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => holder })
  Document.prototype.exitPointerLock = () => change(null)
  Element.prototype.requestPointerLock = function (this: Element) { change(this); return Promise.resolve() }
}
export {}
