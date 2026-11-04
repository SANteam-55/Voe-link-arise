import React from 'react';
import { GitBranch, PlayCircle, KeyRound, FileEdit, ShieldCheck, Globe } from 'lucide-react';
import { DEFAULT_GITHUB_REPO, GITHUB_PAGES_PANEL_URL } from '../utils/githubRepoClient';

export const ControlGuideView: React.FC = () => {
  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-slate-800">
        <h2 className="text-xl font-semibold text-slate-100">
          04. GitHub Panel URL &amp; Complete Control Guide (Hindi / Hinglish)
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Aapke repository <code className="text-emerald-300">https://github.com/{DEFAULT_GITHUB_REPO}</code> ke hisab se Visual Panel ka direct URL path aur pura control guide niche diya gaya hai.
        </p>
      </div>

      {/* Highlighted Card: Exact GitHub Panel URL Path */}
      <div className="p-6 bg-emerald-950/25 border border-emerald-500/40 rounded-xl space-y-4">
        <div className="flex items-center gap-2.5 text-emerald-400">
          <Globe className="w-5 h-5 shrink-0" />
          <h3 className="text-base font-semibold text-slate-100">
            Aapke GitHub Par Visual Panel Ka Direct URL Path (GitHub Pages)
          </h3>
        </div>
        <p className="text-sm text-slate-300 leading-relaxed">
          Humne aapke project mein <code className="text-emerald-300">.github/workflows/deploy_panel.yml</code> add kar diya hai. Jab aap yeh code <code className="text-slate-100">https://github.com/{DEFAULT_GITHUB_REPO}</code> par push karenge, tab yehi exact Visual Panel GitHub par is URL par live chalega:
        </p>
        <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-lg font-mono text-sm text-emerald-400 break-all">
          <a href={GITHUB_PAGES_PANEL_URL} target="_blank" rel="noreferrer" className="underline">
            {GITHUB_PAGES_PANEL_URL}
          </a>
        </div>
        <div className="text-xs text-slate-300 space-y-1.5">
          <p className="font-semibold text-slate-200">
            GitHub Par Panel Activate Karne Ka 1-Time Step (Sirf 10 Second):
          </p>
          <ol className="list-decimal list-inside space-y-1 text-slate-400">
            <li>
              Yahan se code push karne ke baad apne GitHub repo ke{' '}
              <a
                href={`https://github.com/${DEFAULT_GITHUB_REPO}/settings/pages`}
                target="_blank"
                rel="noreferrer"
                className="text-emerald-400 underline"
              >
                Settings → Pages (https://github.com/{DEFAULT_GITHUB_REPO}/settings/pages)
              </a>{' '}
              par jayein.
            </li>
            <li>
              <strong>Build and deployment → Source</strong> dropdown mein{' '}
              <strong className="text-slate-200">&quot;Deploy from a branch&quot;</strong> ki jagah{' '}
              <strong className="text-emerald-400">&quot;GitHub Actions&quot;</strong> select kar lein.
            </li>
            <li>
              Bas! 1 minute mein aapka panel{' '}
              <code className="text-emerald-300">{GITHUB_PAGES_PANEL_URL}</code> par live ho jayega!
            </li>
          </ol>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 1: Bulk Links Input */}
        <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-xl space-y-3">
          <div className="flex items-center gap-2.5 text-emerald-400">
            <FileEdit className="w-5 h-5 shrink-0" />
            <h3 className="text-base font-semibold text-slate-100">
              1. Bulk Links Ek Saath Kaise Add Karein?
            </h3>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            Tab 1 (<strong>Bulk Links Manager</strong>) mein ab multi-line box laga diya gaya hai:
          </p>
          <ol className="list-decimal list-inside text-xs text-slate-400 space-y-2 pt-1">
            <li>
              Apne saare <code className="text-slate-200">voe.sx</code> links ek ke niche ek paste karein (jaise 5, 10 ya 50 links ek saath).
            </li>
            <li>
              <strong>Add Bulk Links to links.txt</strong> button dabayein — sabhi links ek bar mein <code className="text-emerald-300">/e/</code> embed format mein convert hokar jud jayenge.
            </li>
            <li>
              Agar aapne GitHub Personal Access Token (<code className="text-slate-200">ghp_...</code>) dala hai, to <strong>Push links.txt Directly to GitHub</strong> dabate hi saare bulk links seedhe aapke GitHub repo mein save ho jayenge!
            </li>
          </ol>
        </div>

        {/* Card 2: Direct GitHub Links */}
        <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-xl space-y-3">
          <div className="flex items-center gap-2.5 text-emerald-400">
            <GitBranch className="w-5 h-5 shrink-0" />
            <h3 className="text-base font-semibold text-slate-100">
              2. Aapke GitHub Repo Ke Direct Control Links
            </h3>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            Aapke <code className="text-emerald-300">{DEFAULT_GITHUB_REPO}</code> repository ke direct links:
          </p>
          <ul className="list-disc list-inside text-xs text-slate-400 space-y-2 pt-1">
            <li>
              <strong>Visual Panel (GitHub Pages)</strong>:{' '}
              <a href={GITHUB_PAGES_PANEL_URL} target="_blank" rel="noreferrer" className="text-emerald-400 underline font-mono">
                {GITHUB_PAGES_PANEL_URL}
              </a>
            </li>
            <li>
              <strong>Edit links.txt on GitHub</strong>:{' '}
              <a href={`https://github.com/${DEFAULT_GITHUB_REPO}/edit/main/links.txt`} target="_blank" rel="noreferrer" className="text-emerald-400 underline font-mono">
                github.com/{DEFAULT_GITHUB_REPO}/edit/main/links.txt
              </a>
            </li>
            <li>
              <strong>Run 50s Bot on GitHub Actions</strong>:{' '}
              <a href={`https://github.com/${DEFAULT_GITHUB_REPO}/actions`} target="_blank" rel="noreferrer" className="text-emerald-400 underline font-mono">
                github.com/{DEFAULT_GITHUB_REPO}/actions
              </a>
            </li>
            <li>
              <strong>Check Audit Log (last_run.log)</strong>:{' '}
              <a href={`https://github.com/${DEFAULT_GITHUB_REPO}/blob/main/last_run.log`} target="_blank" rel="noreferrer" className="text-emerald-400 underline font-mono">
                github.com/{DEFAULT_GITHUB_REPO}/blob/main/last_run.log
              </a>
            </li>
          </ul>
        </div>

        {/* Card 3: Manual Trigger & 15-Day Cron */}
        <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-xl space-y-3">
          <div className="flex items-center gap-2.5 text-emerald-400">
            <PlayCircle className="w-5 h-5 shrink-0" />
            <h3 className="text-base font-semibold text-slate-100">
              3. Native 00:50 Progress Bar Player &amp; 15-Day Auto Timer
            </h3>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            Cron timer (<code className="text-emerald-300">0 6 1,16 * *</code>) har mahine ki <strong>1st aur 16th tarikh ko subah 06:00 UTC</strong> par apne aap chalega.
          </p>
          <ol className="list-decimal list-inside text-xs text-slate-400 space-y-2 pt-1">
            <li>Bot VOE ke khud ke video player ke andar video play karta hai.</li>
            <li>Buffering ka time count nahi hota — jab player ke progress bar mein poore <strong>00:50 (50 seconds)</strong> dikhte hain, tabhi agla link chalu hota hai.</li>
          </ol>
        </div>

        {/* Card 4: Decoy Warning & PROXY_URL */}
        <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-xl space-y-3">
          <div className="flex items-center gap-2.5 text-emerald-400">
            <KeyRound className="w-5 h-5 shrink-0" />
            <h3 className="text-base font-semibold text-slate-100">
              4. Decoy Alert Check &amp; Optional PROXY_URL Secret
            </h3>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            Har run ke baad <code className="text-emerald-300">last_run.log</code> check karein. Agar <code className="text-emerald-300">VERIFIED_40S</code> hai toh 60-day timer reset ho gaya!
          </p>
          <ol className="list-decimal list-inside text-xs text-slate-400 space-y-2 pt-1">
            <li>
              Optional Proxy ke liye{' '}
              <a
                href={`https://github.com/${DEFAULT_GITHUB_REPO}/settings/secrets/actions`}
                target="_blank"
                rel="noreferrer"
                className="text-emerald-400 underline"
              >
                Settings → Secrets and variables → Actions
              </a>{' '}
              mein jayein.
            </li>
            <li>Name mein <code className="text-slate-200">PROXY_URL</code> likhein aur value mein <code className="text-slate-200">http://user:pass@host:port</code> daal kar save kar dein.</li>
          </ol>
        </div>
      </div>

      {/* Specification Reference Matrix */}
      <div className="bg-slate-900/50 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center gap-2 text-xs font-semibold text-slate-200">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>URL Paths Summary Reference ({DEFAULT_GITHUB_REPO})</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/50">
                <th className="py-3 px-4 font-medium">Panel / Control</th>
                <th className="py-3 px-4 font-medium">Direct URL Path</th>
                <th className="py-3 px-4 font-medium">Kaam (Purpose)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-300">
              <tr>
                <td className="py-3 px-4 font-medium">GitHub Pages Visual Panel</td>
                <td className="py-3 px-4 font-mono text-emerald-400">{GITHUB_PAGES_PANEL_URL}</td>
                <td className="py-3 px-4">GitHub par push hone ke baad yehi visual panel direct kholne ka URL.</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">AI Studio Live Preview Panel</td>
                <td className="py-3 px-4 font-mono text-emerald-400">https://ais-pre-4orwxjk6kdpdzoubi45rw3-775675507395.asia-southeast1.run.app/</td>
                <td className="py-3 px-4">Live Chromium screenshot &amp; instant browser test panel.</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">GitHub Links File</td>
                <td className="py-3 px-4 font-mono text-emerald-400">https://github.com/{DEFAULT_GITHUB_REPO}/blob/main/links.txt</td>
                <td className="py-3 px-4">Aapke saare bulk voe.sx links ki main file.</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">GitHub Actions Runner</td>
                <td className="py-3 px-4 font-mono text-emerald-400">https://github.com/{DEFAULT_GITHUB_REPO}/actions</td>
                <td className="py-3 px-4">Har 15 din ka auto-timer aur 1-click &quot;Run workflow&quot; button.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
