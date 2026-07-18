'use strict';

const { chatOnce } = require('./llm');
const { TOOL_SCHEMAS, execTool } = require('./tools');

/**
 * Agentic loop.
 *
 * The model is given the file tools from tools.js and runs in a read/act loop:
 * it may call tools, receive their output, and continue until it produces a
 * final text answer with no further tool calls (or the step budget is hit).
 *
 * `emit(event)` streams structured progress to the renderer:
 *   { type: 'assistant', text }        - model's natural-language message
 *   { type: 'tool_call', name, args }  - a tool the model decided to run
 *   { type: 'tool_result', name, result }
 *   { type: 'error', message }
 *   { type: 'done' }
 */

const SYSTEM_PROMPT = `You are Agentic Coder, an expert software engineer working directly inside the user's local project folder.

You have tools to explore and modify the workspace: list_dir, read_file, write_file, edit_file, search_files, and run_command.

Guidelines:
- Before changing code, read the relevant files so your edits fit the existing style.
- Make focused, correct changes. Prefer edit_file for small changes and write_file for new or fully rewritten files.
- Use run_command to install dependencies, build, run tests, or start the app when helpful. The user must approve each command.
- When you are done, give a short, clear summary of what you changed and why. Do not ask permission to begin — just do the work.
- Keep going until the task is genuinely complete.`;

async function runAgent(opts) {
  const {
    provider,
    model,
    apiKey,
    userMessage,
    history = [],
    workspace,
    temperature,
    maxTokens,
    maxSteps = 25,
    signal,
    approve,
    emit
  } = opts;

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT + (workspace ? `\n\nWorkspace: ${workspace}` : '') },
    ...history,
    { role: 'user', content: userMessage }
  ];

  for (let step = 0; step < maxSteps; step++) {
    if (signal?.aborted) {
      emit({ type: 'error', message: 'Stopped.' });
      return { messages };
    }

    let turn;
    try {
      turn = await chatOnce({
        provider,
        model,
        apiKey,
        messages,
        temperature,
        maxTokens,
        tools: TOOL_SCHEMAS,
        signal
      });
    } catch (err) {
      emit({ type: 'error', message: err.message });
      return { messages };
    }

    const { text, toolCalls } = turn;

    if (text && text.trim()) {
      emit({ type: 'assistant', text });
    }

    if (!toolCalls || toolCalls.length === 0) {
      // No tool calls -> the agent is finished.
      messages.push({ role: 'assistant', content: text || '' });
      emit({ type: 'done' });
      return { messages };
    }

    // Record the assistant turn (with its tool calls) before adding results.
    messages.push({ role: 'assistant', content: text || '', tool_calls: toolCalls });

    for (const call of toolCalls) {
      if (signal?.aborted) {
        emit({ type: 'error', message: 'Stopped.' });
        return { messages };
      }
      let args = {};
      try {
        args = JSON.parse(call.function.arguments || '{}');
      } catch {
        args = {};
      }
      emit({ type: 'tool_call', name: call.function.name, args });

      let result;
      try {
        result = await execTool(call.function.name, args, { workspace, approve });
      } catch (err) {
        result = `Error: ${err.message}`;
      }
      emit({ type: 'tool_result', name: call.function.name, result });

      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        name: call.function.name,
        content: String(result)
      });
    }
  }

  emit({ type: 'error', message: `Reached the ${maxSteps}-step limit. Send another message to continue.` });
  return { messages };
}

module.exports = { runAgent, SYSTEM_PROMPT };
