const mockUrl = new URL("./google-genai.mjs", import.meta.url).href;

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "@google/genai") {
    return {
      shortCircuit: true,
      url: mockUrl,
    };
  }
  return nextResolve(specifier, context);
}
