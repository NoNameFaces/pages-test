mergeInto(LibraryManager.library, {
  BeaconFrame: function () {
    if (typeof window !== 'undefined' && window.beaconFrame) window.beaconFrame();
  },
  BeaconReady: function () {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('beacon-ready'));
  }
});
