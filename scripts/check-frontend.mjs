import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const workspace = await readFile(new URL('../public/local-workspace.js', import.meta.url), 'utf8');
const github = await readFile(new URL('../public/github-reader.js', import.meta.url), 'utf8');
const browserWorkspace = await readFile(new URL('../public/browser-workspace.js', import.meta.url), 'utf8');
const webResearch = await readFile(new URL('../public/web-research.js', import.meta.url), 'utf8');
const agent = await readFile(new URL('../public/local-agent.js', import.meta.url), 'utf8');
const intelligence = await readFile(new URL('../public/project-intelligence.js', import.meta.url), 'utf8');
const agentCore = await readFile(new URL('../public/agent-core.js', import.meta.url), 'utf8');
const senaLocal = await readFile(new URL('../public/sena-local.js', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (scripts.length !== 1) {
  throw new Error(`Expected exactly one inline script block, found ${scripts.length}.`);
}
new Script(scripts[0][1], { filename: 'public/index.html:inline-script' });
new Script(workspace, { filename: 'public/local-workspace.js' });
new Script(github, { filename: 'public/github-reader.js' });
new Script(browserWorkspace, { filename: 'public/browser-workspace.js' });
new Script(webResearch, { filename: 'public/web-research.js' });
new Script(agent, { filename: 'public/local-agent.js' });
new Script(intelligence, { filename: 'public/project-intelligence.js' });
new Script(agentCore, { filename: 'public/agent-core.js' });
new Script(senaLocal, { filename: 'public/sena-local.js' });
if (!html.includes('<script src="local-workspace.js"></script>')) {
  throw new Error('The local workspace UI script is not linked from index.html.');
}
if (!html.includes('<script src="github-reader.js"></script>')) {
  throw new Error('The GitHub Explorer script is not linked from index.html.');
}
if (!html.includes('<script src="web-research.js"></script>')) {
  throw new Error('The browser Web Research script is not linked from index.html.');
}
if (!html.includes('<script src="browser-workspace.js"></script>')) {
  throw new Error('The browser project workspace script is not linked from index.html.');
}
if (!html.includes('<script src="local-agent.js"></script>')) {
  throw new Error('The local Agent JavaScript is not linked from index.html.');
}
if (!html.includes('<script src="agent-core.js"></script>')) {
  throw new Error('The Agent core script is not linked from index.html.');
}
if (!html.includes('<script src="sena-local.js"></script>')) {
  throw new Error('The local Sena script is not linked from index.html.');
}
if (!html.includes('<script src="project-intelligence.js"></script>')) {
  throw new Error('The project intelligence script is not linked from index.html.');
}
console.log('Frontend inline, local/browser workspace, Web Research, GitHub Explorer, Project Intelligence, Agent core, local Sena, and local Agent syntax: OK');
