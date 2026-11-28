import { useEffect } from 'react';

const ADSENSE_SCRIPT_ID = 'smart-trackerv8-adsense-script';
const ADSENSE_SCRIPT_SRC = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8228982942202142';

export default function AdSenseLoader() {
  useEffect(() => {
    if (document.getElementById(ADSENSE_SCRIPT_ID)) return;
    const script = document.createElement('script');
    script.id = ADSENSE_SCRIPT_ID;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = ADSENSE_SCRIPT_SRC;
    document.head.appendChild(script);
  }, []);

  return null;
}
