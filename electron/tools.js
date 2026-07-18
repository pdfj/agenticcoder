'use strict';

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { exec } = require('child_process');

/**
 * Agent tools. Every filesystem tool is sandboxed to the workspace root:
 * paths are resolved and verified to stay inside the workspace, so the agent
 * cannot read or write outside the folder the user selected.
 *
 * The tool schema below is OpenAI/Anthropic compatible (function-calling).
 */

const TOOL_SCHEMAS = [
  {
    type: 'function',
    function: {
      name: 'list_dir',
      description: 'List files and folders inside a directory of the workspace. Use "." for the workspace root.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path from the workspace root. Defaults to ".".' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read the full text contents of a file in the workspace.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path from the workspace root.' }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Create or overwrite a file with the given content. Creates parent folders as needed.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path from the workspace root.' },
          content: { type: 'string', description: 'The full file content to write.' }
        },
        required: ['path', 'content']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'edit_file',
      description: 'Replace the first exact occurrence of a string in a file with another string.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path from the workspace root.' },
          find: { type: 'string', description: 'Exact text to find.' },
          replace: { type: 'string', description: 'Text to replace it with.' }
        },
        required: ['path', 'find', 'replace']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_files',
      description: 'Search the workspace for a text substring and return matching files and line numbers.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Text to search for.' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'run_command',
      description: 'Run a shell command in the workspace directory. Requires user approval unless auto-approve is enabled. Use for builds, tests, installs, etc.',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'The shell command to run.' }
        },
        required: ['command']
      }
    }
  }
];

const IGNORE = new Set(['node_modules', '.git', 'dist', 'out', '.next', '.cache', 'venv', '__pycache__']);

function resolveInWorkspace(workspace, rel) {
  if (!workspace) throw new Error('No workspace folder is selected.');
  const target = path.resolve(workspace, rel || '.');
  const root = path.resolve(workspace);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new Error(`Path escapes the workspace: ${rel}`);
  }
  return target;
}

async function listDir(workspace, rel) {
  const dir = resolveInWorkspace(workspace, rel || '.');
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  const lines = entries
    .filter((e) => !IGNORE.has(e.name))
    .sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1))
    .map((e) => (e.isDirectory() ? `${e.name}/` : e.name));
  return lines.length ? lines.join('\n') : '(empty)';
}

async function readFile(workspace, rel) {
  const file = resolveInWorkspace(workspace, rel);
  const stat = await fsp.stat(file);
  if (stat.size > 512 * 1024) {
    return `(file is ${Math.round(stat.size / 1024)} KB — showing first 512 KB)\n\n` +
      (await fsp.readFile(file, 'utf8')).slice(0, 512 * 1024);
  }
  return await fsp.readFile(file, 'utf8');
}

async function writeFile(workspace, rel, content) {
  const file = resolveInWorkspace(workspace, rel);
  await fsp.mkdir(path.dirname(file), { recursive: true });
  await fsp.writeFile(file, content ?? '', 'utf8');
  return `Wrote ${Buffer.byteLength(content ?? '')} bytes to ${rel}`;
}

async function editFile(workspace, rel, find, replace) {
  const file = resolveInWorkspace(workspace, rel);
  const current = await fsp.readFile(file, 'utf8');
  if (!current.includes(find)) {
    throw new Error(`Could not find the target text in ${rel}. The file was not modified.`);
  }
  const updated = current.replace(find, replace);
  await fsp.writeFile(file, updated, 'utf8');
  return `Edited ${rel}`;
}

async function searchFiles(workspace, query) {
  const root = path.resolve(workspace);
  const results = [];
  const maxResults = 100;

  async function walk(dir) {
    if (results.length >= maxResults) return;
    let entries;
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (IGNORE.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        await walk(full);
      } else {
        try {
          const stat = await fsp.stat(full);
          if (stat.size > 1024 * 1024) continue;
          const content = await fsp.readFile(full, 'utf8');
          const lines = content.split('\n');
          for (let i = 0; i < lines.length; i++) {
            if (lines[i].includes(query)) {
              results.push(`${path.relative(root, full)}:${i + 1}: ${lines[i].trim().slice(0, 160)}`);
              if (results.length >= maxResults) return;
            }
          }
        } catch {
          /* binary or unreadable — skip */
        }
      }
    }
  }

  await walk(root);
  return results.length ? results.join('\n') : `No matches for "${query}".`;
}

function runCommand(workspace, command) {
  return new Promise((resolve) => {
    exec(command, { cwd: workspace, timeout: 120000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => {
      const out = [];
      if (stdout) out.push(stdout.trim());
      if (stderr) out.push(stderr.trim());
      if (err && !stdout && !stderr) out.push(String(err.message));
      const combined = out.join('\n').slice(0, 8000);
      resolve((err ? `[exit ${err.code ?? 1}]\n` : '') + (combined || '(no output)'));
    });
  });
}

/**
 * Execute a single tool call. `approve(command)` is an async gate used only for
 * run_command; it should resolve true/false based on user confirmation.
 */
async function execTool(name, args, ctx) {
  const { workspace, approve } = ctx;
  switch (name) {
    case 'list_dir':
      return listDir(workspace, args.path || '.');
    case 'read_file':
      return readFile(workspace, args.path);
    case 'write_file':
      return writeFile(workspace, args.path, args.content);
    case 'edit_file':
      return editFile(workspace, args.path, args.find, args.replace);
    case 'search_files':
      return searchFiles(workspace, args.query);
    case 'run_command': {
      const ok = approve ? await approve(args.command) : false;
      if (!ok) return 'Command was declined by the user. Do not retry it.';
      return runCommand(workspace, args.command);
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

module.exports = { TOOL_SCHEMAS, execTool, resolveInWorkspace };
