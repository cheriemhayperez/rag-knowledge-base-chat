import "./env.js";
import { createTestApp } from "./auth.js";

const port = Number(process.env.PORT) || 4010;
const app = createTestApp();

app.listen(port, "127.0.0.1", () => {
  console.log(`test-server-ready:${port}`);
});
