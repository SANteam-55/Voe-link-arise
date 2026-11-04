import React from 'react';
import { GitBranch, PlayCircle, KeyRound, FileEdit, ShieldCheck } from 'lucide-react';

export const ControlGuideView: React.FC = () => {
  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-slate-800">
        <h2 className="text-xl font-semibold text-slate-100">
          04. Complete Control Guide (Hindi / Hinglish Step-by-Step)
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Yahan se GitHub par push karne ke baad aap poore <code className="text-slate-200">voe-keeper</code> system ko bina Python code chhuye kaise control karenge, uski poori jankari niche di gayi hai.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 1: Direct GitHub Push */}
        <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-xl space-y-3">
          <div className="flex items-center gap-2.5 text-emerald-400">
            <GitBranch className="w-5 h-5 shrink-0" />
            <h3 className="text-base font-semibold text-slate-100">
              1. Yahan Se Direct GitHub Par Push Kaise Karein?
            </h3>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            Is project ke root folder mein paanchon zaroori files (<code className="text-emerald-300">links.txt</code>, <code className="text-emerald-300">requirements.txt</code>, <code className="text-emerald-300">voe_bot.py</code>, <code className="text-emerald-300">.github/workflows/voe_keepalive.yml</code>, aur <code className="text-emerald-300">README.md</code>) pehle se 100% production-ready set hain.
          </p>
          <ol className="list-decimal list-inside text-xs text-slate-400 space-y-2 pt-1">
            <li>Pehle Tab 1 (<strong>Links Manager</strong>) mein apne asli <code className="text-slate-200">voe.sx</code> video links add karke save kar lein.</li>
            <li>Ab AI Studio ke top bar se <strong>Export / Push to GitHub</strong> par click karke repository ka naam <code className="text-slate-200">voe-keeper</code> rakhein.</li>
            <li>Jaise hi code GitHub par push hoga, <code className="text-slate-200">.github/workflows/voe_keepalive.yml</code> automatically active ho jayega!</li>
          </ol>
        </div>

        {/* Card 2: Managing links.txt */}
        <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-xl space-y-3">
          <div className="flex items-center gap-2.5 text-emerald-400">
            <FileEdit className="w-5 h-5 shrink-0" />
            <h3 className="text-base font-semibold text-slate-100">
              2. Baad Mein Naye Links Kaise Add/Remove Karein?
            </h3>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            GitHub par push hone ke baad aapko kabhi bhi Python code chhune ki zaroorat nahi padegi:
          </p>
          <ol className="list-decimal list-inside text-xs text-slate-400 space-y-2 pt-1">
            <li>Apne GitHub repo mein <code className="text-slate-200">links.txt</code> file kholein aur <strong>Edit (Pencil Icon)</strong> dabayein.</li>
            <li>Har line par ek <code className="text-slate-200">https://voe.sx/abc123xyz</code> ya <code className="text-slate-200">https://voe.sx/e/abc123xyz</code> link dalein.</li>
            <li><strong>Commit changes</strong> par click kar dein. Bot normal link ko khud <code className="text-slate-200">/e/</code> embed format mein badal lega.</li>
          </ol>
        </div>

        {/* Card 3: Manual Trigger */}
        <div className="p-6 bg-slate-900/60 border border-slate-800 rounded-xl space-y-3">
          <div className="flex items-center gap-2.5 text-emerald-400">
            <PlayCircle className="w-5 h-5 shrink-0" />
            <h3 className="text-base font-semibold text-slate-100">
              3. 1-Click Manual Run Aur 15-Day Auto Timer
            </h3>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            Cron timer (<code className="text-emerald-300">0 6 1,16 * *</code>) har mahine ki <strong>1st aur 16th tarikh ko subah 06:00 UTC</strong> par apne aap chalega. Turant test karne ke liye:
          </p>
          <ol className="list-decimal list-inside text-xs text-slate-400 space-y-2 pt-1">
            <li>GitHub repository mein upar <strong>Actions</strong> tab par click karein.</li>
            <li>Left side mein <strong>VOE.SX 60-Day Keepalive &amp; Decoy Detector</strong> select karein.</li>
            <li>Right side mein <strong>Run workflow</strong> button dabayein — bot turant Xvfb browser chala kar 40s video play karega aur <code className="text-slate-200">last_run.log</code> update kar dega.</li>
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
            Har run ke baad <code className="text-emerald-300">last_run.log</code> check karein. Agar <code className="text-emerald-300">VERIFIED_40S</code> hai toh 60-day timer reset ho gaya! Agar kabhi <code className="text-amber-300">DECOY_WARNING</code> dikhe (matlab VOE ne Big Buck Bunny sample dikhaya):
          </p>
          <ol className="list-decimal list-inside text-xs text-slate-400 space-y-2 pt-1">
            <li>GitHub repo ke <strong>Settings → Secrets and variables → Actions</strong> mein jayein.</li>
            <li><strong>New repository secret</strong> par click karein.</li>
            <li>Name mein <code className="text-slate-200">PROXY_URL</code> likhein aur value mein <code className="text-slate-200">http://user:pass@host:port</code> daal kar save kar dein.</li>
          </ol>
        </div>
      </div>

      {/* Specification Reference Matrix */}
      <div className="bg-slate-900/50 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center gap-2 text-xs font-semibold text-slate-200">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Runtime Controls Summary Reference</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/50">
                <th className="py-3 px-4 font-medium">Control Type</th>
                <th className="py-3 px-4 font-medium">File / Parameter</th>
                <th className="py-3 px-4 font-medium">Kaise Kaam Karta Hai (Usage)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-300">
              <tr>
                <td className="py-3 px-4 font-medium">Video Links Input</td>
                <td className="py-3 px-4 font-mono text-emerald-400">links.txt</td>
                <td className="py-3 px-4">GitHub par direct edit karein — Python code chhune ki zaroorat nahi.</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">Schedule Timer</td>
                <td className="py-3 px-4 font-mono text-emerald-400">0 6 1,16 * *</td>
                <td className="py-3 px-4">Har 15 din (1st &amp; 16th at 06:00 UTC) par 40s real HLS stream play karta hai (60 din mein 4 safety attempts).</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">Manual Trigger</td>
                <td className="py-3 px-4 font-mono text-emerald-400">workflow_dispatch</td>
                <td className="py-3 px-4">GitHub Actions tab mein 1-click &quot;Run workflow&quot; button se instant testing.</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">Proxy Control</td>
                <td className="py-3 px-4 font-mono text-emerald-400">PROXY_URL Secret</td>
                <td className="py-3 px-4">Optional secret (Settings → Secrets → Actions) agar IP flag hone par DECOY_WARNING aaye.</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium">60-Day Cron Keepalive</td>
                <td className="py-3 px-4 font-mono text-emerald-400">last_run.log Auto-Commit</td>
                <td className="py-3 px-4">Har run ka result repo mein commit karta hai taaki GitHub 60 days baad scheduled workflow band na kare.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
