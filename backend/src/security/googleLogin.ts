import type { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import jwt from 'jsonwebtoken'
import { OAuth2Client } from 'google-auth-library'
import xss from 'xss'

export type GoogleProfile = { email?: string; email_verified?: boolean; name?: string }
export type GoogleVerifier = (credential: string, clientId: string) => Promise<GoogleProfile | undefined>

type User = NonNullable<Awaited<ReturnType<PrismaClient['user']['findUnique']>>>

export type GoogleLoginDeps = {
  prisma: PrismaClient
  jwtSecret: string
  getClientId: () => string
  verify?: GoogleVerifier
  /** Side effects shared with password registration (caches, referral reward, notification). */
  onUserCreated: (user: User, ip: string) => Promise<void>
}

export type GoogleLoginRequest = { credential?: unknown; ref?: unknown; ip: string; device: string }
export type GoogleLoginResult = { status: number; body: Record<string, unknown> }

const oauthClient = new OAuth2Client()

// verifyIdToken checks the signature, audience, issuer and expiry.
const verifyWithGoogle: GoogleVerifier = async (credential, clientId) => {
  const ticket = await oauthClient.verifyIdToken({ idToken: credential, audience: clientId })
  return ticket.getPayload()
}

const fail = (status: number, error: string): GoogleLoginResult => ({ status, body: { error } })
const unusablePassword = () => bcrypt.hash(crypto.randomBytes(48).toString('hex'), 10)

export const createGoogleLogin = (deps: GoogleLoginDeps) => {
  const { prisma, jwtSecret } = deps
  const verify = deps.verify ?? verifyWithGoogle

  // Registration keeps the email as typed, while Google usually sends lowercase.
  const findAccounts = async (email: string): Promise<User[]> => {
    const rows = await prisma.$queryRaw<{ id: string }[]>`SELECT "id" FROM "User" WHERE lower("email") = ${email.toLowerCase()} ORDER BY "createdAt" ASC`
    const users = await Promise.all(rows.map(row => prisma.user.findUnique({ where: { id: row.id } })))
    return users.filter((user): user is User => user !== null)
  }

  const isAdmin = async (user: User) =>
    user.role === 'ADMIN' ||
    Boolean(await prisma.userRole.findFirst({ where: { userId: user.id, role: { code: 'ADMIN' } } }))

  return async (input: GoogleLoginRequest): Promise<GoogleLoginResult> => {
    const clientId = deps.getClientId()
    if (!clientId) return fail(503, 'Đăng nhập Google chưa được cấu hình.')

    const { credential, ref, ip, device } = input
    if (typeof credential !== 'string' || !credential) return fail(400, 'Thiếu thông tin đăng nhập Google')

    let profile: GoogleProfile | undefined
    try {
      profile = await verify(credential, clientId)
    } catch (error) {
      console.warn('Google token rejected:', error instanceof Error ? error.message.split(':')[0] : 'unknown error')
      return fail(401, 'Phiên đăng nhập Google không hợp lệ hoặc đã hết hạn')
    }
    const email = profile?.email?.trim()
    if (!profile || !email || profile.email_verified !== true) {
      return fail(401, 'Email Google chưa được xác thực')
    }

    const matches = await findAccounts(email)
    for (const match of matches) {
      if (await isAdmin(match)) return fail(403, 'Tài khoản quản trị không được đăng nhập bằng Google. Vui lòng dùng mật khẩu.')
    }

    let user: User | undefined =
      matches.find(match => match.email === email) ??
      matches.find(match => match.isEmailVerified) ??
      matches[0]

    if (!user) {
      const referrer = typeof ref === 'string' && ref
        ? await prisma.user.findUnique({ where: { referralCode: ref } })
        : null
      const lowerEmail = email.toLowerCase()
      try {
        user = await prisma.user.create({
          data: {
            name: xss(profile.name?.trim() || lowerEmail.split('@')[0]),
            email: lowerEmail,
            password: await unusablePassword(),
            role: 'GUEST',
            isEmailVerified: true,
            ...(referrer ? { referredById: referrer.id } : {}),
          },
        })
      } catch (error) {
        // Two sign-ins for the same new email at once: the other one created it.
        if ((error as { code?: string }).code !== 'P2002') throw error
        return fail(409, 'Tài khoản vừa được tạo, vui lòng đăng nhập lại.')
      }
      await deps.onUserCreated(user, ip)
    } else if (!user.isEmailVerified) {
      // Whoever registered this address never proved ownership, so nothing they set may keep working.
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          password: await unusablePassword(),
          isEmailVerified: true,
          emailVerificationCode: null,
          passwordResetToken: null,
          passwordResetExpires: null,
          isTwoFactorEnabled: false,
          twoFactorSecret: null,
        },
      })
    }

    await prisma.loginLog.create({ data: { userId: user.id, ip, device } })

    if (user.isTwoFactorEnabled) {
      const tempToken = jwt.sign({ id: user.id, pending2FA: true }, jwtSecret, { expiresIn: '5m' })
      return { status: 200, body: { success: true, require2FA: true, tempToken } }
    }

    const token = jwt.sign({ id: user.id, role: user.role }, jwtSecret, { expiresIn: '7d' })
    return {
      status: 200,
      body: { success: true, token, user: { id: user.id, name: user.name, email: user.email, role: user.role, balance: user.balance } },
    }
  }
}
