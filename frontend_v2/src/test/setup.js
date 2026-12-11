import '@testing-library/jest-dom/vitest';

// jsdom does not implement Element.scrollIntoView, but MessagesPage calls it
// (inside requestAnimationFrame) when a thread loads. Without this stub the
// call throws an unhandled error that intermittently fails the whole test
// run (it failed CI on main at af76d41a while passing on the branch).
if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}
