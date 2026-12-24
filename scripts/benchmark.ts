import { evaluate } from "../src/server/lab";
evaluate(false, process.argv[2])
  .then((rows) => {
    const failed = rows.filter((r) => !r.pass);
    console.table(failed);
    console.log({
      passed: rows.length - failed.length,
      total: rows.length,
      simulatedSilence: rows.filter((r) => r.expected === "no_reply").length,
    });
    if (failed.length) process.exitCode = 1;
  })
  .catch(() => {
    console.error("Check the path and format of the private sample JSONL.");
    process.exitCode = 1;
  });
