import React, { useState } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        id="btn-pwa-install"
        onClick={install}
        className="inline-flex items-center justify-center gap-1 px-2 h-8 text-[11px] font-black rounded-lg bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/30 hover:text-white transition-all cursor-pointer whitespace-nowrap shrink-0"
        title="Install Daily Sales as an app on this device"
      >
        <Download className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : 'inline'}>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          id="btn-pwa-install-ios"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center justify-center gap-1 px-2 h-8 text-[11px] font-black rounded-lg bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/30 hover:text-white transition-all cursor-pointer whitespace-nowrap shrink-0"
          title="Install Daily Sales on iPhone or iPad"
        >
          <Download className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
          <span className={compact ? 'hidden sm:inline' : 'inline'}>Install App</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-2xl bg-zinc-900 border border-zinc-700 p-5 text-white shadow-2xl space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 id="ios-install-title" className="text-base font-black tracking-tight">
                  Install on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                  aria-label="Close install instructions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <ol className="space-y-3 text-sm text-zinc-200">
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-zinc-800 border border-zinc-700 text-emerald-400 font-black text-xs flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span className="leading-snug">
                    Tap the <strong className="text-white inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 inline text-sky-400" /> Share</strong> button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-zinc-800 border border-zinc-700 text-emerald-400 font-black text-xs flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span className="leading-snug">
                    Scroll down and tap <strong className="text-white inline-flex items-center gap-1"><PlusSquare className="w-3.5 h-3.5 inline text-emerald-400" /> Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-zinc-800 border border-zinc-700 text-emerald-400 font-black text-xs flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span className="leading-snug">
                    Tap <strong className="text-white">Add</strong> to launch Daily Sales full-screen from your home screen.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[42px] rounded-xl bg-emerald-400 hover:bg-emerald-300 text-zinc-950 font-black text-sm transition-colors cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
