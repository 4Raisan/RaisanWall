// Keep old URLs and API filters usable without offering every tag as a menu item.
const legacyTopics = [
  { id: 'vps', label: 'VPS & cloud', terms: ['vps', 'cloud credit', 'hosting', 'gpu credit', 'cloud server', 'compute credit', 'free compute', 'gpu +', 'virtual server', 'cloud compute'] },
  { id: 'students', label: 'Students', terms: ['student', 'education', 'university', 'academic'] },
  { id: 'domains', label: 'Domains & email', terms: ['domain', 'email hosting', 'mailbox', '.xyz'] },
  { id: 'trials', label: 'Trials & subscriptions', terms: ['trial', 'subscription', 'month free', 'months free', 'free for ', '1 month', '2 months', '3 months', '6 months', '1 year'] },
  { id: 'coding-agents', label: 'Coding agents', terms: ['coding agent', 'coding model', 'codex', 'claude code', 'cursor', 'kiro', 'replit', 'grok build', 'lovable'] },
  { id: 'vpn', label: 'VPNs', terms: ['vpn'] },
  { id: 'apps', label: 'Apps & tools', terms: ['apps', 'mobile app', 'desktop app', 'productivity', 'utility', 'dictation'] },
  { id: 'open-source', label: 'Open source', terms: ['open source', 'oss maintainer', 'contributor', 'github sponsor'] },
  { id: 'ai-plans', label: 'AI plans & credits', terms: ['chatgpt', 'claude pro', 'ai pro', 'ai plus', 'ai credits', 'api credits', 'tokens', 'inference credits'] },
] as const;

function group(id: string, label: string, members: (typeof legacyTopics[number]['id'])[]) {
  const terms = legacyTopics.filter(item => members.some(key => key === item.id))
    .flatMap(item => [item.id.replaceAll('-', ' '), ...item.terms]);
  return { id, label, terms };
}

export const topics = [
  group('cloud-domains', 'Cloud & domains', ['vps', 'domains']),
  group('community', 'Students & open source', ['students', 'open-source']),
  group('coding-agents', 'Coding agents', ['coding-agents']),
  group('trials', 'Trials & subscriptions', ['trials']),
];

export const supportedTopics = [...topics, ...legacyTopics.filter(item => !topics.some(topic => topic.id === item.id))];
