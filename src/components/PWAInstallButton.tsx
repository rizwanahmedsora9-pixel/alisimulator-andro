import React, { useState } from 'react';
import { Check, Copy, Download, Smartphone, Terminal, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [open, setOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (isInstalled) return null;

  const rawOrigin =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? window.location.origin
      : '';
  // Prefer shared preview host over dev-session host so Android/APK links stay reachable
  const appOrigin = rawOrigin.replace('https://ais-dev-', 'https://ais-pre-');
  const adbLaunchCmd = `adb shell am start -a android.intent.action.VIEW -d "${appOrigin}"`;
  const bubblewrapCfgCmd = `npx @bubblewrap/cli updateConfig --jdkPath "%JAVA_HOME%" && npx @bubblewrap/cli init --manifest "${appOrigin}/manifest.webmanifest" && npx @bubblewrap/cli build && adb install app-release-signed.apk`;

  const copyText = (id: string, value: string) => {
    void navigator.clipboard?.writeText(value).then(() => {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    });
  };

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="Install AliSim on Android or view ADB commands"
        className="hw-key px-2.5 sm:px-3 py-1.5 rounded-lg text-zinc-200 hover:text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 text-blue-400" />
        <span className="hidden sm:inline">Install</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install on Android"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[#111319] border border-white/[0.11] p-5 space-y-4 text-left max-h-[90dvh] overflow-y-auto thin-scroll"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] pb-3">
              <div className="flex items-center gap-2 min-w-0">
                <Smartphone className="w-4 h-4 text-blue-400 shrink-0" />
                <h2 className="font-display text-sm sm:text-base font-semibold text-white truncate">
                  Install AliSim on Android
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close install dialog"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInstallable && (
              <button
                type="button"
                onClick={() => void install().then((ok) => ok && setOpen(false))}
                className="w-full hw-key-accent py-2.5 rounded-lg text-xs font-semibold text-white flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Install App Now</span>
              </button>
            )}

            {isIOS ? (
              <div className="space-y-1.5 text-xs text-zinc-300 leading-relaxed">
                <div className="font-medium text-white">iPhone / iPad (Safari)</div>
                <p>
                  1. Tap the <strong>Share</strong> button in Safari.
                  <br />
                  2. Tap <strong>Add to Home Screen</strong>.
                </p>
              </div>
            ) : (
              <div className="space-y-2 text-xs text-zinc-300 leading-relaxed">
                <div className="font-medium text-white">1. Fastest: Install directly in Android Chrome (no JDK)</div>
                <p className="text-zinc-400">
                  Open this shared URL directly in Chrome on your phone, then tap{' '}
                  <strong className="text-zinc-200">Install</strong> (or <strong className="text-zinc-200">⋮ → Install app</strong>).
                </p>
                {appOrigin && (
                  <div className="flex items-center gap-2 rounded-lg bg-[#090a0d] border border-white/[0.07] px-2.5 py-2 font-mono text-[11px] text-zinc-200">
                    <span className="truncate flex-1">{appOrigin}</span>
                    <button
                      type="button"
                      onClick={() => copyText('url', appOrigin)}
                      className="text-zinc-400 hover:text-white shrink-0 p-1"
                      aria-label="Copy app URL"
                    >
                      {copiedId === 'url' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2 text-xs text-zinc-300 border-t border-white/[0.07] pt-3">
              <div className="font-medium text-white flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-zinc-400" />
                <span>2. Launch or install APK via ADB (no local JDK needed)</span>
              </div>
              <p className="text-zinc-400 leading-relaxed">
                Open on a USB-connected Android phone via ADB, or paste the URL above into{' '}
                <strong className="text-zinc-200">pwabuilder.com</strong> to generate a signed <code className="font-mono text-zinc-300">.apk</code> in the cloud and run <code className="font-mono text-zinc-300">adb install</code>:
              </p>
              <div className="flex items-start gap-2 rounded-lg bg-[#090a0d] border border-white/[0.07] px-2.5 py-2 font-mono text-[10px] sm:text-[11px] text-zinc-200">
                <code className="break-all flex-1">{adbLaunchCmd}</code>
                <button
                  type="button"
                  onClick={() => copyText('adb', adbLaunchCmd)}
                  className="text-zinc-400 hover:text-white shrink-0 p-1"
                  aria-label="Copy ADB launch command"
                >
                  {copiedId === 'adb' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <p className="text-zinc-400 leading-relaxed pt-1">
                Local Bubblewrap build (uses pre-set <code className="font-mono text-zinc-300">--jdkPath</code> so it never prompts to download; note Bubblewrap/Gradle requires <strong className="text-zinc-200">JDK 17</strong>, not JDK 25):
              </p>
              <div className="flex items-start gap-2 rounded-lg bg-[#090a0d] border border-white/[0.07] px-2.5 py-2 font-mono text-[10px] sm:text-[11px] text-zinc-200">
                <code className="break-all flex-1">{bubblewrapCfgCmd}</code>
                <button
                  type="button"
                  onClick={() => copyText('twa', bubblewrapCfgCmd)}
                  className="text-zinc-400 hover:text-white shrink-0 p-1"
                  aria-label="Copy Bubblewrap APK command"
                >
                  {copiedId === 'twa' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div className="fixed bottom-3 left-3 z-50 flex items-center gap-2 rounded-lg bg-amber-950/95 border border-amber-500/35 px-3 py-1.5 text-[11px] font-medium text-amber-200">
      <span className="h-2 w-2 rounded-full bg-amber-400" />
      <span>Offline — live Unicorn CPU requires server connection</span>
    </div>
  );
};
