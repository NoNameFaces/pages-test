// Decide before starting the renderer. Device hints never leave the browser.
window.BeaconQuality = (() => {
  function detect(n, viewport) {
    const ua = n.userAgent || '';
    const iPad = /iPad/i.test(ua) || (/Macintosh|MacIntel/i.test(ua + ' ' + n.platform) && n.maxTouchPoints > 1);
    const android = /Android/i.test(ua);
    const tablet = iPad || (android && !/Mobile/i.test(ua));
    const phone = !tablet && (n.userAgentData?.mobile === true || /iPhone|iPod|Mobile|Android|Windows Phone/i.test(ua));
    const network = n.connection || {};
    const weak = (n.deviceMemory > 0 && n.deviceMemory <= 2) ||
                 (n.hardwareConcurrency > 0 && n.hardwareConcurrency <= 2);
    const budget = network.saveData || /^(slow-)?2g$/.test(network.effectiveType);
    const modest = (n.deviceMemory > 0 && n.deviceMemory <= 4) ||
                   (n.hardwareConcurrency > 0 && n.hardwareConcurrency <= 4);
    const touchSmall = viewport < 620 && n.maxTouchPoints > 0;
    const tier = budget || weak || phone || touchSmall && !tablet ? 0 : tablet || modest ? 1 : 2;
    return { tier, budget: !!budget, label: budget ? '节省流量' : weak ? '低功耗设备' : tablet ? '平板' :
        phone || touchSmall ? '手机' : modest ? '轻量设备' : '桌面' };
  }
  function size(tier,w,h,dpr,manualHigh=false) {
    const limit = [620000,1400000,manualHigh ? 8294400 : 4100000][tier];
    const scale = Math.min(dpr || 1, [1,1.4,2][tier], Math.sqrt(limit / Math.max(1,w*h)), 4096/Math.max(w,h,1));
    return [w,h].map(v => Math.max(2, Math.floor(v*scale*.5)*2));
  }
  return { detect, size };
})();
