import type {
  ResolvedVoiceAction,
  VoiceAction,
  VoiceActionMatch,
  VoiceActionRegistry
} from "./types";

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function tokenize(value: string): string[] {
  return normalize(value)
    .split(/\s+/)
    .filter(Boolean);
}

function scoreAction(action: VoiceAction, input: string): VoiceActionMatch | null {
  const normalizedInput = normalize(input);
  if (!normalizedInput) {
    return { score: 0 };
  }

  if (action.match) {
    const matched = action.match(normalizedInput);
    if (typeof matched === "number") {
      return matched > 0 ? { score: matched } : null;
    }
    if (matched && matched.score > 0) {
      return matched;
    }
    return null;
  }

  const title = normalize(action.title);
  const description = normalize(action.description);
  const id = normalize(action.id);
  const keywords = (action.keywords ?? []).map(normalize);
  const examples = (action.examples ?? []).map(normalize);
  const haystack = [title, description, id, ...keywords, ...examples].join(" ");
  const tokens = tokenize(normalizedInput);

  let score = 0;
  if (id === normalizedInput) {
    score += 120;
  }
  if (title === normalizedInput) {
    score += 100;
  }
  if (title.startsWith(normalizedInput)) {
    score += 40;
  }
  if (keywords.includes(normalizedInput)) {
    score += 30;
  }

  for (const token of tokens) {
    if (title.includes(token)) {
      score += 18;
    } else if (keywords.some((keyword) => keyword.includes(token))) {
      score += 12;
    } else if (haystack.includes(token)) {
      score += 8;
    }
  }

  if (score === 0) {
    return null;
  }

  return { score };
}

export function createActionRegistry(actions: VoiceAction[] = []): VoiceActionRegistry {
  const registry = new Map<string, VoiceAction>();

  for (const action of actions) {
    registry.set(action.id, action);
  }

  return {
    register(action) {
      registry.set(action.id, action);
      return () => {
        if (registry.get(action.id) === action) {
          registry.delete(action.id);
        }
      };
    },
    unregister(actionId) {
      registry.delete(actionId);
    },
    get(actionId) {
      return registry.get(actionId);
    },
    list() {
      return [...registry.values()];
    },
    resolve(input, options = {}) {
      const limit = options.limit ?? 5;
      const resolved: ResolvedVoiceAction[] = [];

      for (const action of registry.values()) {
        const matched = scoreAction(action, input);
        if (!matched) {
          continue;
        }

        resolved.push({
          action,
          score: matched.score,
          params: matched.params
        });
      }

      return resolved.sort((left, right) => right.score - left.score).slice(0, limit);
    }
  };
}
