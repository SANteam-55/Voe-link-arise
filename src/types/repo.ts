import type { ParsedLinkEntry, ParsedAuditLog } from '../utils/voeRules';
import type { LiveRunProgress } from '../server/realVoeRunner';

export interface RepoFileItem {
  id: string;
  path: string;
  title: string;
  role: string;
  specSection: string;
  exists: boolean;
  content: string;
  lineCount: number;
  byteSize: number;
}

export interface RepoStatusPayload {
  files: RepoFileItem[];
  parsedLinks: ParsedLinkEntry[];
  parsedLog: ParsedAuditLog;
  liveRun: LiveRunProgress;
}
