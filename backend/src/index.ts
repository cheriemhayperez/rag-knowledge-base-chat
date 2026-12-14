import "dotenv/config";
import { createApp } from "./app.js";
import {
  assertBackendSecretsPresent,
  getNodeEnv,
  getPort,
} from "./config/env.js";
import { formatTimestamp } from "./utils/logger.js";

assertBackendSecretsPresent();

const port = getPort();
const environment = getNodeEnv();
const serverUrl = `http://localhost:${port}`;
const app = createApp();

app.listen(port, () => {
  console.log("");
  console.log("========================================");
  console.log(" KnowledgeBaseChat Backend");
  console.log(` ${formatTimestamp()} Startup`);
  console.log(` Environment: ${environment}`);
  console.log(` Server URL:  ${serverUrl}`);
  console.log(" Status:      running");
  console.log("========================================");
  console.log("");
});
