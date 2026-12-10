import dotenv from "dotenv";

dotenv.config();

function requiredSecret(): string {
  const value = process.env.JWT_SECRET;
  if (!value) {
    throw new Error(
      "JWT_SECRET is not set. Define it in server/.env or the environment."
    );
  }
  return value;
}

export const JWT_SECRET = requiredSecret();
