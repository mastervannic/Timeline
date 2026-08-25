// jsdom doesn't implement the AnimationEvent constructor. react-dom feature-detects
// its presence to decide whether the test environment's CSS animation events are
// unprefixed ("animationend") or vendor-prefixed ("webkitAnimationEnd") — since
// jsdom's CSSStyleDeclaration reports vendor-prefixed properties as present but
// AnimationEvent is missing, react-dom would otherwise listen for the prefixed
// event name and never see the plain "animationend" that fireEvent.animationEnd
// (and real browsers, in practice) dispatch. Stubbing the constructor before
// react-dom loads keeps onAnimationEnd testable with the unprefixed event name.
if (typeof window.AnimationEvent === 'undefined') {
  window.AnimationEvent = window.Event
}

import '@testing-library/jest-dom'
