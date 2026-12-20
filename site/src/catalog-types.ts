export interface SkillEntry {
  name: string;
  description: string;
  /** The SKILL.md's path from the repository root, such as `investigate/skills/brief/SKILL.md`. */
  path: string;
  sourceUrl: string;
}

export interface PluginEntry {
  name: string;
  description: string;
  version: string;
  agentCount: number;
  ruleCount: number;
  skills: SkillEntry[];
  /** The npm package of the plugin's OpenCode build, when it has one. */
  opencodePackage?: string;
}

export interface Catalog {
  marketplaceName: string;
  marketplaceDescription: string;
  plugins: PluginEntry[];
}

export interface WorkflowEntry {
  name: string;
  description: string;
  /** The workflow file's path from the repository root, such as `review/workflows/pr-review-stages.js`. */
  path: string;
}

export interface HookEntry {
  event: string;
  /** Matchers in file order, deduplicated; empty when no entry for the event has one. */
  matchers: string[];
}

export interface AgentEntry {
  name: string;
  /** The first sentence of the agent's description; the full text stays out of the catalog. */
  summary: string;
  path: string;
}

export interface CommandEntry {
  /** The file name without `.md`. */
  name: string;
  description: string;
  path: string;
}

export interface RuleEntry {
  name: string;
  path: string;
}

export interface PluginInside {
  workflows: WorkflowEntry[];
  hooks: HookEntry[];
  agents: AgentEntry[];
  commands: CommandEntry[];
  rules: RuleEntry[];
}
