import {
  classifyMPQuery,
  mpDocToCrystalStructure,
  MPRawSummaryDoc,
  MPSearchResponse,
} from '../src/core/materialsProject';

export type ReasoningEffort = 'none' | 'low' | 'high' | 'max';

export interface WorkerEnv {
  MP_API_KEY?: string;
  LLM_API_KEY?: string;
  LLM_BASE_URL?: string;
  LLM_MODEL?: string;
  LLM_REASONING_EFFORT?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  ASSETS?: { fetch(request: Request): Promise<Response> };
}

interface ChatRequestBody {
  message?: string;
  reasoningEffort?: ReasoningEffort;
  history?: { role: 'user' | 'assistant'; content: string }[];
  context?: {
    formula?: string;
    name?: string;
    spaceGroup?: string;
    workflow?: string;
    ecutwfc?: number;
    ecutrho?: number;
    kpoints?: [number, number, number];
    spinPolarized?: boolean;
    warnings?: string[];
    bandGapText?: string;
    fermiEnergyEv?: number | null;
  };
}

const VALID_REASONING_EFFORTS = new Set<ReasoningEffort>(['none', 'low', 'high', 'max']);

function resolveReasoningEffort(requested?: string, envDefault?: string): ReasoningEffort {
  const reqNorm = (requested || '').trim().toLowerCase() as ReasoningEffort;
  if (VALID_REASONING_EFFORTS.has(reqNorm)) return reqNorm;
  const envNorm = (envDefault || '').trim().toLowerCase() as ReasoningEffort;
  if (VALID_REASONING_EFFORTS.has(envNorm)) return envNorm;
  return 'high';
}

const DEEPSEEK_MAX_TOKENS: Record<ReasoningEffort, number> = {
  none: 4096,
  low: 8192,
  high: 16384,
  max: 32768,
};

const MP_SUMMARY_FIELDS = [
  'material_id',
  'formula_pretty',
  'symmetry',
  'band_gap',
  'is_metal',
  'is_magnetic',
  'total_magnetization',
  'energy_above_hull',
  'nsites',
  'volume',
  'theoretical',
  'structure',
].join(',');

function jsonResponse(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function getCapabilities(env: WorkerEnv) {
  const hasOpenAICompat = Boolean(env.LLM_API_KEY);
  const hasGemini = Boolean(env.GEMINI_API_KEY);
  return {
    mpEnabled: Boolean(env.MP_API_KEY),
    llmEnabled: hasOpenAICompat || hasGemini,
    llmProvider: hasOpenAICompat
      ? env.LLM_MODEL || 'deepseek-flash'
      : hasGemini
        ? env.GEMINI_MODEL || 'gemini-2.5-flash'
        : null,
  };
}

async function handleMPSearch(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);
  const rawQuery = (url.searchParams.get('q') || '').trim();
  const limit = Math.max(1, Math.min(12, parseInt(url.searchParams.get('limit') || '8', 10) || 8));

  if (!rawQuery) {
    return jsonResponse({ results: [], total: 0, source: 'materials_project', configured: Boolean(env.MP_API_KEY), error: 'Missing query parameter q' }, 400);
  }

  const userKey = request.headers.get('X-MP-API-KEY')?.trim();
  const apiKey = env.MP_API_KEY || userKey;

  if (!apiKey) {
    const unconfigured: MPSearchResponse = {
      results: [],
      total: 0,
      source: 'materials_project',
      configured: false,
      error: 'Materials Project API key is not configured on this Worker yet. Add MP_API_KEY in Cloudflare Worker Settings → Variables and Secrets, or supply a temporary key below.',
    };
    return jsonResponse(unconfigured, 200);
  }

  const classified = classifyMPQuery(rawQuery);
  const mpUrl = new URL('https://api.materialsproject.org/materials/summary/');
  if (classified.kind === 'material_id') {
    mpUrl.searchParams.set('material_ids', classified.value);
  } else if (classified.kind === 'chemsys') {
    mpUrl.searchParams.set('chemsys', classified.value);
  } else {
    mpUrl.searchParams.set('formula', classified.value);
  }
  mpUrl.searchParams.set('_fields', MP_SUMMARY_FIELDS);
  mpUrl.searchParams.set('_limit', String(limit));
  mpUrl.searchParams.set('_sort_fields', 'energy_above_hull');

  try {
    const upstream = await fetch(mpUrl.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-API-KEY': apiKey,
      },
    });

    if (!upstream.ok) {
      const errText = (await upstream.text()).slice(0, 300);
      const statusHint =
        upstream.status === 401 || upstream.status === 403
          ? 'Materials Project rejected the API key (401/403). Verify MP_API_KEY.'
          : `Materials Project API returned HTTP ${upstream.status}.`;
      return jsonResponse(
        {
          results: [],
          total: 0,
          source: 'materials_project',
          configured: true,
          error: `${statusHint} ${errText}`.trim(),
        } satisfies MPSearchResponse,
        upstream.status === 401 || upstream.status === 403 ? 401 : 502
      );
    }

    const payload = (await upstream.json()) as {
      data?: MPRawSummaryDoc[];
      meta?: { total_doc?: number };
    };

    const rawDocs = Array.isArray(payload.data) ? payload.data : [];
    const results = rawDocs
      .map((doc) => mpDocToCrystalStructure(doc))
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return jsonResponse(
      {
        results,
        total: payload.meta?.total_doc ?? results.length,
        source: 'materials_project',
        configured: true,
      } satisfies MPSearchResponse,
      200,
      { 'Cache-Control': 'public, max-age=300' }
    );
  } catch (err) {
    return jsonResponse(
      {
        results: [],
        total: 0,
        source: 'materials_project',
        configured: true,
        error: `Failed to reach Materials Project API: ${err instanceof Error ? err.message : 'network error'}`,
      } satisfies MPSearchResponse,
      502
    );
  }
}

function buildSystemPrompt(ctx?: ChatRequestBody['context']): string {
  const ctxLines = ctx
    ? [
        `Active crystal: ${ctx.name ?? ctx.formula ?? 'Unknown'} (${ctx.spaceGroup ?? 'n/a'})`,
        `Workflow: ${ctx.workflow ?? 'bands_dos'}, ecutwfc=${ctx.ecutwfc ?? '?'} Ry, ecutrho=${ctx.ecutrho ?? '?'} Ry, k-grid=${ctx.kpoints ? ctx.kpoints.join('x') : '?'}, nspin=${ctx.spinPolarized ? 2 : 1}`,
        ctx.bandGapText ? `Parsed electronic result: ${ctx.bandGapText}, Ef=${ctx.fermiEnergyEv ?? 'n/a'} eV` : '',
        ctx.warnings && ctx.warnings.length > 0 ? `Active warnings: ${ctx.warnings.join('; ')}` : '',
      ].filter(Boolean)
    : [];

  return [
    'You are the scientific assistant embedded inside Quantum Compass, a Quantum ESPRESSO DFT workflow studio.',
    'Answer concisely, accurately, and practically in the same language as the user (Chinese or English).',
    'Focus on Quantum ESPRESSO pw.x/bands.x/dos.x physics, SSSP pseudopotentials, convergence troubleshooting, and crystal structure selection.',
    'Do not fabricate DFT numbers; clearly distinguish PBE DFT limitations from experimental values.',
    ctxLines.length > 0 ? `Current workspace context:\n${ctxLines.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

async function handleChat(request: Request, env: WorkerEnv): Promise<Response> {
  let body: ChatRequestBody;
  try {
    body = (await request.json()) as ChatRequestBody;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400);
  }

  const message = (body.message || '').trim();
  if (!message) {
    return jsonResponse({ error: 'Message is required' }, 400);
  }

  const systemPrompt = buildSystemPrompt(body.context);
  const recentHistory = (body.history || []).slice(-6);

  // 1. DeepSeek Flash (default) or any custom OpenAI-compatible endpoint via LLM_BASE_URL / LLM_MODEL
  if (env.LLM_API_KEY) {
    const baseUrl = (env.LLM_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
    const model = env.LLM_MODEL || 'deepseek-flash';
    const isDeepSeek = baseUrl.includes('deepseek.com') || model.toLowerCase().startsWith('deepseek');
    const reasoningEffort = resolveReasoningEffort(body.reasoningEffort, env.LLM_REASONING_EFFORT);

    const requestBody: Record<string, unknown> = {
      model,
      max_tokens: isDeepSeek ? DEEPSEEK_MAX_TOKENS[reasoningEffort] : 4096,
      messages: [
        { role: 'system', content: systemPrompt },
        ...recentHistory.map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: message },
      ],
    };

    if (isDeepSeek) {
      if (reasoningEffort === 'none') {
        requestBody.thinking = { type: 'disabled' };
      } else {
        requestBody.thinking = { type: 'enabled' };
        requestBody.reasoning_effort = reasoningEffort;
      }
    } else {
      requestBody.temperature = 0.25;
    }

    try {
      const upstream = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.LLM_API_KEY}`,
        },
        body: JSON.stringify(requestBody),
      });

      if (!upstream.ok) {
        const errSnippet = (await upstream.text()).slice(0, 240);
        return jsonResponse({ mode: 'error', error: `LLM upstream HTTP ${upstream.status}: ${errSnippet}` }, 502);
      }

      const data = (await upstream.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const reply = data.choices?.[0]?.message?.content?.trim();
      if (!reply) {
        return jsonResponse({ mode: 'error', error: 'Empty response from LLM provider.' }, 502);
      }
      return jsonResponse({ mode: 'llm', model, reasoningEffort, reply });
    } catch (err) {
      return jsonResponse(
        { mode: 'error', error: `LLM request failed: ${err instanceof Error ? err.message : 'network error'}` },
        502
      );
    }
  }

  // 2. Native Google Gemini API fallback
  if (env.GEMINI_API_KEY) {
    const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

    try {
      const contents = [
        ...recentHistory.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        { role: 'user', parts: [{ text: message }] },
      ];

      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { temperature: 0.25, maxOutputTokens: 600 },
        }),
      });

      if (!upstream.ok) {
        const errSnippet = (await upstream.text()).slice(0, 240);
        return jsonResponse({ mode: 'error', error: `Gemini upstream HTTP ${upstream.status}: ${errSnippet}` }, 502);
      }

      const data = (await upstream.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
      if (!reply) {
        return jsonResponse({ mode: 'error', error: 'Empty response from Gemini.' }, 502);
      }
      return jsonResponse({ mode: 'llm', model, reply });
    } catch (err) {
      return jsonResponse(
        { mode: 'error', error: `Gemini request failed: ${err instanceof Error ? err.message : 'network error'}` },
        502
      );
    }
  }

  return jsonResponse({
    mode: 'unconfigured',
    reply: '',
    error: 'No LLM API key configured on Worker (set LLM_API_KEY or GEMINI_API_KEY in Cloudflare Secrets).',
  });
}

export async function handleApiRequest(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  if (url.pathname === '/api/capabilities' && request.method === 'GET') {
    return jsonResponse(getCapabilities(env));
  }

  if (url.pathname === '/api/mp/search' && request.method === 'GET') {
    return handleMPSearch(request, env);
  }

  if (url.pathname === '/api/chat' && request.method === 'POST') {
    return handleChat(request, env);
  }

  return jsonResponse({ error: `Unknown API route: ${url.pathname}` }, 404);
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env);
    }
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  },
};
