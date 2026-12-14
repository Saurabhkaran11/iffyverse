// Removes the demo network and nothing else: only the fixed-id demo accounts are deleted,
// and the database removes what they own (posts, messages, projects, notifications...) with them.
//   npm run demo:cleanup -- --yes
import { connect, demoCounts, demoUserIds } from "./lib.mjs";

const sql = connect();
console.log("Demo records present:");
console.table(await demoCounts(sql));
if (!process.argv.includes("--yes")) {
  console.log("Nothing deleted. Run again with --yes to delete these records.");
} else {
  const before = Number((await sql`select count(*) n from users where id <> all(${demoUserIds()})`)[0].n);
  const gone = await sql`delete from users where id = any(${demoUserIds()}) returning id`;
  const after = Number((await sql`select count(*) n from users where id <> all(${demoUserIds()})`)[0].n);
  console.log(`Deleted ${gone.length} demo accounts and everything they owned. Other accounts: ${before} before, ${after} after.`);
}
await sql.end();
