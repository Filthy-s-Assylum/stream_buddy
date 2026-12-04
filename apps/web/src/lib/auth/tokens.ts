import jwt, { type SignOptions, type VerifyOptions } from "jsonwebtoken"

const JWT_SECRET = process.env.JWT_SECRET || "flametv-dev-secret-change-me"
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d"

export interface TokenPayload {
  userId: string
  email?: string
  role?: string
}

export function signToken(payload: TokenPayload, options?: SignOptions): string {
  return jwt.sign(
    payload,
    JWT_SECRET as string,
    { expiresIn: JWT_EXPIRES_IN, ...options } as any
  )
}

export function verifyToken<T = TokenPayload>(
  token: string,
  options?: VerifyOptions
): T | null {
  try {
    return jwt.verify(token, JWT_SECRET, options) as T
  } catch {
    return null
  }
}

export function decodeToken(token: string): TokenPayload | null {
  try {
    return jwt.decode(token) as TokenPayload
  } catch {
    return null
  }
}

export { JWT_SECRET }
