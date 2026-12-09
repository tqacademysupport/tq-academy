import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { Prisma, PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const DEFAULT_UI_SETTINGS: ReadonlyArray<{ key: string; value: string }> = [
  { key: 'ui_logo', value: '/tq-academy-header.svg' },
  { key: 'ui_favicon', value: '/favicon.ico' },
]

const WEAK_PASSWORDS = new Set([
  'admin',
  'admin123',
  'admin1234',
  'admin12345',
  'admin123456',
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password123',
  'qwerty123',
  'tqmedia123',
  'tqacademy123',
])

function isAcceptableAdminPassword(password: string): boolean {
  if (password.length < 8) return false
  if (WEAK_PASSWORDS.has(password.toLowerCase())) return false

  const classes = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /\d/.test(password),
    /[^a-zA-Z0-9]/.test(password),
  ].filter(Boolean).length

  return classes >= 2
}

async function seedUiSettings() {
  const inserted: string[] = []
  const skipped: string[] = []

  for (const setting of DEFAULT_UI_SETTINGS) {
    const existing = await prisma.setting.findUnique({
      where: { key: setting.key },
      select: { key: true },
    })

    if (existing) {
      skipped.push(setting.key)
      continue
    }

    await prisma.setting.upsert({
      where: { key: setting.key },
      update: {},
      create: {
        key: setting.key,
        value: setting.value,
      },
    })
    inserted.push(setting.key)
  }

  return { inserted, skipped }
}

type AdminSeedResult = {
  email: string
  status:
    | 'created'
    | 'skipped_existing'
    | 'skipped_missing_env_password'
    | 'skipped_weak_password'
}

async function seedInitialAdmin(): Promise<AdminSeedResult> {
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@tqmedia.com').trim()
  const adminName = (process.env.ADMIN_NAME || 'Admin TQ ACADEMY').trim()
  const initialPassword = process.env.ADMIN_INITIAL_PASSWORD?.trim()

  const existing = await prisma.user.findUnique({
    where: { email: adminEmail },
    select: { id: true },
  })

  if (existing) {
    return { email: adminEmail, status: 'skipped_existing' }
  }

  if (!initialPassword) {
    console.warn(
      'ℹ️ Bỏ qua tạo tài khoản admin: chưa cấu hình ADMIN_INITIAL_PASSWORD trong biến môi trường.',
    )
    return { email: adminEmail, status: 'skipped_missing_env_password' }
  }

  if (!isAcceptableAdminPassword(initialPassword)) {
    console.warn(
      '⚠️ Bỏ qua tạo tài khoản admin: ADMIN_INITIAL_PASSWORD chưa đủ mạnh (cần >= 8 ký tự, ít nhất 2 nhóm ký tự và không thuộc mật khẩu phổ biến).',
    )
    return { email: adminEmail, status: 'skipped_weak_password' }
  }

  const hashedPassword = await bcrypt.hash(initialPassword, 12)

  try {
    await prisma.user.create({
      data: {
        name: adminName,
        email: adminEmail,
        password: hashedPassword,
        role: 'ADMIN',
        balance: 0,
        isEmailVerified: true,
      },
    })
    return { email: adminEmail, status: 'created' }
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      return { email: adminEmail, status: 'skipped_existing' }
    }
    throw error
  }
}

async function main() {
  const uiSettings = await seedUiSettings()
  const admin = await seedInitialAdmin()

  console.log(
    JSON.stringify(
      {
        uiSettings,
        admin,
      },
      null,
      2,
    ),
  )
}

main()
  .catch((error) => {
    console.error('❌ Production seed thất bại:', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
