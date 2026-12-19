import dotenv from "dotenv";
dotenv.config(); // MUST be first so process.env is populated before any other imports

import { validateSecurityEnv } from "./config/security";
import app from "./app";

validateSecurityEnv();

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
