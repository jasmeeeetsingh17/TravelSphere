/** Gives an existing account admin access:  npm run admin -- someone@example.com */
import { eq } from "drizzle-orm";
import { db } from "../app/db/client.server";
import { users } from "../app/db/schema";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
    console.error("Usage: npm run admin -- someone@example.com");
    process.exit(1);
}
const [user] = await db.update(users).set({ role: "admin" }).where(eq(users.email, email)).returning({ name: users.name });
console.log(user ? `${user.name} is now an admin.` : `No account uses ${email}. Register on the website first, then run this again.`);
process.exit(user ? 0 : 1);
