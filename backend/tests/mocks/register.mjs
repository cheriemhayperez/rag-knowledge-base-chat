// Hooks @google/genai → google-genai.mjs (via loader.mjs). Load with NODE_OPTIONS --import.
import { register } from "node:module";

register(new URL("./loader.mjs", import.meta.url));
