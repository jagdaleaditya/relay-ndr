import { cleanup } from "../src/server/security";
import { db } from "../src/server/store";
cleanup()
  .then(() => console.log("Retention sweep complete"))
  .catch(() => {
    console.error("Check PostgreSQL and migrations.");
    process.exitCode = 1;
  })
  .finally(() => db().end());
