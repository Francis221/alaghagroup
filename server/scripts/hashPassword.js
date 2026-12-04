import bcrypt from "bcryptjs";

const password = process.argv.slice(2).join(" ");
if (!password) {
  console.error('Usage: npm run hash-password -- "YourStrongPassword"');
  process.exit(1);
}

const hash = bcrypt.hashSync(password, 12);
console.log("\nGenerated bcrypt hash for ADMIN_PASSWORD_HASH:\n");
console.log(hash);
console.log("");
