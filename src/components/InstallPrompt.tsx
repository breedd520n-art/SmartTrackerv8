import { useEffect, useState } from 'react';
import { Download, X, Smartphone } from 'lucide-react';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showBanner, setShowBanner] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [iosInstructions, setIosInstructions] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    // Check if already installed
    if (window.matchMedia('(display-mode: standalone)').matches) {
      setInstalled(true);
      return;
    }

    const isIOSDevice = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as unknown as { MSStream?: unknown }).MSStream;
    setIsIOS(isIOSDevice);

    // Check if user previously dismissed
    const dismissed = localStorage.getItem('pwa-install-dismissed');
    if (dismissed) return;

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);

      // For Android/Chrome, show banner after a short delay
      if (!isIOSDevice) {
        setTimeout(() => setShowBanner(true), 3000);
      } else {
        // For iOS, show instructions banner after delay
        setTimeout(() => setShowBanner(true), 3000);
      }
    };

    window.addEventListener('beforeinstallprompt', handler);

    const installedHandler = () => {
      setInstalled(true);
      setShowBanner(false);
    };
    window.addEventListener('appinstalled', installedHandler);

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', installedHandler);
    };
  }, []);

  async function handleInstall() {
    if (isIOS) {
      setIosInstructions(true);
      return;
    }
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstalled(true);
    }
    setShowBanner(false);
    setDeferredPrompt(null);
  }

  function handleDismiss() {
    setShowBanner(false);
    localStorage.setItem('pwa-install-dismissed', '1');
  }

  if (installed || !showBanner) return null;

  if (iosInstructions) {
    return (
      <div className="fixed bottom-20 inset-x-4 z-50 animate-fade-in-up">
        <div className="glass rounded-2xl p-4 shadow-2xl border border-emerald-500/30 max-w-sm mx-auto">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-slate-100 mb-1">Install on iOS</h3>
              <ol className="text-xs text-slate-400 space-y-1.5 leading-relaxed">
                <li>1. Tap the <span className="font-semibold text-slate-200">Share</span> button <span className="text-slate-300">in Safari's toolbar</span></li>
                <li>2. Scroll down and tap <span className="font-semibold text-slate-200">"Add to Home Screen"</span></li>
                <li>3. Tap <span className="font-semibold text-slate-200">"Add"</span> to install</li>
              </ol>
            </div>
            <button onClick={() => { setIosInstructions(false); handleDismiss(); }} className="shrink-0 text-slate-500 hover:text-slate-200 transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed bottom-20 inset-x-4 z-50 animate-fade-in-up">
      <div className="glass rounded-2xl p-4 shadow-2xl border border-emerald-500/30 max-w-sm mx-auto">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-blue-500 flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/25">
            <Download className="w-5 h-5 text-white" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-slate-100">Install Smart Tracker</h3>
            <p className="text-xs text-slate-400 mt-0.5">Add to your home screen for quick access</p>
          </div>
          <button
            onClick={handleInstall}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-blue-500 text-white text-xs font-semibold hover:from-emerald-400 hover:to-blue-400 transition-all duration-200 shrink-0"
          >
            Install
          </button>
          <button onClick={handleDismiss} className="shrink-0 text-slate-500 hover:text-slate-200 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
