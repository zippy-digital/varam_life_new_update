require("dotenv").config();

const readline = require("node:readline/promises");
const bcrypt = require("bcryptjs");
const { pool, initializeDatabase } = require("./db");

async function readHidden(prompt) {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== "function") {
    throw new Error("Run this command in an interactive terminal so the password can be entered privately.");
  }
  process.stdout.write(prompt);
  input.setRawMode(true);
  input.resume();
  return new Promise((resolve, reject) => {
    let value = "";
    const handleData = (chunk) => {
      for (const character of chunk.toString()) {
        if (character === "\u0003") {
          input.setRawMode(false);
          input.off("data", handleData);
          reject(new Error("Admin setup cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          input.setRawMode(false);
          input.off("data", handleData);
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (character === "\u007f" || character === "\b") {
          value = value.slice(0, -1);
        } else {
          value += character;
        }
      }
    };
    input.on("data", handleData);
  });
}

async function main() {
  const readlineInterface = readline.createInterface({ input: process.stdin, output: process.stdout });
  const email = (await readlineInterface.question("Admin email: ")).trim().toLowerCase();
  readlineInterface.close();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
  const password = await readHidden("Admin password (minimum 12 characters): ");
  if (password.length < 12) throw new Error("Choose a password with at least 12 characters.");

  await initializeDatabase();
  const hash = await bcrypt.hash(password, 12);
  await pool.query(
    "INSERT INTO admins (email, password_hash) VALUES ($1, $2) ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash",
    [email, hash],
  );
  console.log(`Admin account ready for ${email}.`);
}

main()
  .catch((error) => {
    console.error(error.message || "Could not create the admin account.");
    process.exitCode = 1;
  })
  .finally(() => pool.end());
