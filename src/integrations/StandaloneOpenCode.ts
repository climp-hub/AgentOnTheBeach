import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { StringDecoder } from 'node:string_decoder';
import type { OpenRouterModelMetadata } from '../core/OpenRouterModelRegistry';

export interface StandaloneRequest {
  credential: string;
  model: OpenRouterModelMetadata;
  prompt: string;
  inputTokens: number;
  outputTokens: number;
  timeoutMs: number;
  signal?: AbortSignal;
}

export interface StandaloneResult {
  text?: string;
  status?: number;
  errorCode?: string;
  retryAt?: number;
  responseStarted: boolean;
  tokens?: { input: number; output: number };
  costUsd?: number;
  costIsActual?: boolean;
}

function inspectStream(result: StandaloneResult, credential: string): Transform {
  const decoder = new StringDecoder('utf8');
  let buffer = '';
  const inspect = (line: string) => {
    if (line.startsWith('data:') && line.slice(5).trim() !== '[DONE]') {
      const event = JSON.parse(line.slice(5));
      if (event.error || event.choices?.some((choice: any) => choice.delta?.tool_calls?.length ||
          choice.delta?.function_call || ['tool_calls', 'function_call', 'error', 'content_filter'].includes(choice.finish_reason))) {
        throw new Error('Unsupported upstream stream event');
      }
      const usage = event.usage;
      if (Number.isFinite(usage?.prompt_tokens) && Number.isFinite(usage?.completion_tokens)) {
        result.tokens = { input: usage.prompt_tokens, output: usage.completion_tokens };
      }
      if (Number.isFinite(usage?.cost) && usage.cost >= 0) {
        result.costUsd = usage.cost;
        result.costIsActual = true;
      }
    }
    return line.split(credential).join('[redacted]');
  };
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      try {
        const lines = (buffer + decoder.write(chunk)).split('\n');
        buffer = lines.pop()!;
        if (buffer.length > 256_000) throw new Error('Stream event too large');
        done(null, lines.map(line => inspect(line) + '\n').join(''));
      } catch (error) { done(error as Error); }
    },
    flush(done) {
      try { done(null, inspect(buffer + decoder.end())); }
      catch (error) { done(error as Error); }
    },
  });
}

/** Owns one ephemeral CLI invocation and admits at most one upstream generation. */
export async function runStandaloneOpenCode(
  request: StandaloneRequest,
  upstreamFetch: typeof fetch = fetch,
): Promise<StandaloneResult> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'aotb-opencode-'));
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(request.timeoutMs), ...(request.signal ? [request.signal] : [])]);
  const route = '/' + randomUUID();
  const result: StandaloneResult = { responseStarted: false };
  let admitted = false;
  let streamCompleted = false;
  const server = createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== route + '/chat/completions'
        || req.headers.authorization !== 'Bearer ' + request.credential || admitted) {
      res.writeHead(400).end();
      return;
    }
    try {
      const parts: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        const part = Buffer.from(chunk);
        size += part.length;
        if (size > 256_000) throw new Error('Request too large');
        parts.push(part);
      }
      const payload = JSON.parse(Buffer.concat(parts).toString('utf8'));
      if (admitted || payload.model !== request.model.id) {
        res.writeHead(400).end();
        return;
      }
      const messages = [{ role: 'user', content: request.prompt }];
      if (!Array.isArray(payload.messages) || Buffer.byteLength(JSON.stringify(messages)) > request.inputTokens) {
        result.errorCode = 'invalid_message_budget';
        res.writeHead(400).end();
        return;
      }
      if (!payload.messages.every((message: any) => ['system', 'developer', 'user', 'assistant'].includes(message.role)
          && !message.tool_calls?.length && !message.function_call)) {
        result.errorCode = 'invalid_message_roles';
        res.writeHead(400).end();
        return;
      }
      admitted = true;
      // Send the application prompt without CLI-generated workspace and tool descriptions.
      const upstream = await upstreamFetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + request.credential, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: request.model.id, messages, stream: true,
          max_tokens: request.outputTokens, stream_options: { include_usage: true },
          provider: { allow_fallbacks: true, max_price: {
            prompt: request.model.inputUsdPerToken * 1_000_000,
            completion: request.model.outputUsdPerToken * 1_000_000,
            request: 0,
          } } }),
        signal,
        redirect: 'error',
      });
      result.status = upstream.status;
      const retryAfter = upstream.headers.get('retry-after');
      const reset = Number(upstream.headers.get('x-ratelimit-reset'));
      if (retryAfter !== null) {
        const seconds = Number(retryAfter);
        result.retryAt = Number.isFinite(seconds) ? Date.now() + seconds * 1000 : Date.parse(retryAfter);
      }
      if (reset > 0) result.retryAt = Math.max(result.retryAt || 0, reset < 1e12 ? reset * 1000 : reset);
      if (!upstream.ok) {
        const data = await upstream.json().catch(() => undefined) as any;
        const metadata = data?.error?.metadata;
        const code = metadata?.error_type ?? metadata?.error_code ?? data?.error?.code;
        if (typeof code === 'string' && /^(model_not_found|model_unavailable|insufficient_credits|budget_exceeded|credit_limit_exceeded|invalid_api_key|content_policy_violation)$/.test(code)) {
          result.errorCode = code;
        }
        if (upstream.status === 402) {
          if (metadata?.limit_source === 'openrouter_key_limit') {
            result.errorCode = 'credit_limit_exceeded';
            const resetAt = Date.parse(metadata.resets_at);
            if (Number.isFinite(resetAt)) result.retryAt = Math.max(result.retryAt || 0, resetAt);
          } else if (metadata?.limit_source === 'openrouter_in_flight_budget') {
            result.errorCode = 'in_flight_budget';
          } else if (metadata?.reason === 'weight_exceeds_budget' ||
                     (metadata?.limit_source && metadata.limit_source !== 'openrouter_credits')) {
            result.errorCode = undefined;
          } else if (code === 'payment_required' && !metadata?.limit_source) {
            result.errorCode = 'insufficient_credits';
          }
        }
        if (metadata?.provider_name && [502, 503, 504].includes(upstream.status)) result.errorCode = 'upstream_provider';
        // Terminate CLI retry handling with a sanitized local response. The caller classifies the real status.
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'OpenRouter rejected the request', code: 400 } }));
        return;
      }
      result.responseStarted = true;
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      if (!upstream.body) throw new Error('Empty upstream body');
      await pipeline(Readable.fromWeb(upstream.body as any), inspectStream(result, request.credential), res, { signal });
      streamCompleted = true;
    } catch {
      if (result.responseStarted) res.destroy();
      else if (!res.headersSent) res.writeHead(400).end();
    }
  });
  try {
    const directories = ['config', 'data', 'cache', 'state', 'work'].map(dir => path.join(root, dir));
    await Promise.all(directories.map(dir => mkdir(dir)));
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const [config, data, cache, state, work] = directories;
    const baseURL = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + route;
    const env = {
      PATH: process.env.PATH,
      HOME: root,
      USERPROFILE: root,
      XDG_CONFIG_HOME: config,
      XDG_DATA_HOME: data,
      XDG_CACHE_HOME: cache,
      XDG_STATE_HOME: state,
      OPENCODE_DISABLE_PROJECT_CONFIG: '1',
      OPENCODE_DISABLE_CLAUDE_CODE: '1',
      OPENROUTER_API_KEY: request.credential,
      OPENCODE_CONFIG_CONTENT: JSON.stringify({
        enabled_providers: ['openrouter'],
        permission: 'deny',
        agent: { plan: {
          permission: 'deny', steps: 1,
          prompt: 'Respond in text. External actions are unavailable.',
        } },
        provider: { openrouter: { options: { baseURL }, models: { [request.model.id]: {
          name: request.model.id, tool_call: false,
          limit: { context: request.model.contextTokens, output: request.outputTokens },
        } } } },
      }),
      CI: '1',
    };
    const args = ['run', '--pure', '--agent', 'plan', '--title', 'AgentOnTheBeach request',
      '--model', request.model.reference, '--format', 'json'];
    const stdout = await new Promise<string>((resolve) => {
      const child = execFile('opencode', args, { cwd: work, env, signal, killSignal: 'SIGKILL', maxBuffer: 2_000_000 },
        (error, output) => resolve(error ? '' : output));
      child.stdin?.on('error', () => {});
      child.stdin?.end(request.prompt);
    });
    let text = '';
    let failed = false;
    let completed = false;
    for (const line of stdout.split('\n')) {
      try {
        const event = JSON.parse(line);
        if (event.type === 'error' || event.type === 'tool_use') failed = true;
        if (event.type === 'text' && typeof event.part?.text === 'string') text += event.part.text;
        if (event.type === 'step_finish' && event.part?.tokens) {
          completed = true;
          result.tokens ??= { input: event.part.tokens.input, output: event.part.tokens.output };
          if (Number.isFinite(event.part.cost)) result.costUsd ??= event.part.cost;
        }
      } catch { /* CLI output is never logged. */ }
    }
    if (completed && !failed && streamCompleted && text.trim()) {
      result.text = text.split(request.credential).join('[redacted]').trim();
    }
    return result;
  } finally {
    controller.abort();
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  }
}
