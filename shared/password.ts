import { createHmac, pbkdf2Sync, randomBytes } from "node:crypto";

// Local databases use the original format. Production uses a Worker-only
// pepper after PBKDF2 because Workers limit each derivation to 100k iterations.
export function passwordHash(
  password: string,
  pepper?: string,
  salt = randomBytes(16).toString("hex"),
) {
  if (pepper === undefined) {
    return (
      salt +
      "." +
      pbkdf2Sync(password, salt, 600000, 32, "sha256").toString("hex")
    );
  }
  if (!/^[0-9a-f]{64}$/.test(pepper))
    throw new Error("Invalid password pepper");
  const derived = pbkdf2Sync(password, salt, 100000, 32, "sha256");
  const mac = createHmac("sha256", Buffer.from(pepper, "hex"))
    .update(derived)
    .digest("hex");
  return salt + ".v2." + mac;
}
