const REGISTRY_BASE_URL = "https://ui.elevenlabs.io/r";

function createComponent(slug, title) {
  return {
    slug,
    title,
    registryUrl: `${REGISTRY_BASE_URL}/${slug}.json`
  };
}

export const ELEVENLABS_UI_COMPONENTS = Object.freeze([
  createComponent("audio-player", "Audio Player"),
  createComponent("bar-visualizer", "Bar Visualizer"),
  createComponent("conversation", "Conversation"),
  createComponent("conversation-bar", "Conversation Bar"),
  createComponent("live-waveform", "Live Waveform"),
  createComponent("matrix", "Matrix"),
  createComponent("message", "Message"),
  createComponent("mic-selector", "Mic Selector"),
  createComponent("orb", "Orb"),
  createComponent("response", "Response"),
  createComponent("scrub-bar", "Scrub Bar"),
  createComponent("shimmering-text", "Shimmering Text"),
  createComponent("speech-input", "Speech Input"),
  createComponent("transcript-viewer", "Transcript Viewer"),
  createComponent("voice-button", "Voice Button"),
  createComponent("voice-picker", "Voice Picker"),
  createComponent("waveform", "Waveform")
]);

export function getElevenLabsUiComponent(slug) {
  return ELEVENLABS_UI_COMPONENTS.find((component) => component.slug === slug);
}

export function resolveElevenLabsUiComponents(requestedComponents) {
  if (!requestedComponents?.length) {
    throw new Error(
      "Provide at least one ElevenLabs UI component slug or use \"all\"."
    );
  }

  const resolved = [];
  const seen = new Set();

  for (const requested of requestedComponents) {
    if (requested === "all") {
      for (const component of ELEVENLABS_UI_COMPONENTS) {
        if (!seen.has(component.slug)) {
          resolved.push(component);
          seen.add(component.slug);
        }
      }
      continue;
    }

    const component = getElevenLabsUiComponent(requested);
    if (!component) {
      throw new Error(`Unknown ElevenLabs UI component "${requested}".`);
    }

    if (!seen.has(component.slug)) {
      resolved.push(component);
      seen.add(component.slug);
    }
  }

  return resolved;
}

export function buildElevenLabsUiInstallCommand(
  component,
  installer = "elevenlabs"
) {
  if (installer === "shadcn") {
    return `npx shadcn@latest add ${component.registryUrl}`;
  }

  if (installer === "elevenlabs") {
    return `npx @elevenlabs/cli@latest components add ${component.slug}`;
  }

  throw new Error(
    `Unsupported installer "${installer}". Expected "elevenlabs" or "shadcn".`
  );
}

export function createElevenLabsUiInstallPlan({
  components,
  installer = "elevenlabs"
}) {
  const resolvedComponents = resolveElevenLabsUiComponents(components);

  return {
    installer,
    components: resolvedComponents,
    commands: resolvedComponents.map((component) =>
      buildElevenLabsUiInstallCommand(component, installer)
    )
  };
}
