// Usage: node test-lobby.js TOKEN_A TOKEN_B
// TOKEN_A and TOKEN_B must come from two DIFFERENT accounts.
import { io } from "socket.io-client";

const [tokenA, tokenB] = process.argv.slice(2);
if (!tokenA || !tokenB) {
  console.log("Usage: node test-lobby.js TOKEN_A TOKEN_B");
  process.exit(1);
}

const URL = "http://localhost:3000";
let failed = 0;

function check(name, condition, extra = "") {
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}${extra ? "  -> " + extra : ""}`);
  if (!condition) failed++;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function connect(token, label) {
  return new Promise((resolve, reject) => {
    const socket = io(URL, { auth: { token } });
    socket.updates = [];
    socket.on("lobby:updated", (lobby) => socket.updates.push(lobby));
    socket.on("connect", () => resolve(socket));
    socket.on("connect_error", (e) => reject(new Error(`${label} rejected: ${e.message}`)));
  });
}

const call = (socket, event, ...args) =>
  new Promise((resolve) => socket.emit(event, ...args, resolve));

try {
  const a = await connect(tokenA, "Player A");
  const b = await connect(tokenB, "Player B");
  check("both players connect with valid tokens", true);

  // 1. Create
  const created = await call(a, "lobby:create");
  const code = created.lobby?.code;
  check("A creates a lobby", created.ok && code?.length === 6, `code ${code}`);
  check("A is the only member and the host", created.lobby?.members.length === 1 && created.lobby.members[0].isHost);

  // 2. Join
  const joined = await call(b, "lobby:join", code.toLowerCase());
  await wait(200);
  check("B joins with the code (lowercase works too)", joined.ok && joined.lobby.members.length === 2);
  check("A receives a lobby:updated with 2 members", a.updates.at(-1)?.members.length === 2);

  // 3. Bad code
  const bad = await call(b, "lobby:join", "ZZZZZZ");
  check("joining a code that doesn't exist fails", !bad.ok, bad.error);

  // 4. B leaves
  await call(b, "lobby:leave");
  await wait(200);
  check("A sees B leave (1 member left)", a.updates.at(-1)?.members.length === 1);
  check("A is still host", a.updates.at(-1)?.members[0].isHost === true);

  // 5. B rejoins, then host A leaves
  const rejoin = await call(b, "lobby:join", code);
  check("B can rejoin", rejoin.ok);
  await call(a, "lobby:leave");
  await wait(200);
  check("host leaves: B becomes host", b.updates.at(-1)?.members.length === 1 && b.updates.at(-1)?.members[0].isHost);

  // 6. Last player leaves, lobby closes
  await call(b, "lobby:leave");
  const gone = await call(a, "lobby:join", code);
  check("lobby closes when everyone leaves", !gone.ok, gone.error);

  a.close();
  b.close();
} catch (err) {
  console.log("ERROR:", err.message);
  failed++;
}

console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} check(s) failed.`);
process.exit(failed === 0 ? 0 : 1);