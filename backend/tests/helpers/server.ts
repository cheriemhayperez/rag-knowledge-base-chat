import "./env.js";
import { createApp } from "../../src/app.js";

const port = Number(process.env.PORT) || 4010;
const app = createApp();

app.listen(port, "127.0.0.1", () => {
  console.log(`test-server-ready:${port}`);
});
