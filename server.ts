import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  parseLinksTxt,
  parseLastRunLog,
  extractBulkVoeUrls,
  serializeLinksTxt,
} from './src/utils/voeRules.ts';
import {
  startRealChromiumRun,
  getLiveRunProgress,
} from './src/server/realVoeRunner.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REQUIRED_REPO_FILES = [
  {
    id: 'links',
    path: 'links.txt',
    title: 'links.txt',
    role: 'Video Links Input (1 voe.sx URL per line, # comments supported)',
    specSection: 'Section 4.1 & 5.1',
  },
  {
    id: 'requirements',
    path: 'requirements.txt',
    title: 'requirements.txt',
    role: 'Python Dependencies (Playwright & Stealth Helpers)',
    specSection: 'Section 4.2',
  },
  {
    id: 'bot',
    path: 'voe_bot.py',
    title: 'voe_bot.py',
    role: 'Main Python Automation Bot (Redirect Handler, Xvfb Stealth, 50s Native Player Loop & Decoy Trap Detector)',
    specSection: 'Section 4.3 & 5',
  },
  {
    id: 'workflow',
    path: '.github/workflows/voe_keepalive.yml',
    title: '.github/workflows/voe_keepalive.yml',
    role: 'GitHub Actions 15-Day Cron (0 6 1,16 * *) + Manual Trigger + Auto-Commit Keepalive',
    specSection: 'Section 4.4 & 6',
  },
  {
    id: 'readme',
    path: 'README.md',
    title: 'README.md',
    role: 'Hindi / Hinglish Operations Guide (Links, Decoy Alerts & PROXY_URL Secret)',
    specSection: 'Section 4.5',
  },
  {
    id: 'log',
    path: 'last_run.log',
    title: 'last_run.log',
    role: 'Per-Run Verification Audit Log (Created/Updated After Real 50s Chromium Execution)',
    specSection: 'Section 1 & 5.8',
  },
];

function readRepoState() {
  const files = REQUIRED_REPO_FILES.map((item) => {
    const absPath = path.join(__dirname, item.path);
    const exists = fs.existsSync(absPath);
    const content = exists ? fs.readFileSync(absPath, 'utf-8') : '';
    const lineCount = content ? content.split(/\r?\n/).length : 0;
    const byteSize = Buffer.byteLength(content, 'utf-8');
    return {
      ...item,
      exists,
      content,
      lineCount,
      byteSize,
    };
  });

  const linksFile = files.find((f) => f.id === 'links');
  const logFile = files.find((f) => f.id === 'log');

  const parsedLinks = parseLinksTxt(linksFile?.content || '');
  const parsedLog = parseLastRunLog(logFile?.content || '');

  return {
    files,
    parsedLinks,
    parsedLog,
    liveRun: getLiveRunProgress(),
  };
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '2mb' }));

  // GET /api/repo/status — returns live disk state of all required voe-keeper files + live run progress
  app.get('/api/repo/status', (_req, res) => {
    try {
      const state = readRepoState();
      res.json(state);
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  // GET /api/repo/run-progress — returns real-time progress of the 50s Chromium runner
  app.get('/api/repo/run-progress', (_req, res) => {
    res.json(getLiveRunProgress());
  });

  // POST /api/repo/links — updates /links.txt directly on disk (supports single or bulk multi-line addUrl)
  app.post('/api/repo/links', (req, res) => {
    try {
      const { rawContent, addUrl, removeNormalizedUrl } = req.body as {
        rawContent?: string;
        addUrl?: string;
        removeNormalizedUrl?: string;
      };

      const linksPath = path.join(__dirname, 'links.txt');
      const currentContent = fs.existsSync(linksPath)
        ? fs.readFileSync(linksPath, 'utf-8')
        : '';

      let nextContent = currentContent;

      if (typeof rawContent === 'string') {
        nextContent = rawContent;
      } else if (typeof addUrl === 'string') {
        const bulkExtracted = extractBulkVoeUrls(addUrl);
        if (bulkExtracted.length === 0) {
          res.status(400).json({
            error:
              'Invalid voe.sx URL(s). Please enter valid link(s) such as https://voe.sx/109moqjmxfga (one per line for bulk)',
          });
          return;
        }
        const existingEntries = parseLinksTxt(currentContent);
        const existingNormSet = new Set(existingEntries.map((e) => e.normalizedUrl));
        const updatedList = [...existingEntries.map((e) => e.originalUrl)];

        for (const item of bulkExtracted) {
          if (!existingNormSet.has(item.normalizedUrl)) {
            existingNormSet.add(item.normalizedUrl);
            updatedList.push(item.originalUrl);
          }
        }
        nextContent = serializeLinksTxt(updatedList);
      } else if (typeof removeNormalizedUrl === 'string') {
        const existingEntries = parseLinksTxt(currentContent);
        const filtered = existingEntries
          .filter((e) => e.normalizedUrl !== removeNormalizedUrl)
          .map((e) => e.originalUrl);
        nextContent = serializeLinksTxt(filtered);
      }

      fs.writeFileSync(linksPath, nextContent, 'utf-8');
      const state = readRepoState();
      res.json(state);
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  // POST /api/repo/start-real-run — optionally saves pending single/bulk URLs to links.txt and starts the REAL 50s Chromium run
  app.post('/api/repo/start-real-run', async (req, res) => {
    try {
      const { pendingUrl, proxyUrl } = (req.body || {}) as {
        pendingUrl?: string;
        proxyUrl?: string;
      };

      const linksPath = path.join(__dirname, 'links.txt');
      const currentContent = fs.existsSync(linksPath)
        ? fs.readFileSync(linksPath, 'utf-8')
        : '';

      if (pendingUrl && pendingUrl.trim()) {
        const bulkExtracted = extractBulkVoeUrls(pendingUrl);
        if (bulkExtracted.length === 0) {
          res.status(400).json({
            error:
              'Invalid voe.sx link(s)! Please enter valid URL(s) like https://voe.sx/109moqjmxfga',
          });
          return;
        }
        const existingEntries = parseLinksTxt(currentContent);
        const existingNormSet = new Set(existingEntries.map((e) => e.normalizedUrl));
        const updatedList = [...existingEntries.map((e) => e.originalUrl)];

        for (const item of bulkExtracted) {
          if (!existingNormSet.has(item.normalizedUrl)) {
            existingNormSet.add(item.normalizedUrl);
            updatedList.push(item.originalUrl);
          }
        }
        fs.writeFileSync(linksPath, serializeLinksTxt(updatedList), 'utf-8');
      }

      await startRealChromiumRun(__dirname, proxyUrl);
      const state = readRepoState();
      res.json(state);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VOE-Keeper Control Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
