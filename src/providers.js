// Free-tier, OpenAI-compatible providers. Each one is enabled only if its API key env var is set.
// Model names change often. Defaults are only a starting point: if a model disappears,
// src/models.js discovers a replacement automatically. Pin one with OFFLOAD_<ID>_MODEL.
export const CLOUD_URL = "https://hwxrfawfnyigtsheemol.supabase.co/functions/v1/offload-cloud/v1";
export const DASHBOARD_URL = "https://ok6416411-source.github.io/offload-mcp/";

export const PROVIDERS = [
  {
    // One ofk_… key from Offload Cloud = all your own provider keys, synced across devices.
    id: "cloud",
    name: "Offload Cloud",
    baseUrl: process.env.OFFLOAD_CLOUD_URL || CLOUD_URL,
    keyEnv: "OFFLOAD_CLOUD_KEY",
    model: "auto",
    signup: DASHBOARD_URL,
    strengths: ["all-your-keys"],
    noDiscovery: true,
  },
  {
    id: "groq",
    name: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    keyEnv: "GROQ_API_KEY",
    model: "llama-3.3-70b-versatile",
    signup: "https://console.groq.com/keys",
    strengths: ["fast"],
  },
  {
    id: "cerebras",
    name: "Cerebras",
    baseUrl: "https://api.cerebras.ai/v1",
    keyEnv: "CEREBRAS_API_KEY",
    model: "llama-3.3-70b",
    signup: "https://cloud.cerebras.ai",
    strengths: ["fast"],
  },
  {
    id: "gemini",
    name: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    keyEnv: "GEMINI_API_KEY",
    model: "gemini-3.8-flash",
    signup: "https://aistudio.google.com/apikey",
    strengths: ["long-context", "code"],
  },
  {
    id: "mistral",
    name: "Mistral",
    baseUrl: "https://api.mistral.ai/v1",
    keyEnv: "MISTRAL_API_KEY",
    model: "mistral-small-latest",
    signup: "https://console.mistral.ai/api-keys",
    strengths: ["multilingual"],
  },
  {
    id: "nvidia",
    name: "NVIDIA NIM",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    keyEnv: "NVIDIA_API_KEY",
    model: "meta/llama-3.3-70b-instruct",
    signup: "https://build.nvidia.com",
    strengths: ["many-models"],
  },
  {
    id: "openrouter",
    name: "OpenRouter (free models)",
    baseUrl: "https://openrouter.ai/api/v1",
    keyEnv: "OPENROUTER_API_KEY",
    model: "meta-llama/llama-3.3-70b-instruct:free",
    signup: "https://openrouter.ai/keys",
    strengths: ["variety"],
  },
  {
    id: "freeai",
    name: "FreeAI",
    baseUrl: "https://www.freeai.com/api/v1",
    keyEnv: "OFFLOAD_FREEAI_API_KEY",
    model: "auto/chat:free",
    signup: "https://www.freeai.com/settings/api",
    strengths: ["chat", "code"],
    noDiscovery: true, // Auto routes already select an available model per request.
    skipCloudSync: true, // Offload Cloud has a separate provider registry.
  },
];

export function activeProviders(env = process.env) {
  const order = (env.OFFLOAD_ORDER || "").split(",").map((s) => s.trim()).filter(Boolean);
  const list = PROVIDERS.filter((p) => env[p.keyEnv]).map((p) => ({
    ...p,
    apiKey: env[p.keyEnv],
    pinned: Boolean(p.noDiscovery || env[`OFFLOAD_${p.id.toUpperCase()}_MODEL`]),
    model: env[`OFFLOAD_${p.id.toUpperCase()}_MODEL`] || p.model,
  }));
  if (order.length) list.sort((a, b) => rank(order, a.id) - rank(order, b.id));
  return list;
}

const rank = (order, id) => (order.includes(id) ? order.indexOf(id) : 999);
