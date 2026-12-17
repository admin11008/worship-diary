import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'worship_install_popup_dismissed_v1';

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

function detectIos(): boolean {
  if (typeof window === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [isIos] = useState<boolean>(() => detectIos());
  const [popupOpen, setPopupOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (detectStandalone()) return false;
    return localStorage.getItem(DISMISS_KEY) !== '1';
  });

  useEffect(() => {
    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setPopupOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const triggerInstall = useCallback(async (): Promise<
    'accepted' | 'dismissed' | 'manual'
  > => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
        setPopupOpen(false);
      }
      setDeferredPrompt(null);
      return choice.outcome;
    }
    setPopupOpen(true);
    return 'manual';
  }, [deferredPrompt]);

  const dismissPopup = useCallback((rememberForever = false) => {
    if (rememberForever) {
      localStorage.setItem(DISMISS_KEY, '1');
    }
    setPopupOpen(false);
  }, []);

  const openInstallPopup = useCallback(() => {
    setPopupOpen(true);
  }, []);

  return {
    isInstalled,
    isIos,
    canNativeInstall: Boolean(deferredPrompt),
    popupOpen,
    triggerInstall,
    dismissPopup,
    openInstallPopup,
  };
}
