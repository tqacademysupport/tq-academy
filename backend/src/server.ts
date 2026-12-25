import { ensureStudentProfile, generateUniqueSixDigitStudentCode, normalizeLegacyUuidStudentCode } from './studentProfile.js';
import dotenv from 'dotenv'
dotenv.config()

import express from 'express'
import type { Request, Response, NextFunction } from 'express'
import cors from 'cors'
import { corsOriginGuard } from './security/corsOriginGuard.js';
import { registerPreviewDbAttestation } from './routes/previewDbAttestation.js';
import { Prisma, PrismaClient } from '@prisma/client'
import Groq from 'groq-sdk'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { OTP } from 'otplib'
import qrcode from 'qrcode'
import nodemailer from 'nodemailer'
import TelegramBot from 'node-telegram-bot-api'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import xss from 'xss'
import crypto from 'crypto'
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { AI_URL_CONTEXT } from './utils/aiContextUrls.js';
import { matchesSearch } from './utils/searchText.js';
import {
  buildTqAcademyEmailHtml,
  escapeHtml,
  formatTextParagraphs,
  getLmsSiteOrigin,
  getPublicSiteOrigin,
} from './utils/emailTemplate.js';
import { isPendingEmailTokenClaims, isSessionTokenClaims } from './security/authClaims.js';
import { createGoogleLogin } from './security/googleLogin.js';
import { clearSessionCookie, extractSessionToken, setSessionCookie } from './security/sessionCookie.js';
import { effectiveRole, isRetiredRole } from './security/roles.js';
import { registerLms3RubricRoutes } from './routes/lms3RubricRoutes.js';
import { isAttemptReleased, registerLms3AssessmentRoutes } from './routes/lms3AssessmentRoutes.js';
import { evaluateCourseCompletion, registerLms3AnalyticsAndCompletionRoutes, setLegacyCompletion } from './routes/lms3AnalyticsAndCompletionRoutes.js';
import { registerLms3AiRoutes } from './routes/lms3AiRoutes.js';
import type { Lms3Deps } from './routes/lms3Deps.js';
import { buildLearnerBlocksView, omitBuilderColumns, registerLms32LessonBuilderRoutes } from './routes/lms32LessonBuilderRoutes.js';
import { registerLms32TeachingCockpitRoutes } from './routes/lms32TeachingCockpitRoutes.js';
import { registerLms33QuestionBankRoutes } from './routes/lms33QuestionBankRoutes.js';
import { registerLms33ExamStudioRoutes } from './routes/lms33ExamStudioRoutes.js';
import { registerLms33CompetencyRoutes } from './routes/lms33CompetencyRoutes.js';
import { registerLms33PracticeRoutes } from './routes/lms33PracticeRoutes.js';
import { registerLms33ExamRoomRoutes } from './routes/lms33ExamRoomRoutes.js';
import { mergeWatchedRanges, parseChapters, parseSubtitles, registerLms32LearningRoomRoutes, shapeProgress, COMPLETION_WATCH_RATIO, MIN_PLAYBACK_RATE, MAX_PLAYBACK_RATE } from './routes/lms32LearningRoomRoutes.js';
import { getQueryString, pageResponse, parsePagination, parseSort } from './http/queryOptions.js';
import {
  createPayosPaymentLink,
  getPayosPaymentStatus,
  isPayosConfigured,
  verifyPayosSignature,
} from './payments/payos.js';
import {
  buildSepayQrUrl,
  buildSepayTransferContent,
  findSepayTransactionForOrder,
  getAdminSepayStatus,
  getPublicSepayPaymentInfo,
  getSepayConfig,
  isSepayApiConfigReady,
  isSepayConfigReady,
  normalizeSepayPrefix,
  parseSepayWebhookPayload,
  SEPAY_SECRET_SETTING_KEYS,
  SEPAY_SETTING_KEYS,
  verifySepayWebhookAuth,
  type SepayConfig,
  type SepayDbOverrides,
} from './payments/sepay.js';

const otp = new OTP()

const resendApiKey = process.env.RESEND_API_KEY?.trim() || ''
const resendFromEmail = process.env.RESEND_FROM_EMAIL?.trim() || ''
const smtpHost = process.env.SMTP_HOST?.trim() || ''
const parsedSmtpPort = Number.parseInt(process.env.SMTP_PORT?.trim() || '', 10)
const smtpPort = Number.isInteger(parsedSmtpPort) && parsedSmtpPort > 0 ? parsedSmtpPort : 587
const smtpSecure = process.env.SMTP_SECURE?.trim()
  ? process.env.SMTP_SECURE.trim().toLowerCase() === 'true'
  : smtpPort === 465
const smtpEmail = process.env.SMTP_EMAIL?.trim() || resendFromEmail || ''
const smtpUser = process.env.SMTP_USER?.trim() || smtpEmail
const smtpPassword = smtpHost
  ? (process.env.SMTP_PASSWORD?.trim() || '')
  : (process.env.SMTP_PASSWORD?.replace(/\s/g, '') || '')
const isSmtpConfigured = () => Boolean(resendApiKey || (smtpEmail && smtpUser && smtpPassword))

const smtpTransporter = nodemailer.createTransport(
  smtpHost
    ? {
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        auth: { user: smtpUser, pass: smtpPassword },
      }
    : {
        service: 'gmail',
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        auth: { user: smtpUser, pass: smtpPassword },
      }
)

function resolveResendFrom(from: unknown): string {
  const defaultAddr = resendFromEmail || 'onboarding@resend.dev'
  if (from && typeof from === 'object' && 'address' in from) {
    const obj = from as { name?: string; address?: string }
    const addr = resendFromEmail || obj.address?.trim() || defaultAddr
    return obj.name ? `${obj.name} <${addr}>` : addr
  }
  if (typeof from === 'string' && from.trim()) {
    const nameMatch = from.match(/^"?([^"<]+)"?\s*</)
    const displayName = nameMatch?.[1]?.trim()
    if (resendFromEmail) {
      return displayName ? `${displayName} <${resendFromEmail}>` : resendFromEmail
    }
    return from.trim()
  }
  return `TQ ACADEMY <${defaultAddr}>`
}

const transporter = {
  async sendMail(mailOptions: nodemailer.SendMailOptions) {
    if (!resendApiKey) {
      return smtpTransporter.sendMail(mailOptions)
    }
    const toList = Array.isArray(mailOptions.to)
      ? mailOptions.to.map(String)
      : mailOptions.to
        ? [String(mailOptions.to)]
        : []
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: resolveResendFrom(mailOptions.from),
        to: toList,
        subject: String(mailOptions.subject || ''),
        html: typeof mailOptions.html === 'string' ? mailOptions.html : undefined,
        text: typeof mailOptions.text === 'string' ? mailOptions.text : undefined,
      }),
      signal: AbortSignal.timeout(15000),
    })
    if (!res.ok) {
      const bodyText = await res.text().catch(() => '')
      const err = new Error(`Resend API error ${res.status}: ${bodyText}`) as Error & { code?: string }
      err.code = `RESEND_${res.status}`
      throw err
    }
    return res.json()
  },
}

const globalForPrisma = globalThis as typeof globalThis & { __tqPrisma?: PrismaClient };
const prisma = globalForPrisma.__tqPrisma ??= new PrismaClient();

// The generated PostgreSQL client exposes QueryMode. SQLite uses its default matching.
const searchContains = (value: string) => 'QueryMode' in Prisma
  ? { contains: value, mode: 'insensitive' as const }
  : { contains: value };

const PUBLIC_CDN_CACHE_CONTROL = 'public, s-maxage=60, stale-while-revalidate=300';
const PUBLIC_MEMORY_CACHE_TTL_MS = 30_000;
const SCALE_CACHE_TTL_MS = 20_000;
const PUBLIC_MEMORY_CACHE_MAX_ENTRIES = 200;

interface MemoryCacheEntry<T> {
  value: T;
  expiresAt: number;
}

function createTtlCache<T>(ttlMs = PUBLIC_MEMORY_CACHE_TTL_MS, maxEntries = PUBLIC_MEMORY_CACHE_MAX_ENTRIES) {
  const store = new Map<string, MemoryCacheEntry<T>>();
  let generation = 0;
  return {
    get(key: string): { hit: true; value: T } | { hit: false } {
      const entry = store.get(key);
      if (!entry) return { hit: false };
      if (Date.now() > entry.expiresAt) {
        store.delete(key);
        return { hit: false };
      }
      return { hit: true, value: entry.value };
    },
    set(key: string, value: T): void {
      if (store.size >= maxEntries && !store.has(key)) {
        const oldestKey = store.keys().next().value;
        if (oldestKey !== undefined) store.delete(oldestKey);
      }
      store.set(key, { value, expiresAt: Date.now() + ttlMs });
    },
    delete(key: string): void {
      store.delete(key);
    },
    async getOrLoad(key: string, load: () => Promise<T>): Promise<T> {
      const cached = this.get(key);
      if (cached.hit) return cached.value;

      const currentGeneration = generation;
      const value = await load();
      // A query started before a write must not repopulate the cleared cache.
      if (currentGeneration === generation) this.set(key, value);
      return value;
    },
    clear(): void {
      generation += 1;
      store.clear();
    },
  };
}

const publicSettingsCache = createTtlCache<Record<string, unknown>>();
const publicCoursesCache = createTtlCache<unknown>();
const publicDocumentsCache = createTtlCache<unknown>();
const publicPagesCache = createTtlCache<{ found: true; page: unknown } | { found: false }>();

const adminStatsCache = createTtlCache<unknown>(SCALE_CACHE_TTL_MS, 1);
const notificationsCache = createTtlCache<unknown>(SCALE_CACHE_TTL_MS);
const academicStudentsCache = createTtlCache<unknown>(SCALE_CACHE_TTL_MS);
const publicPostsCache = createTtlCache<unknown>(SCALE_CACHE_TTL_MS);

function invalidateAdminStatsCache(): void {
  adminStatsCache.clear();
}

// Affiliate is off unless the admin has explicitly stored affiliate_enabled = 'true'.
function isAffiliateEnabled(value: string | null | undefined): boolean {
  return value === 'true';
}

function parseLimit(value: unknown,defaultLimit: number, maxLimit: number): number {
  const raw = getQueryString(value);
  if (!/^\d+$/.test(raw)) return defaultLimit;

  const limit = Number(raw);
  return Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, maxLimit) : defaultLimit;
}

let bot: TelegramBot | null = null;
let currentBotToken = '';

export async function initTelegramBot() {
  try {
    const settings = await prisma.setting.findMany({
      where: { key: { in: ['telegram_bot_token'] } }
    });
    const token = settings.find((s: any) => s.key === 'telegram_bot_token')?.value || process.env.TELEGRAM_BOT_TOKEN;
    
    if (token && token !== currentBotToken) {
      if (bot) {
        bot.stopPolling();
      }
      bot = new TelegramBot(token, { polling: true });
      currentBotToken = token;

      console.log('✅ Telegram Bot Polling Started');
    }
  } catch (err) {
    console.error('Failed to init Telegram bot:', err);
  }
}

async function sendTelegramNotification(message: string, inlineKeyboard?: any) {
  try {
    const settings = await prisma.setting.findMany({
      where: { key: { in: ['telegram_bot_token', 'telegram_chat_id'] } }
    });
    const sMap = settings.reduce((acc: any, s: any) => ({...acc, [s.key]: s.value}), {});
    const token = sMap['telegram_bot_token'] || process.env.TELEGRAM_BOT_TOKEN;
    const chatId = sMap['telegram_chat_id'] || process.env.TELEGRAM_CHAT_ID;
    
    if (!token || !chatId) return;
    
    const safeMessage = message
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/&lt;b&gt;/g, '<b>')
      .replace(/&lt;\/b&gt;/g, '</b>');
      
    if (bot && currentBotToken === token) {
       await bot.sendMessage(chatId, safeMessage, {
         parse_mode: 'HTML',
         reply_markup: inlineKeyboard ? { inline_keyboard: inlineKeyboard } : undefined
       });
       return;
    }
    
    const body: any = {
      chat_id: chatId,
      text: safeMessage,
      parse_mode: 'HTML'
    };
    if (inlineKeyboard) {
      body.reply_markup = { inline_keyboard: inlineKeyboard };
    }

    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    
    if (!res.ok) {
      const errText = await res.text();
      console.error('Telegram API error:', errText);
    }
  } catch (err) {
    console.error('Telegram notification error:', err);
  }
}

const IS_PROD = process.env.NODE_ENV === 'production';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://tqacademy.click',
  'https://www.tqacademy.click',
  'https://lms.tqacademy.click',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

const CONFIGURED_SITE_ORIGINS = [
  process.env.STOREFRONT_URL,
  process.env.LMS_URL,
  process.env.LMS_PUBLIC_SITE_URL,
  process.env.PUBLIC_SITE_URL,
  process.env.AUTH_PUBLIC_SITE_URL,
]
  .map((raw) => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return '';
    try {
      return new URL(trimmed).origin;
    } catch {
      return '';
    }
  })
  .filter(Boolean);

const EXTRA_ALLOWED_ORIGINS = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const ALLOWED_ORIGINS = Array.from(
  new Set([...DEFAULT_ALLOWED_ORIGINS, ...CONFIGURED_SITE_ORIGINS, ...EXTRA_ALLOWED_ORIGINS])
);

const isOriginAllowed = (origin?: string | null): boolean => {
  if (!origin) return true; // server-to-server / healthchecks
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  if (process.env.ALLOW_VERCEL_PREVIEWS !== 'false' && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) {
    return true;
  }
  return false;
};

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`Origin ${origin} not allowed by CORS`));
    }
  },
  credentials: true,
};

const app = express()
const httpServer = createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`Socket origin ${origin} not allowed by CORS`));
      }
    },
    methods: ["GET", "POST"],
    credentials: true,
  }
});
(global as any).io = io; // Make io globally accessible

const userRoom = (userId: string) => `user:${userId}`;

// Kết nối không có token (khách) vẫn được chấp nhận nhưng không vào được phòng nào.
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (typeof token === 'string' && token) {
    try {
      const claims = jwt.verify(token, JWT_SECRET);
      if (isSessionTokenClaims(claims)) socket.data.userId = claims.id;
    } catch {}
  }
  next();
});

io.on("connection", (socket) => {
  console.log("New client connected: ", socket.id);
  const userId: string | undefined = socket.data.userId;
  if (userId) socket.join(userRoom(userId));

  socket.on("join", async (room) => {
    if (!userId || room !== 'admin_room') return;
    try {
      // Vai trò đọc từ DB, không tin vai trò ghi trong token.
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
      if (user?.role !== 'ADMIN') return;
      await socket.join(room);
      console.log(`Socket ${socket.id} joined room ${room}`);
    } catch (error) {
      console.error('Socket join failed:', error);
    }
  });

  socket.on("disconnect", () => {
    console.log("Client disconnected: ", socket.id);
  });
});

app.set('trust proxy', 1); // Trust the first proxy (e.g. Cloudflare or Nginx) to fix express-rate-limit error
const PORT = Number(process.env.PORT) || 4000

const resolvedJwtSecret = process.env.JWT_SECRET?.trim();
if (IS_PROD && (!resolvedJwtSecret || resolvedJwtSecret.length < 32)) {
  throw new Error('FATAL: JWT_SECRET must be set to at least 32 characters in production.');
}
const JWT_SECRET = resolvedJwtSecret || crypto.randomBytes(32).toString('hex');
if (!resolvedJwtSecret) {
  console.warn('⚠️ JWT_SECRET not set in .env — using an ephemeral dev secret (tokens reset on restart).');
}

const TURNSTILE_SECRET_KEY = process.env.TURNSTILE_SECRET_KEY || ''

// Healthcheck endpoint for Render / Railway / uptime monitors
app.use(corsOriginGuard(isOriginAllowed));
app.get('/api/health', cors(corsOptions), (_req, res) => {
  res.json({ status: 'ok', env: process.env.NODE_ENV || 'development', timestamp: new Date().toISOString() });
});

// Middleware
app.use(cors(corsOptions))
// LMS 3.3 W1: nhập câu hỏi bằng tệp .xlsx/.csv (base64) cần giới hạn body lớn hơn mặc định 100KB — chỉ áp cho 2 đường dẫn này.
const questionImportJson = express.json({ limit: '12mb' })
const defaultJson = express.json()
app.use((req, res, next) => (/^\/api\/admin\/question-bank\/import\/(preview|commit)$/.test(req.path) ? questionImportJson : defaultJson)(req, res, next))

// --- SECURITY MIDDLEWARES ---

// 1. Helmet: Secure HTTP headers
app.use(helmet())

// 2. Anti-Bot / Anti-Scraping (Simple User-Agent Check)
app.use((req, res, next) => {
  // Payment webhooks (SePay / payOS) originate from server-side HTTP clients (e.g. PHP cURL / Guzzle)
  // and enforce their own cryptographic / API-key verification on the route handler.
  if (req.path === '/api/webhooks/payos' || req.path === '/api/webhooks/sepay') return next()
  const ua = req.headers['user-agent'] || ''
  const blockedBots = ['curl', 'python-requests', 'wget', 'postman', 'insomnia', 'httpie', 'urllib']
  const isBot = blockedBots.some(bot => ua.toLowerCase().includes(bot))
  if (isBot) {
    return res.status(403).json({ error: 'Access denied: Automated bots are not allowed.' })
  }
  next()
})

// 3. XSS Sanitization Middleware
const sanitizeObject = (obj: any) => {
  if (!obj) return
  for (const key in obj) {
    if (typeof obj[key] === 'string') {
      obj[key] = xss(obj[key])
    } else if (typeof obj[key] === 'object' && obj[key] !== null) {
      sanitizeObject(obj[key])
    }
  }
}
app.use((req, res, next) => {
  if (req.path === '/api/webhooks/payos' || req.path === '/api/webhooks/sepay') return next()
  if (req.body) sanitizeObject(req.body)
  if (req.query) sanitizeObject(req.query)
  if (req.params) sanitizeObject(req.params)
  next()
})

// 4. Global Rate Limiting (Anti-DDoS)
const chatLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5, // 5 requests per minute
  skip: (req, res) => res.locals?.userRole === 'ADMIN',
  message: { reply: 'Bạn đã nhắn quá nhanh (Vượt giới hạn chống Spam). Vui lòng chờ 1 phút rồi thử lại nhé!' }
});

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 phút
  max: 1000, // Tối đa 1000 requests / 15 phút
  message: { error: 'Quá nhiều yêu cầu từ IP của bạn, vui lòng thử lại sau 15 phút.' },
  standardHeaders: true,
  legacyHeaders: false,
})
app.use('/api', globalLimiter)

let sepayDbCache: { expiresAt: number; overrides: SepayDbOverrides } | null = null;
const invalidateSepayConfigCache = () => {
  sepayDbCache = null;
};

async function loadEffectiveSepayConfig(): Promise<SepayConfig> {
  const now = Date.now();
  if (!sepayDbCache || sepayDbCache.expiresAt <= now) {
    try {
      const rows = await (prisma as any).setting.findMany({
        where: { key: { in: Object.values(SEPAY_SETTING_KEYS) } },
      });
      const map = new Map<string, string>(
        (rows || []).map((r: { key: string; value: string }) => [r.key, String(r.value ?? '')])
      );
      sepayDbCache = {
        expiresAt: now + 5_000,
        overrides: {
          bankCode: map.get(SEPAY_SETTING_KEYS.bankCode) || '',
          accountNumber: map.get(SEPAY_SETTING_KEYS.accountNumber) || '',
          accountName: map.get(SEPAY_SETTING_KEYS.accountName) || '',
          orderPrefix: map.get(SEPAY_SETTING_KEYS.orderPrefix) || '',
          qrTemplate: map.get(SEPAY_SETTING_KEYS.qrTemplate) || '',
          webhookApiKey: map.get(SEPAY_SETTING_KEYS.webhookApiKey) || '',
          apiToken: map.get(SEPAY_SETTING_KEYS.apiToken) || '',
        },
      };
    } catch {
      return getSepayConfig(process.env);
    }
  }
  return getSepayConfig(process.env, sepayDbCache.overrides);
}

// Công khai: frontend hỏi xem đã bật thanh toán trực tuyến chưa (không bao giờ trả khóa bí mật).
app.get('/api/payments/config', async (_req, res) => {
  const sepayCfg = await loadEffectiveSepayConfig();
  const sepayEnabled = isSepayConfigReady(sepayCfg);
  const payosEnabled = isPayosConfigured();
  const activeProvider = sepayEnabled ? 'SEPAY' : payosEnabled ? 'PAYOS' : 'MANUAL';
  res.json({
    provider: sepayEnabled ? 'sepay' : payosEnabled ? 'payos' : 'sepay',
    enabled: sepayEnabled || payosEnabled,
    activeProvider,
    sepay: {
      enabled: sepayEnabled,
      apiEnabled: isSepayApiConfigReady(sepayCfg),
      bankCode: sepayEnabled ? sepayCfg.bankCode : '',
      accountNumber: sepayEnabled ? sepayCfg.accountNumber : '',
      accountName: sepayEnabled ? sepayCfg.accountName : '',
      orderPrefix: sepayCfg.orderPrefix,
    },
    payos: {
      enabled: payosEnabled,
    },
  });
});

// 5. Auth Rate Limiting (Anti-Brute Force for auth routes)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100, // Tối đa 100 requests / 15 phút cho auth
  message: { error: 'Quá nhiều lần thử. Vui lòng thử lại sau 15 phút.' },
})
app.use('/api/auth', authLimiter)

// Seed Admin User (chỉ tạo khi có ADMIN_INITIAL_PASSWORD trong biến môi trường)
async function seedAdmin() {
  try {
    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@tqacademy.click').trim();
    const initialPassword = process.env.ADMIN_INITIAL_PASSWORD?.trim();
    const existing = await prisma.user.findUnique({ where: { email: adminEmail } })
    if (!existing) {
      if (!initialPassword || initialPassword.length < 8) {
        console.warn('ℹ️ Bỏ qua seedAdmin: chưa cấu hình ADMIN_INITIAL_PASSWORD (>= 8 ký tự) trong biến môi trường.');
        return;
      }
      const hashedPassword = await bcrypt.hash(initialPassword, 12)
      await prisma.user.create({
        data: {
          name: 'Admin TQ Academy',
          email: adminEmail,
          password: hashedPassword,
          role: 'ADMIN',
          isEmailVerified: true
        }
      })
      invalidateAdminStatsCache();
      console.log(`✅ Admin user created: ${adminEmail}`)
    }
  } catch (e) {
    console.log('Seed admin failed, maybe already exists or db locked.')
  }
}
seedAdmin()

// --- AUTH MIDDLEWARE ---
const optionalAuthenticateToken = (req: Request, res: Response, next: NextFunction) => {
  const token = extractSessionToken(req);
  if (!token) return next();

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (!err && isSessionTokenClaims(user)) {
      res.locals.userId = user.id;
      res.locals.userRole = effectiveRole(user.role);
    }
    next();
  });
};

const authenticateToken = (req: Request, res: Response, next: NextFunction) => {
  const token = extractSessionToken(req)
  if (!token) return res.status(401).json({ error: 'Không có quyền truy cập (Missing token)' })

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err || !isSessionTokenClaims(user)) return res.status(403).json({ error: 'Token hết hạn hoặc không hợp lệ' })
    res.locals.userId = user.id
    res.locals.userRole = effectiveRole(user.role)
    next()
  })
}

const authenticatePendingEmailToken = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers['authorization']
  const token = authHeader && authHeader.split(' ')[1]
  if (!token) return res.status(401).json({ error: 'Không có quyền truy cập (Missing token)' })

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err || !isPendingEmailTokenClaims(user)) {
      return res.status(403).json({ error: 'Token xác thực email hết hạn hoặc không hợp lệ' })
    }
    res.locals.userId = user.id
    next()
  })
}

const requireAdminOrInstructor = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await (prisma as any).user.findUnique({ where: { id: res.locals.userId }, select: { role: true } });
    if (user?.role !== 'ADMIN' && user?.role !== 'INSTRUCTOR') return res.status(403).json({ error: 'Chỉ Admin hoặc Giảng viên mới có quyền.' });
    res.locals.userRole = user.role;
    next();
  } catch (e) { res.status(500).json({ error: 'Lỗi xác thực.' }); }
}

const requireAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await (prisma as any).user.findUnique({ where: { id: res.locals.userId }, select: { role: true } });
    if (user?.role !== 'ADMIN') return res.status(403).json({ error: 'Chỉ Admin mới có quyền thực hiện hành động này.' });
    res.locals.userRole = user.role;
    next();
  } catch (e) { res.status(500).json({ error: 'Lỗi xác thực.' }); }
}

registerPreviewDbAttestation(app, { prisma, auth: authenticateToken, admin: requireAdmin });

// Giá hiệu lực của khóa học (model Course không có cột price; originalPrice là giá gốc).
const effectiveCoursePrice = (course: { salePrice: number | null; originalPrice: number }) =>
  Number(course.salePrice ?? course.originalPrice);
// Không còn tự ghi danh: học viên đặt mua (admin duyệt) hoặc được admin cấp quyền.
const orderRequired = { code: 'ORDER_REQUIRED', error: 'Khóa học cần được đặt mua hoặc do quản trị viên cấp quyền.' };

function isEnrollmentStudentRole(role?: string | null): boolean {
  // USER is the legacy student role and the role used by existing student accounts.
  const current = effectiveRole(role);
  return current === 'HOC_VIEN' || current === 'USER';
}

function canReceiveCourseGrant(role?: string | null): boolean {
  const current = effectiveRole(role);
  return current === 'HOC_VIEN' || current === 'USER' || current === 'GUEST';
}

const LMS_ACCESS_REQUIRED = {
  code: 'LMS_ACCESS_REQUIRED',
  error: 'Tài khoản của bạn chưa có khóa học nào. Vui lòng mua khóa học hoặc chờ Ban Đào tạo cấp khóa để vào giao diện Học viên.',
};

async function getUserLmsAccess(userId: string, role?: string | null) {
  const currentRole = effectiveRole(role);
  if (currentRole === 'ADMIN' || currentRole === 'INSTRUCTOR') {
    return { hasLmsAccess: true, enrollmentCount: 0 };
  }
  if (currentRole === 'GUEST') {
    return { hasLmsAccess: false, enrollmentCount: 0 };
  }
  const enrollmentCount = await prisma.enrollment.count({ where: { userId, accessStatus: 'ACTIVE' } });
  return { hasLmsAccess: enrollmentCount > 0, enrollmentCount };
}

function appendEnrollmentHistory(raw: string | null | undefined, entry: Record<string, unknown>): string {
  let history: unknown[] = [];
  try { const parsed = JSON.parse(raw || '[]'); if (Array.isArray(parsed)) history = parsed; } catch { history = []; }
  history.push(entry);
  return JSON.stringify(history.slice(-50));
}

/**
 * Thu hồi MỀM quyền học: chỉ đổi accessStatus của Enrollment/ClassEnrollment sang REVOKED và bỏ gán lớp,
 * giữ nguyên StudentProfile cùng toàn bộ tiến độ, bài nộp, điểm, bài thi, chứng chỉ, đơn hàng để khôi phục khi cấp khóa lại.
 */
async function revokeUserCourseAccess(
  tx: Prisma.TransactionClient,
  userId: string,
  reason = 'ROLE_CHANGED_TO_GUEST',
  actorId?: string,
  onlyCourseId?: string,
) {
  const now = new Date();
  const activeRows = await tx.enrollment.findMany({
    where: { userId, accessStatus: 'ACTIVE', ...(onlyCourseId ? { courseId: onlyCourseId } : {}) },
  });
  for (const e of activeRows) {
    await tx.enrollment.update({
      where: { id: e.id },
      data: {
        accessStatus: 'REVOKED',
        revokedAt: now,
        revokedReason: reason,
        registeredScheduleId: null,
        registeredScheduleIds: '[]',
        history: appendEnrollmentHistory(e.history, {
          time: now.toISOString(),
          action: 'REVOKED',
          reason,
          previousScheduleId: e.registeredScheduleId,
          previousScheduleIds: parseScheduleIds(e),
          by: actorId || null,
        }),
      },
    });
  }
  const classRows = await tx.classEnrollment.updateMany({
    where: onlyCourseId
      ? { studentId: userId, status: 'ACTIVE', enrollmentId: { in: activeRows.map((r) => r.id) } }
      : { studentId: userId, status: 'ACTIVE' },
    data: { status: 'REVOKED' },
  });
  await tx.activityLog.create({
    data: {
      actorId: actorId || null,
      action: 'USER_ACCESS_REVOKED',
      entityType: 'USER',
      entityId: userId,
      metadata: JSON.stringify({ reason, revokedEnrollments: activeRows.length, courseIds: activeRows.map((r) => r.courseId) }),
    },
  });
  return {
    revokedEnrollments: activeRows.length,
    revokedClassEnrollments: classRows.count,
  };
}

/** Kích hoạt lại bản ghi Enrollment đã thu hồi (giữ nguyên toàn bộ lịch sử học tập; không tự khôi phục chỗ lớp cũ để đảm bảo sĩ số maxStudents). */
async function reactivateEnrollment(tx: Prisma.TransactionClient, enrollment: { id: string; history: string }, extra: Prisma.EnrollmentUpdateInput = {}) {
  return tx.enrollment.update({
    where: { id: enrollment.id },
    data: {
      ...extra,
      accessStatus: 'ACTIVE',
      revokedAt: null,
      revokedReason: '',
      history: appendEnrollmentHistory(enrollment.history, { time: new Date().toISOString(), action: 'REACTIVATED' }),
    },
  });
}

/** Sau khi cấp/kích hoạt lại khóa: nâng GUEST → HOC_VIEN và đồng bộ lại mã học viên đã bảo toàn. */
async function promoteGuestAfterGrant(tx: Prisma.TransactionClient, userId: string) {
  const user = await tx.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (user && effectiveRole(user.role) === 'GUEST') {
    await tx.user.update({ where: { id: userId }, data: { role: 'HOC_VIEN' } });
  }
  await ensureStudentProfile(tx, userId);
}

const requireLmsAccess = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = res.locals.userId as string;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!user) return res.status(401).json({ error: 'Phiên đăng nhập không còn hợp lệ.' });
    const access = await getUserLmsAccess(userId, user.role);
    // Practice onboarding may show an empty overview only to a learner never enrolled.
    // Revoked learners and guests remain forbidden, including this endpoint.
    const emptyPracticeOverview = _req.method === 'GET' && _req.path === '/api/practice/overview'
      && !_req.query.courseId && effectiveRole(user.role) === 'HOC_VIEN'
      && await prisma.enrollment.count({ where: { userId } }) === 0;
    if (!access.hasLmsAccess && !emptyPracticeOverview) {
      return res.status(403).json(LMS_ACCESS_REQUIRED);
    }
    res.locals.userRole = effectiveRole(user.role);
    next();
  } catch (err) {
    console.error('LMS access check failed:', err);
    res.status(500).json({ error: 'Không thể kiểm tra quyền truy cập Cổng Học viên.' });
  }
};

const requireStudentEnrollment = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: res.locals.userId }, select: { role: true } });
    if (!isEnrollmentStudentRole(user?.role)) {
      return res.status(403).json({ error: 'Chỉ tài khoản học viên mới được tự đăng ký khóa học hoặc lớp học.' });
    }
    next();
  } catch (err) {
    console.error('Student enrollment role check failed:', err);
    res.status(500).json({ error: 'Không thể kiểm tra quyền đăng ký học.' });
  }
};


const verifyTurnstile = async (req: Request, res: Response, next: NextFunction) => {
  if (!TURNSTILE_SECRET_KEY) {
    return next();
  }
  const token = req.body.turnstileToken;
  if (!token) return res.status(403).json({ error: 'Missing captcha token. Please refresh the page.' });

  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: TURNSTILE_SECRET_KEY, response: token })
    });
    const data = await response.json();
    if (!data.success) {
      return res.status(403).json({ error: 'Captcha validation failed. You might be a robot.' });
    }
    next();
  } catch (err) {
    console.error('Turnstile error:', err);
    return res.status(500).json({ error: 'Captcha service error' });
  }
}

// --- AUTH ROUTES ---

class AuthMailError extends Error {}

const authMailUnavailable = 'Tạm thời không gửi được email. Vui lòng thử lại sau.'

function requireAuthMail() {
  if (!isSmtpConfigured()) throw new AuthMailError('SMTP is not configured')
}

async function sendAuthMail(options: { to: string; subject: string; html: string }) {
  requireAuthMail()
  try {
    await transporter.sendMail({
      from: { name: 'TQ ACADEMY', address: smtpEmail },
      ...options,
    })
  } catch (error) {
    const code = (error as { code?: string } | null)?.code
    console.error('Auth email delivery failed', code ?? 'UNKNOWN')
    throw new AuthMailError('SMTP delivery failed')
  }
}

function buildPasswordResetUrl(token: string) {
  const origin = new URL(process.env.AUTH_PUBLIC_SITE_URL?.trim() || getLmsSiteOrigin())
  if (origin.protocol !== 'https:' && (IS_PROD || origin.protocol !== 'http:')) {
    throw new Error('Invalid AUTH_PUBLIC_SITE_URL protocol')
  }

  const url = new URL('/reset-password', origin.origin)
  url.searchParams.set('token', token)
  return url.toString()
}

async function sendVerificationEmail(userId: string, email: string, name: string) {
  requireAuthMail()
  const code = crypto.randomInt(100000, 1000000).toString()
  await prisma.user.update({
    where: { id: userId },
    data: { emailVerificationCode: code }
  })
  
  await sendAuthMail({
    to: email,
    subject: '[TQ ACADEMY] Mã xác thực email tài khoản',
    html: buildTqAcademyEmailHtml({
      badge: 'XÁC THỰC BẢO MẬT',
      title: 'Xác thực địa chỉ email tài khoản',
      preheader: `Mã xác thực 6 chữ số TQ Academy của bạn là ${code}`,
      greeting: `Xin chào <strong>${escapeHtml(name)}</strong>,`,
      paragraphs: [
        'Vui lòng nhập mã xác thực bảo mật 6 chữ số bên dưới trên hệ thống <strong>TQ ACADEMY</strong> để hoàn tất xác minh tài khoản của bạn.',
        'Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email và tuyệt đối không chia sẻ mã cho bất kỳ ai.',
      ],
      otpCode: code,
      ctaLabel: 'Truy cập Cổng Học viên TQ Academy',
      ctaUrl: `${getLmsSiteOrigin()}/dashboard`,
    })
  })
}


const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 3, // Limit each IP to 3 requests per window
  message: { error: 'Quá nhiều yêu cầu, vui lòng thử lại sau 15 phút.' },
  standardHeaders: true,
  legacyHeaders: false,
});

app.post('/api/auth/forgot-password', verifyTurnstile, forgotPasswordLimiter, async (req: Request, res: Response): Promise<any> => {
  try {
    const { email } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });
    
    if (!user) {
      return res.status(404).json({ error: 'Email không tồn tại.' });
    }

    requireAuthMail();
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetUrl = buildPasswordResetUrl(resetToken);
    const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    
    await prisma.user.update({
      where: { email },
      data: {
        passwordResetToken: hashedToken,
        passwordResetExpires: new Date(Date.now() + 15 * 60 * 1000), // 15 mins
      }
    });

    await sendAuthMail({
      to: user.email,
      subject: '[TQ ACADEMY] Yêu cầu đặt lại mật khẩu',
      html: buildTqAcademyEmailHtml({
        badge: 'KHÔI PHỤC MẬT KHẨU',
        title: 'Đặt lại mật khẩu tài khoản',
        preheader: 'Liên kết đặt lại mật khẩu tài khoản TQ Academy có hiệu lực trong 15 phút.',
        greeting: `Xin chào <strong>${escapeHtml(user.name || user.email)}</strong>,`,
        paragraphs: [
          `Chúng tôi vừa nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>${escapeHtml(user.email)}</strong> tại <strong>TQ ACADEMY</strong>.`,
          'Vui lòng nhấn vào nút bên dưới để tạo mật khẩu mới. Vì lý do bảo mật, liên kết này chỉ có hiệu lực trong <strong>15 phút</strong>.',
        ],
        calloutTitle: 'Lưu ý bảo mật',
        calloutHtml:
          'Nếu bạn không thực hiện yêu cầu đặt lại mật khẩu, hãy bỏ qua email này. Tài khoản và mật khẩu hiện tại của bạn vẫn được giữ an toàn.',
        ctaLabel: 'Đặt lại mật khẩu ngay',
        ctaUrl: resetUrl,
      })
    });
    res.json({ message: 'Email khôi phục đã được gửi!' });
  } catch (error) {
    if (error instanceof AuthMailError) return res.status(503).json({ error: authMailUnavailable });
    res.status(500).json({ error: 'Lỗi server khi xử lý yêu cầu.' });
  }
});

app.post('/api/auth/reset-password', verifyTurnstile, async (req: Request, res: Response): Promise<any> => {
  try {
    const { token, password } = req.body;
    
    if (!token || !password) {
      return res.status(400).json({ error: 'Thiếu thông tin.' });
    }

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    const user = await prisma.user.findFirst({
      where: {
        passwordResetToken: hashedToken,
        passwordResetExpires: { gt: new Date() }
      }
    });

    if (!user) {
      return res.status(400).json({ error: 'Token không hợp lệ hoặc đã hết hạn.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        passwordResetToken: null,
        passwordResetExpires: null,
      }
    });

    res.json({ message: 'Đặt lại mật khẩu thành công!' });
  } catch (error) {
    res.status(500).json({ error: 'Lỗi server khi đặt lại mật khẩu.' });
  }
});

// Shared by password registration and Google sign-up.
async function afterUserRegistered(newUser: { id: string; name: string; email: string; referredById: string | null }, ip: string) {
  invalidateAdminStatsCache();
  academicStudentsCache.clear();

  // Process Referral Milestone Reward
  if (newUser.referredById) {
    const settings = await prisma.setting.findMany({
      where: { key: { in: ['affiliate_enabled', 'affiliate_milestone_count', 'affiliate_milestone_reward'] } }
    });
    const sMap = settings.reduce((acc: any, s: any) => ({ ...acc, [s.key]: s.value }), {});
    
    if (sMap['affiliate_enabled'] !== 'false') {
      const milestoneCount = parseInt(sMap['affiliate_milestone_count'] || '3');
      const milestoneReward = parseInt(sMap['affiliate_milestone_reward'] || '50000');
      
      const totalValidReferrals = await prisma.user.count({ where: { referredById: newUser.referredById } });
      
      if (totalValidReferrals > 0 && totalValidReferrals % milestoneCount === 0) {
        
        // Send Telegram Notification for Affiliate Milestone
        const referrer = await prisma.user.findUnique({ where: { id: newUser.referredById } });
        if (referrer) {
          sendTelegramNotification(`<b>[YÊU CẦU DUYỆT HOA HỒNG]</b>\n👤 Đại lý: ${referrer.name} (${referrer.email})\n🎁 Yêu cầu duyệt thưởng mốc ${totalValidReferrals} giới thiệu\n💰 Số tiền thưởng: ${milestoneReward.toLocaleString('vi-VN')} ₫\n🕒 Thời gian: ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}\n👉 Vui lòng vào trang Quản trị -> Hoa hồng để duyệt.`);
        }

        await prisma.referralReward.create({
          data: {
            referrerId: newUser.referredById,
            referredUserId: newUser.id,
            amount: milestoneReward,
            reason: `Thưởng mốc ${totalValidReferrals} lượt giới thiệu thành công`,
            status: 'PENDING',
            ipAddress: ip
          }
        });
      }
    }
  }

  
  // Send Telegram Notification
  sendTelegramNotification(`<b>[ĐĂNG KÝ MỚI]</b>\n👤 Tên: ${newUser.name}\n📧 Email: ${newUser.email}\n🕒 Thời gian: ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`);
}

app.post('/api/auth/register', verifyTurnstile, async (req: Request, res: Response) => {
  try {
    const { name, email, password, ref } = req.body
    if (!name || !email || !password) return res.status(400).json({ error: 'Vui lòng nhập đầy đủ thông tin' })

    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) return res.status(400).json({ error: 'Email đã được sử dụng' })

    requireAuthMail()
    const hashedPassword = await bcrypt.hash(password, 10)
    
    // Default data
    let createData: any = { name, email, password: hashedPassword, role: 'GUEST', isEmailVerified: false };
    
    // Check referral
    if (ref) {
       const referrer = await prisma.user.findUnique({ where: { referralCode: ref } });
       if (referrer) {
           createData.referredById = referrer.id;
       }
    }
    
    const newUser = await createUserWithStudentCode(createData)
    const ip = Array.isArray(req.headers['x-forwarded-for']) ? req.headers['x-forwarded-for'][0] : req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'Unknown'
    await afterUserRegistered(newUser, ip)
    
    try {
      await sendVerificationEmail(newUser.id, newUser.email, newUser.name)
    } catch (error) {
      if (!(error instanceof AuthMailError)) throw error
      return res.status(503).json({
        error: 'Tài khoản đã được tạo nhưng email xác thực chưa gửi được. Vui lòng đăng nhập lại để nhận mã.',
      })
    }

    const tempToken = jwt.sign({ id: newUser.id, pendingEmail: true }, JWT_SECRET, { expiresIn: '15m' })
    res.json({ success: true, requireEmailVerification: true, tempToken })
  } catch (err) {
    if (err instanceof AuthMailError) return res.status(503).json({ error: authMailUnavailable })
    console.error('Register Error:', err)
    res.status(500).json({ error: 'Lỗi server' })
  }
})

app.post('/api/auth/login', verifyTurnstile, async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body
    if (!email || !password) return res.status(400).json({ error: 'Vui lòng nhập đủ thông tin' })

    const user = await prisma.user.findUnique({ where: { email } })
    if (!user) return res.status(401).json({ error: 'Sai email hoặc mật khẩu' })

    const validPassword = await bcrypt.compare(password, user.password)
    if (!validPassword) return res.status(401).json({ error: 'Sai email hoặc mật khẩu' })

    // Ghi nhận LoginLog
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'Unknown'
    const device = req.headers['user-agent'] || 'Unknown Device'
    
    await prisma.loginLog.create({
      data: {
        userId: user.id,
        ip: Array.isArray(ip) ? ip[0] : ip,
        device: device
      }
    })

    if (!user.isEmailVerified) {
      await sendVerificationEmail(user.id, user.email, user.name)
      const tempToken = jwt.sign({ id: user.id, pendingEmail: true }, JWT_SECRET, { expiresIn: '15m' })
      return res.json({ success: true, requireEmailVerification: true, tempToken })
    }

    if (user.isTwoFactorEnabled) {
      // Create a temporary token for 2FA verification
      const tempToken = jwt.sign({ id: user.id, pending2FA: true }, JWT_SECRET, { expiresIn: '5m' })
      return res.json({ success: true, require2FA: true, tempToken })
    }

    const token = jwt.sign({ id: user.id, role: effectiveRole(user.role) }, JWT_SECRET, { expiresIn: '7d' })
    setSessionCookie(req, res, token)
    const lmsAccess = await getUserLmsAccess(user.id, user.role)
    res.json({ success: true, token, user: { id: user.id, name: user.name, email: user.email, role: effectiveRole(user.role), ...lmsAccess } })
  } catch (err) {
    if (err instanceof AuthMailError) return res.status(503).json({ error: authMailUnavailable })
    console.error('Login Error:', err)
    res.status(500).json({ error: 'Lỗi server' })
  }
})

// --- CROSS-SUBDOMAIN ONE-TIME SSO HANDOFF (www.tqacademy.click <-> lms.tqacademy.click) ---
const SSO_HANDOFF_TTL_MS = 60_000

function normalizeSafeHandoffPath(raw: unknown): string {
  if (typeof raw !== 'string') return '/dashboard'
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 512) return '/dashboard'
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) return '/dashboard'
  return trimmed
}

function hashHandoffCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex')
}

app.post('/api/auth/logout', (req: Request, res: Response) => {
  clearSessionCookie(req, res)
  res.status(200).json({ success: true })
})

app.post('/api/auth/handoff', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = String(res.locals.userId || '')
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    })
    if (!user || isRetiredRole(user.role)) {
      return res.status(401).json({ error: 'Phiên đăng nhập không còn hợp lệ.' })
    }

    const targetPath = normalizeSafeHandoffPath(req.body?.targetPath)
    const code = crypto.randomBytes(32).toString('base64url')
    const codeHash = hashHandoffCode(code)
    const now = new Date()
    const expiresAt = new Date(now.getTime() + SSO_HANDOFF_TTL_MS)

    await prisma.authHandoffCode.create({
      data: {
        codeHash,
        userId: user.id,
        targetPath,
        expiresAt,
      },
    })

    // Dọn mã đã hết hạn quá 5 phút (không chặn luồng chính)
    const cleanupCutoff = new Date(now.getTime() - 5 * 60_000)
    prisma.authHandoffCode.deleteMany({ where: { expiresAt: { lt: cleanupCutoff } } }).catch(() => {})

    res.status(201).json({
      success: true,
      code,
      targetPath,
      expiresAt: expiresAt.toISOString(),
    })
  } catch (err) {
    console.error('POST /api/auth/handoff error:', err)
    res.status(500).json({ error: 'Không thể tạo mã chuyển phiên đăng nhập.' })
  }
})

app.post('/api/auth/handoff/exchange', async (req: Request, res: Response) => {
  try {
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : ''
    if (!rawCode || rawCode.length > 256) {
      return res.status(400).json({ error: 'Thiếu mã chuyển phiên đăng nhập.' })
    }

    const codeHash = hashHandoffCode(rawCode)
    const now = new Date()
    const claimed = await prisma.authHandoffCode.updateMany({
      where: {
        codeHash,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    })
    if (claimed.count !== 1) {
      return res.status(401).json({ error: 'Mã chuyển phiên đã hết hạn hoặc đã được sử dụng.' })
    }

    const record = await prisma.authHandoffCode.findUnique({ where: { codeHash } })
    if (!record) {
      return res.status(401).json({ error: 'Mã chuyển phiên không hợp lệ.' })
    }

    const user = await prisma.user.findUnique({
      where: { id: record.userId },
      select: { id: true, name: true, email: true, role: true },
    })
    if (!user || isRetiredRole(user.role)) {
      return res.status(401).json({ error: 'Tài khoản không còn hoạt động.' })
    }

    const role = effectiveRole(user.role)
    const token = jwt.sign({ id: user.id, role }, JWT_SECRET, { expiresIn: '7d' })
    setSessionCookie(req, res, token)
    const lmsAccess = await getUserLmsAccess(user.id, user.role)
    res.json({
      success: true,
      token,
      targetPath: normalizeSafeHandoffPath(record.targetPath),
      user: { id: user.id, name: user.name, email: user.email, role, ...lmsAccess },
    })
  } catch (err) {
    console.error('POST /api/auth/handoff/exchange error:', err)
    res.status(500).json({ error: 'Không thể xác thực mã chuyển phiên.' })
  }
})

// --- GOOGLE SIGN-IN ---
const googleLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { error: 'Quá nhiều lần thử. Vui lòng thử lại sau 15 phút.' },
  standardHeaders: true,
  legacyHeaders: false,
})

const googleLogin = createGoogleLogin({
  prisma,
  jwtSecret: JWT_SECRET,
  getClientId: () => process.env.GOOGLE_CLIENT_ID?.trim() || '',
  onUserCreated: afterUserRegistered,
})

// No Turnstile here: the Google ID token is the proof of a real sign-in.
app.post('/api/auth/google', googleLimiter, async (req: Request, res: Response) => {
  try {
    const { credential, ref } = req.body || {}
    const forwarded = req.headers['x-forwarded-for']
    const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded) || req.socket.remoteAddress || 'Unknown'
    const result = await googleLogin({ credential, ref, ip, device: req.headers['user-agent'] || 'Unknown Device' })
    const googleToken = (result.body as any)?.token
    if (result.status === 200 && typeof googleToken === 'string') setSessionCookie(req, res, googleToken)
    res.status(result.status).json(result.body)
  } catch (err) {
    console.error('Google Login Error:', err)
    res.status(500).json({ error: 'Lỗi server' })
  }
})

// --- 2FA & SECURITY ROUTES ---
app.get('/api/auth/login-logs', authenticateToken, async (_req, res) => {
  try {
    const logs = await prisma.loginLog.findMany({
      where: { userId: res.locals.userId },
      orderBy: { createdAt: 'desc' },
      take: 20
    })
    res.json({ success: true, logs })
  } catch (err) {
    res.status(500).json({ error: 'Lỗi truy xuất lịch sử' })
  }
})

app.get('/api/auth/2fa/generate', authenticateToken, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: res.locals.userId } })
    if (!user) return res.status(404).json({ error: 'User not found' })

    const secret = otp.generateSecret()
    // Save temporary secret to user (or you can save it only when verified)
    await prisma.user.update({
      where: { id: user.id },
      data: { twoFactorSecret: secret }
    })

    const otpauthUrl = `otpauth://totp/TQ%20Academy:${encodeURIComponent(user.email)}?secret=${secret}&issuer=TQ%20Academy`;
    const qrImageUrl = await qrcode.toDataURL(otpauthUrl)

    res.json({ success: true, qrImageUrl, secret })
  } catch (err) {
    res.status(500).json({ error: 'Failed to generate 2FA' })
  }
})

app.post('/api/auth/2fa/enable', authenticateToken, async (req, res) => {
  try {
    const { token } = req.body // the 6-digit code
    const user = await prisma.user.findUnique({ where: { id: res.locals.userId } })
    if (!user || !user.twoFactorSecret) return res.status(400).json({ error: 'Secret chưa được tạo' })

    const isValid = await otp.verify({ token, secret: user.twoFactorSecret })
    if (!isValid.valid) return res.status(400).json({ error: 'Mã xác thực không đúng' })

    await prisma.user.update({
      where: { id: user.id },
      data: { isTwoFactorEnabled: true }
    })

    res.json({ success: true, message: 'Đã bật 2FA thành công' })
  } catch (err) {
    res.status(500).json({ error: 'Failed to enable 2FA' })
  }
})

app.post('/api/auth/2fa/disable', authenticateToken, async (req, res) => {
  try {
    const { token } = req.body // Require code to disable
    const user = await prisma.user.findUnique({ where: { id: res.locals.userId } })
    if (!user || !user.twoFactorSecret) return res.status(400).json({ error: 'Secret chưa được tạo' })

    const isValid = await otp.verify({ token, secret: user.twoFactorSecret })
    if (!isValid.valid) return res.status(400).json({ error: 'Mã xác thực không đúng' })

    await prisma.user.update({
      where: { id: user.id },
      data: { isTwoFactorEnabled: false, twoFactorSecret: null }
    })

    res.json({ success: true, message: 'Đã tắt 2FA' })
  } catch (err) {
    res.status(500).json({ error: 'Failed to disable 2FA' })
  }
})

app.post('/api/auth/2fa/verify-login', async (req, res) => {
  try {
    const { tempToken, code } = req.body
    if (!tempToken || !code) return res.status(400).json({ error: 'Thiếu thông tin' })

    const decoded = jwt.verify(tempToken, JWT_SECRET) as any
    if (!decoded.pending2FA) return res.status(401).json({ error: 'Token không hợp lệ' })

    const user = await prisma.user.findUnique({ where: { id: decoded.id } })
    if (!user || !user.twoFactorSecret) return res.status(401).json({ error: 'Lỗi người dùng' })

    const isValid = await otp.verify({ token: code, secret: user.twoFactorSecret })
    if (!isValid.valid) return res.status(401).json({ error: 'Mã xác thực không đúng' })

    const token = jwt.sign({ id: user.id, role: effectiveRole(user.role) }, JWT_SECRET, { expiresIn: '7d' })
    setSessionCookie(req, res, token)
    const lmsAccess = await getUserLmsAccess(user.id, user.role)
    res.json({ success: true, token, user: { id: user.id, name: user.name, email: user.email, role: effectiveRole(user.role), ...lmsAccess } })
  } catch (err) {
    res.status(401).json({ error: 'Phiên bản hoặc mã xác nhận không hợp lệ' })
  }
})

// -- EMAIL VERIFICATION --

// Xác thực email thành công: chỉ GUEST được nâng lên HOC_VIEN, vai trò khác giữ nguyên.
async function markEmailVerified(userId: string) {
  const [, , user] = await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { isEmailVerified: true, emailVerificationCode: null } }),
    prisma.user.updateMany({ where: { id: userId, role: 'GUEST' }, data: { role: 'HOC_VIEN' } }),
    prisma.user.findUniqueOrThrow({ where: { id: userId } }),
  ]);
  invalidateAdminStatsCache();
  academicStudentsCache.clear();
  return user;
}

app.post('/api/auth/verify-login-email', async (req, res) => {
  try {
    const { tempToken, code } = req.body
    if (!tempToken || !code) return res.status(400).json({ error: 'Thiếu thông tin' })

    const decoded = jwt.verify(tempToken, JWT_SECRET) as any
    if (!decoded.pendingEmail) return res.status(401).json({ error: 'Token không hợp lệ' })

    const found = await prisma.user.findUnique({ where: { id: decoded.id } })
    if (!found) return res.status(404).json({ error: 'Không tìm thấy user' })

    if (found.emailVerificationCode !== code) {
      return res.status(400).json({ error: 'Mã xác thực không đúng' })
    }

    const user = await markEmailVerified(found.id)

    // Nếu có 2FA thì yêu cầu 2FA
    if (user.isTwoFactorEnabled) {
      const nextTempToken = jwt.sign({ id: user.id, pending2FA: true }, JWT_SECRET, { expiresIn: '5m' })
      return res.json({ success: true, require2FA: true, tempToken: nextTempToken })
    }

    // Nếu không có 2FA, cấp token đăng nhập luôn
    const token = jwt.sign({ id: user.id, role: effectiveRole(user.role) }, JWT_SECRET, { expiresIn: '7d' })
    setSessionCookie(req, res, token)
    const lmsAccess = await getUserLmsAccess(user.id, user.role)
    res.json({ success: true, token, user: { id: user.id, name: user.name, email: user.email, role: effectiveRole(user.role), ...lmsAccess } })
  } catch (err) {
    res.status(401).json({ error: 'Phiên bản hoặc mã xác nhận không hợp lệ' })
  }
})

app.post('/api/auth/send-verification', authenticatePendingEmailToken, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: res.locals.userId } })
    if (!user) return res.status(404).json({ error: 'Không tìm thấy user' })
    if (user.isEmailVerified) return res.status(400).json({ error: 'Email đã được xác thực trước đó' })

    await sendVerificationEmail(user.id, user.email, user.name)
    res.json({ success: true, message: 'Đã gửi mã xác thực qua Email' })
  } catch (err) {
    if (err instanceof AuthMailError) return res.status(503).json({ error: authMailUnavailable })
    console.error(err)
    res.status(500).json({ error: 'Không thể gửi email xác thực.' })
  }
})

app.post('/api/auth/verify-email', authenticatePendingEmailToken, async (req, res) => {
  try {
    const { code } = req.body
    if (!code) return res.status(400).json({ error: 'Vui lòng nhập mã xác nhận' })

    const user = await prisma.user.findUnique({ where: { id: res.locals.userId } })
    if (!user) return res.status(404).json({ error: 'Không tìm thấy user' })

    if (user.emailVerificationCode !== code) {
      return res.status(400).json({ error: 'Mã xác thực không đúng' })
    }

    await markEmailVerified(user.id)

    res.json({ success: true, message: 'Xác thực Email thành công' })
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server' })
  }
})

app.get('/api/auth/me', authenticateToken, async (_req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: res.locals.userId },
      include: { studentProfile: { select: { studentCode: true } } },
    })
    if (!user) return res.status(404).json({ error: 'Không tìm thấy user' })
    const lmsAccess = await getUserLmsAccess(user.id, user.role)
    let studentCode = await normalizeLegacyUuidStudentCode(
      prisma,
      user.id,
      user.studentProfile?.studentCode,
      user.studentCode
    )
    if (!studentCode && lmsAccess.enrollmentCount > 0) {
      const profile = await prisma.$transaction((tx) => ensureStudentProfile(tx, user.id))
      studentCode = profile.studentCode
    }

    // Khách (đã thu hồi quyền học) không còn mã học viên hiển thị; mã vẫn được giữ trong StudentProfile để khôi phục khi cấp lại.
    if (effectiveRole(user.role) === 'GUEST') studentCode = null
    res.json({ id: user.id, name: user.name, email: user.email, phone: user.phone, studentCode, role: effectiveRole(user.role), createdAt: user.createdAt, isTwoFactorEnabled: user.isTwoFactorEnabled, isEmailVerified: user.isEmailVerified, ...lmsAccess })
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server' })
  }
})

// --- USER ROUTES ---
app.put('/api/auth/profile', authenticateToken, async (req, res) => {
  try {
    const userId = res.locals.userId;
    const { name, phone } = req.body;
    if (!name) return res.status(400).json({ error: 'Vui lòng nhập tên' });

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: { name, phone: phone || null }
    });
    academicStudentsCache.clear();
    res.json({ success: true, user: { id: updatedUser.id, name: updatedUser.name, email: updatedUser.email, phone: updatedUser.phone, role: effectiveRole(updatedUser.role) } });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi hệ thống' });
  }
});

// Đổi mật khẩu
app.put('/api/auth/password', authenticateToken, async (req, res) => {
  try {
    const userId = res.locals.userId;
    const { oldPassword, newPassword } = req.body;
    if (!oldPassword || !newPassword) return res.status(400).json({ error: 'Vui lòng nhập đầy đủ mật khẩu' });

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const validPassword = await bcrypt.compare(oldPassword, user.password);
    if (!validPassword) return res.status(401).json({ error: 'Mật khẩu cũ không đúng' });

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword }
    });

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi hệ thống' });
  }
});

app.get('/api/admin/users', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const pagination = parsePagination(req.query);
    const q = getQueryString(req.query.q);
    const roleFilter = getQueryString(req.query.role);
    const sort = parseSort(req.query.sort ?? req.query.sortBy, req.query.order, ['createdAt', 'name', 'email', 'role'] as const, 'createdAt');
    const where: any = {};
    if (q) {
      const search = searchContains(q);
      where.OR = [
        { name: search },
        { email: search },
        { phone: search },
        { studentCode: search },
        { studentProfile: { is: { studentCode: search } } },
      ];
    }
    if (roleFilter === 'HOC_VIEN') {
      // Gồm cả tài khoản đại lý cũ; dùng AND vì where.OR đã dành cho ô tìm kiếm.
      where.AND = [{ OR: [{ role: 'HOC_VIEN' }, { role: { startsWith: 'DAI_LY_' } }] }];
    } else if (roleFilter && roleFilter !== 'ALL') where.role = roleFilter;

    const findArgs: any = {
      where,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        studentCode: true,
        createdAt: true,
        studentProfile: { select: { studentCode: true } },
        enrollments: {
          select: {
            courseId: true,
            accessStatus: true,
            course: { select: { title: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { [sort.field]: sort.direction },
      ...(pagination.enabled ? { skip: pagination.skip, take: pagination.take } : {}),
    };

    const [foundUsers, total] = pagination.enabled
      ? await Promise.all([prisma.user.findMany(findArgs), prisma.user.count({ where })])
      : [await prisma.user.findMany(findArgs), 0];
    const users = await Promise.all(
      foundUsers.map(async (u: any) => {
        const { studentProfile, enrollments, ...rest } = u;
        const userRole = effectiveRole(u.role);
        const allEnrollments = Array.isArray(enrollments) ? enrollments : [];
        const enrollmentList = allEnrollments.filter((e: any) => e.accessStatus !== 'REVOKED');
        const revokedEnrollmentsCount = allEnrollments.length - enrollmentList.length;
        let normalizedCode = await normalizeLegacyUuidStudentCode(
          prisma,
          u.id,
          studentProfile?.studentCode,
          u.studentCode
        );
        if (!normalizedCode && enrollmentList.length > 0 && userRole !== 'GUEST') {
          const profile = await prisma.$transaction((tx) => ensureStudentProfile(tx, u.id));
          normalizedCode = profile.studentCode;
        }
        return {
          ...rest,
          role: userRole,
          studentCode: userRole === 'GUEST' ? null : normalizedCode,
          enrollments: enrollmentList.map((e: any) => ({
            courseId: e.courseId,
            courseTitle: e.course?.title || 'Khóa học',
          })),
          revokedEnrollmentsCount,
        };
      })
    );
    res.json(pagination.enabled ? pageResponse(users, pagination, total) : users);
  } catch (err) {
    res.status(500).json({ error: 'Database error' });
  }
});

const retiredRole = { error: 'Vai trò đại lý hoặc kỹ thuật viên đã ngừng sử dụng.' };
const isUnassignableRole = (role: unknown) => isRetiredRole(role) || role === 'TECHNICIAN';

app.post('/api/admin/users', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { name, email, password, phone, role } = req.body;
    if (isUnassignableRole(role)) return res.status(400).json(retiredRole);
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(400).json({ error: 'Email đã tồn tại' });
    const hashedPassword = await bcrypt.hash(password, 10);
    
    const { password: _password, balance: _balance, ...user } = await createUserWithStudentCode({
      name, email, password: hashedPassword, phone: phone || null, role: role || 'GUEST',
    });
    invalidateAdminStatsCache();
    academicStudentsCache.clear();
    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi tạo thành viên' });
  }
});

app.put('/api/admin/users/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const { name, email, password, phone, role } = req.body;
    if (isRetiredRole(role)) return res.status(400).json(retiredRole);
    if (role === 'TECHNICIAN') {
      const current = await prisma.user.findUnique({ where: { id }, select: { role: true } });
      if (current?.role !== 'TECHNICIAN') return res.status(400).json(retiredRole);
    }
    let updateData: any = { name, email, phone: phone || null, role };
    if (password) {
      updateData.password = await bcrypt.hash(password, 10);
    }
    let revokedEnrollments = 0;
    if (role === 'GUEST') {
      updateData.studentCode = null;
      const result = await prisma.$transaction(async (tx) => {
        const revoked = await revokeUserCourseAccess(tx, id, 'ROLE_CHANGED_TO_GUEST', res.locals.userId as string | undefined);
        await tx.user.update({ where: { id }, data: updateData });
        return revoked;
      });
      revokedEnrollments = result.revokedEnrollments;
      publicCoursesCache.clear();
    } else {
      await prisma.user.update({ where: { id }, data: updateData });
    }
    invalidateAdminStatsCache();
    academicStudentsCache.clear();
    res.json({
      success: true,
      revokedEnrollments,
      message:
        role === 'GUEST' && revokedEnrollments > 0
          ? `Đã chuyển sang Khách và thu hồi ${revokedEnrollments} khóa học.`
          : 'Cập nhật thành công',
    });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi cập nhật' });
  }
});

app.delete('/api/admin/users/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    if (id === String(res.locals.userId || '')) {
      return res.status(409).json({
        code: 'CANNOT_DELETE_SELF',
        error: 'Không thể tự xóa tài khoản quản trị đang đăng nhập.',
      });
    }
    const targetUser = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true } });
    if (!targetUser) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
    if (effectiveRole(targetUser.role) === 'ADMIN') {
      const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } });
      if (adminCount <= 1) {
        return res.status(409).json({
          code: 'CANNOT_DELETE_LAST_ADMIN',
          error: 'Không thể xóa tài khoản quản trị viên duy nhất của hệ thống.',
        });
      }
    }
    // Bảo vệ tuyệt đối lịch sử thanh toán, ghi danh (kể cả đã thu hồi mềm), bài nộp, điểm, lượt thi, điểm danh & chứng chỉ.
    const [
      completedLegacyOrders,
      protectedCourseOrders,
      enrollmentsCount,
      submissionsCount,
      examAttemptsCount,
      certificatesCount,
      attendanceCount,
    ] = await Promise.all([
      prisma.order.count({ where: { userId: id, platform: 'COURSE', status: 'completed' } }),
      prisma.courseOrder.count({ where: { userId: id, status: { in: ['PAID', 'COMPLETED', 'NEEDS_REVIEW', 'REFUNDED'] } } }),
      prisma.enrollment.count({ where: { userId: id } }),
      prisma.assignmentSubmission.count({ where: { userId: id } }),
      prisma.examAttempt.count({ where: { userId: id } }),
      prisma.courseCertificate.count({ where: { userId: id } }),
      prisma.sessionAttendance.count({ where: { userId: id } }),
    ]);
    if (
      completedLegacyOrders > 0 ||
      protectedCourseOrders > 0 ||
      enrollmentsCount > 0 ||
      submissionsCount > 0 ||
      examAttemptsCount > 0 ||
      certificatesCount > 0 ||
      attendanceCount > 0
    ) {
      return res.status(409).json({
        code: 'USER_HAS_PROTECTED_HISTORY',
        error:
          'Tài khoản đã có lịch sử thanh toán, ghi danh, bài nộp, điểm, lượt thi, điểm danh hoặc chứng chỉ nên không thể xóa vĩnh viễn. Hãy chuyển vai trò sang Khách (GUEST) để thu hồi quyền học mà vẫn bảo toàn dữ liệu.',
        protectedCounts: {
          completedLegacyOrders,
          protectedCourseOrders,
          enrollmentsCount,
          submissionsCount,
          examAttemptsCount,
          certificatesCount,
          attendanceCount,
        },
      });
    }
    await prisma.$transaction([
      prisma.order.deleteMany({ where: { userId: id, platform: 'COURSE' } }),
      prisma.courseOrder.deleteMany({ where: { userId: id, status: { notIn: ['PAID', 'COMPLETED', 'NEEDS_REVIEW', 'REFUNDED'] } } }),
      prisma.schedule.updateMany({ where: { teacherId: id }, data: { instructorName: '' } }),
      prisma.user.delete({ where: { id } }),
    ]);
    invalidateAdminStatsCache();
    publicCoursesCache.clear();
    academicStudentsCache.clear();
    notificationsCache.clear();
    res.json({ success: true, message: 'Xóa thành công' });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi xóa' });
  }
});

app.put('/api/admin/users/:id/role', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const { role } = req.body;
    if (isUnassignableRole(role)) return res.status(400).json(retiredRole);
    let revokedEnrollments = 0;
    if (role === 'GUEST') {
      const result = await prisma.$transaction(async (tx) => {
        const revoked = await revokeUserCourseAccess(tx, id, 'ROLE_CHANGED_TO_GUEST', res.locals.userId as string | undefined);
        await tx.user.update({ where: { id }, data: { role: 'GUEST', studentCode: null } });
        return revoked;
      });
      revokedEnrollments = result.revokedEnrollments;
      publicCoursesCache.clear();
    } else {
      await prisma.user.update({ where: { id }, data: { role } });
    }
    invalidateAdminStatsCache();
    academicStudentsCache.clear();
    res.json({
      success: true,
      revokedEnrollments,
      message:
        role === 'GUEST' && revokedEnrollments > 0
          ? `Đã chuyển sang Khách và thu hồi ${revokedEnrollments} khóa học.`
          : 'Cập nhật thành công',
    });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi cập nhật' });
  }
});

app.get('/api/referrals', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = res.locals.userId;
    const user = await prisma.user.findUnique({ where: { id: userId } });
    
    const enabledSetting = await prisma.setting.findUnique({ where: { key: 'affiliate_enabled' } });
    const affiliateEnabled = isAffiliateEnabled(enabledSetting?.value);

    const milestoneSetting = await prisma.setting.findUnique({ where: { key: 'affiliate_milestone_count' } });
    const milestoneCount = parseInt(milestoneSetting?.value || '3', 10);
    
    const rewardSetting = await prisma.setting.findUnique({ where: { key: 'affiliate_milestone_reward' } });
    const milestoneReward = parseInt(rewardSetting?.value || '50000', 10);

    const rewards = await (prisma as any).referralReward.findMany({
      where: { referrerId: userId },
      include: { referredUser: { select: { name: true, email: true, createdAt: true } } },
      orderBy: { createdAt: 'desc' }
    });

    const totalValidReferrals = await prisma.user.count({
      where: { referredById: userId }
    });

    res.json({
      success: true,
      affiliateEnabled,
      referralCode: user?.referralCode,
      totalValidReferrals,
      milestoneCount,
      milestoneReward,
      rewards
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi tải dữ liệu hoa hồng' });
  }
});

app.get('/api/admin/analytics', authenticateToken, requireAdmin, async (req, res) => {
  try {
    
      const days = parseInt(req.query.days as string);
      const offset = parseInt(req.query.offset as string) || 0;
      const month = parseInt(req.query.month as string);
      const year = parseInt(req.query.year as string);
      const startDateQuery = req.query.startDate as string;
      const endDateQuery = req.query.endDate as string;
      
      let dateLimit = new Date();
      let dateUpperLimit = null;
      let prevDateLimit = new Date();
      
      if (startDateQuery && endDateQuery) {
        dateLimit = new Date(startDateQuery);
        dateUpperLimit = new Date(endDateQuery);
        const duration = dateUpperLimit.getTime() - dateLimit.getTime();
        prevDateLimit = new Date(dateLimit.getTime() - duration);
      } else if (month && year) {
        dateLimit = new Date(year, month - 1, 1);
        dateUpperLimit = new Date(year, month, 1);
        prevDateLimit = new Date(year, month - 2, 1);
      } else if (!isNaN(days)) {
        dateUpperLimit = new Date();
        dateUpperLimit.setDate(dateUpperLimit.getDate() - offset);
        dateLimit = new Date(dateUpperLimit);
        if (days !== 9999) {
          dateLimit.setDate(dateLimit.getDate() - days);
        } else {
          dateLimit = new Date(0); // beginning of time
        }
        prevDateLimit = new Date(dateLimit);
        if (days !== 9999) {
          prevDateLimit.setDate(prevDateLimit.getDate() - days);
        } else {
          prevDateLimit = new Date(0);
        }
      } else {
        dateLimit.setDate(dateLimit.getDate() - 30);
        prevDateLimit.setDate(prevDateLimit.getDate() - 60);
      }

      const dateFilter: any = { gte: dateLimit };
      if (dateUpperLimit && (offset > 0 || month || startDateQuery)) {
        (dateFilter as any).lt = dateUpperLimit;
      }
      
      const prevDateFilter = { gte: prevDateLimit, lt: dateLimit };
      const notAdminUserFilter = { user: { role: { not: 'ADMIN' } } };

    const totalUsers = await prisma.user.count({ where: { role: { not: 'ADMIN' } } });

    const enrollments = await (prisma as any).enrollment.findMany({
      where: { createdAt: dateFilter, ...notAdminUserFilter },
      include: { course: { select: { salePrice: true } } }
    });
    const courseRevenue = enrollments.reduce((sum: number, e: any) => sum + (e.totalAmount || 0), 0);
    const courseProfit = enrollments.reduce((sum: number, e: any) => sum + ((e.totalAmount || 0) - (e.totalImportAmount || 0)), 0);

    const totalOrders = enrollments.length;
    const totalIncome = courseRevenue;
    const totalProfit = courseProfit;

    // Prev Income calculation
    const prevEnrollments = await (prisma as any).enrollment.findMany({
      where: { createdAt: prevDateFilter, ...notAdminUserFilter },
      include: { course: { select: { salePrice: true } } }
    });
    const prevCourseRevenue = prevEnrollments.reduce((sum: number, e: any) => sum + (e.totalAmount || 0), 0);
    const prevCourseProfit = prevEnrollments.reduce((sum: number, e: any) => sum + ((e.totalAmount || 0) - (e.totalImportAmount || 0)), 0);

    const prevIncome = prevCourseRevenue;
    const prevProfit = prevCourseProfit;

    const currentUsers = await (prisma as any).user.count({ where: { createdAt: dateFilter, role: { not: 'ADMIN' } } });
    const prevUsers = await (prisma as any).user.count({ where: { createdAt: prevDateFilter, role: { not: 'ADMIN' } } });

    const calcTrend = (current: number, prev: number) => {
      if (prev === 0) return current > 0 ? '+100%' : '0%';
      const percent = ((current - prev) / prev) * 100;
      return (percent > 0 ? '+' : '') + percent.toFixed(1) + '%';
    };

    const monthlyDataMap = new Map<string, number>();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      monthlyDataMap.set(d.toLocaleDateString('vi-VN'), 0);
    }
    
    enrollments.forEach((e: any) => {
      const d = new Date(e.createdAt).toLocaleDateString('vi-VN');
      if (monthlyDataMap.has(d)) monthlyDataMap.set(d, monthlyDataMap.get(d)! + (e.totalAmount || 0));
    });
    
    const monthlyData = Array.from(monthlyDataMap.entries()).map(([name, income]) => ({ name, income }));

    res.json({
      success: true,
      stats: { totalUsers, totalOrders, totalIncome, totalProfit },
      trends: {
        incomeTrend: calcTrend(totalIncome, prevIncome),
        usersTrend: calcTrend(currentUsers, prevUsers),
        profitTrend: calcTrend(totalProfit, prevProfit)
      },
      monthlyData
    });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Link lớp chỉ dành cho học viên được xếp đúng lớp đó; scheduleConfig cũng chứa meetLink nên phải lọc.
function studentScheduleView<T extends { id: string; meetLink: string; scheduleConfig: string }>(schedule: T, assigned?: Set<string>): T {
  if (assigned?.has(schedule.id)) return schedule;
  let scheduleConfig = '';
  try {
    if (schedule.scheduleConfig) {
      scheduleConfig = JSON.stringify(JSON.parse(schedule.scheduleConfig, (key, value) => (key.toLowerCase() === 'meetlink' ? undefined : value)));
    }
  } catch {}
  return { ...schedule, meetLink: '', scheduleConfig };
}

// Giá vốn và tiền tố mã lớp là dữ liệu nội bộ.
const withoutInternalCourseFields = <T extends { importPrice: number; codePrefix: string }>(course: T) => {
  const { importPrice: _importPrice, codePrefix: _codePrefix, ...visible } = course;
  return visible;
};

const courseListInclude = {
  schedules: true,
  category: { select: { id: true, name: true, slug: true } },
  _count: { select: { enrollments: { where: { accessStatus: 'ACTIVE' } } } },
} satisfies Prisma.CourseInclude;
type ListedCourse = Prisma.CourseGetPayload<{ include: typeof courseListInclude }>;

function slugifyVietnamese(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

async function recordActivityLog(input: {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}) {
  try {
    await prisma.activityLog.create({
      data: {
        actorId: input.actorId || null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId || null,
        metadata: input.metadata ? JSON.stringify(input.metadata) : null,
        ipAddress: input.ipAddress ? String(input.ipAddress).slice(0, 100) : null,
      },
    });
  } catch (err) {
    console.error('recordActivityLog failed:', err);
  }
}

async function courseViewer(userId: string | undefined) {
  const [user, enrollments] = userId ? await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { role: true } }),
    prisma.enrollment.findMany({
      where: { userId, accessStatus: 'ACTIVE' },
      select: { courseId: true, registeredScheduleId: true, registeredScheduleIds: true },
    }),
  ]) : [null, []];
  return {
    id: userId,
    role: user?.role,
    assigned: new Map(enrollments.map((enrollment) => [enrollment.courseId, new Set(parseScheduleIds(enrollment))])),
  };
}
type CourseViewer = Awaited<ReturnType<typeof courseViewer>>;

// Khóa đã đóng chỉ còn hiện với admin, giảng viên của khóa và người đã ghi danh.
function visibleCourseWhere(viewer: CourseViewer): Prisma.CourseWhereInput {
  if (viewer.role === 'ADMIN') return {};
  const allowed: Prisma.CourseWhereInput[] = [{ status: 'active' }];
  if (viewer.id) allowed.push({ enrollments: { some: { userId: viewer.id, accessStatus: 'ACTIVE' } } });
  if (viewer.role === 'INSTRUCTOR') allowed.push({ instructorId: viewer.id }, { schedules: { some: { teacherId: viewer.id } } });
  return { OR: allowed };
}

async function formatCourses(courses: ListedCourse[], viewer: CourseViewer) {
  const members = courses.length ? await prisma.enrollment.findMany({
    where: { courseId: { in: courses.map((course) => course.id) }, accessStatus: 'ACTIVE' },
    select: { registeredScheduleId: true, registeredScheduleIds: true },
  }) : [];
  const seats = new Map<string, number>();
  for (const member of members) {
    for (const id of parseScheduleIds(member)) seats.set(id, (seats.get(id) || 0) + 1);
  }
  return courses.map((course) => {
    const isStaff = viewer.role === 'ADMIN' || (viewer.role === 'INSTRUCTOR' && course.instructorId === viewer.id);
    const teaches = (schedule: { teacherId: string | null }) => viewer.role === 'ADMIN' ||
      (viewer.role === 'INSTRUCTOR' && classTeacherId({ teacherId: schedule.teacherId, course }) === viewer.id);
    const schedules = course.schedules.filter((schedule) => teaches(schedule) || schedule.isPublished)
      .map((schedule) => teaches(schedule) ? schedule : studentScheduleView(schedule, viewer.assigned.get(course.id)))
      .map((schedule) => {
      const enrolledCount = seats.get(schedule.id) || 0;
      return {
        ...schedule,
        enrolledCount,
        availableSlots: schedule.status === 'FULL' ? 0 : Math.max(0, schedule.maxStudents - enrolledCount),
      };
    });
    return {
      ...(isStaff ? course : withoutInternalCourseFields(course)),
      schedules,
      curriculum: readEnrollmentArray(course.curriculum),
      realStudentCount: course._count.enrollments,
    };
  });
}

app.get('/api/courses', optionalAuthenticateToken, async (req, res) => {
  try {
    const isPublicRequest = !res.locals.userId && !req.headers.authorization;
    res.vary('Authorization, Cookie');
    const pagination = parsePagination(req.query);
    const q = getQueryString(req.query.q);
    const status = getQueryString(req.query.status);
    const type = getQueryString(req.query.type);
    const categoryId = getQueryString(req.query.categoryId);
    const deliveryMode = getQueryString(req.query.deliveryMode);
    const instructorId = getQueryString(req.query.instructorId);
    const sort = parseSort(req.query.sort ?? req.query.sortBy, req.query.order, ['createdAt', 'title', 'salePrice', 'rating', 'lessons'] as const, 'createdAt');
    const cacheKey = isPublicRequest
      ? JSON.stringify({
          enabled: pagination.enabled,
          page: pagination.page,
          pageSize: pagination.pageSize,
          q,
          status: status && status !== 'ALL' ? status : '',
          type: type && type !== 'ALL' ? type : '',
          categoryId: categoryId && categoryId !== 'ALL' ? categoryId : '',
          deliveryMode: deliveryMode && deliveryMode !== 'ALL' ? deliveryMode : '',
          instructorId,
          sortField: sort.field,
          sortDirection: sort.direction,
          sortRequested: sort.requested,
        })
      : '';

    if (isPublicRequest) {
      const cached = publicCoursesCache.get(cacheKey);
      if (cached.hit) {
        res.setHeader('Cache-Control', PUBLIC_CDN_CACHE_CONTROL);
        return res.json(cached.value);
      }
    }

    const viewer = await courseViewer(res.locals.userId);
    const where: Prisma.CourseWhereInput = { AND: [visibleCourseWhere(viewer)] };
    if (status && status !== 'ALL') where.status = status;
    if (type && type !== 'ALL') where.type = type;
    if (categoryId && categoryId !== 'ALL') where.categoryId = categoryId;
    if (deliveryMode && deliveryMode !== 'ALL' && DELIVERY_MODES.has(deliveryMode)) where.deliveryMode = deliveryMode;
    if (instructorId) where.instructorId = instructorId;
    if (q) {
      // Database không so khớp được tiếng Việt không dấu nên lọc ở server rồi mới phân trang theo id.
      const candidates = await prisma.course.findMany({
        where, select: { id: true, title: true, instructor: true, description: true, tag: true },
      });
      where.id = { in: candidates
        .filter((course) => matchesSearch(q, [course.title, course.instructor, course.description, course.tag]))
        .map((course) => course.id) };
    }

    const findCourses = prisma.course.findMany({
      where,
      include: courseListInclude,
      orderBy: { [sort.field]: sort.direction },
      ...(pagination.enabled ? { skip: pagination.skip, take: pagination.take } : {}),
    });
    if (!pagination.enabled) {
      const payload = await formatCourses(await findCourses, viewer);
      if (isPublicRequest) {
        publicCoursesCache.set(cacheKey, payload);
        res.setHeader('Cache-Control', PUBLIC_CDN_CACHE_CONTROL);
      } else {
        res.setHeader('Cache-Control', 'private, no-store');
      }
      return res.json(payload);
    }

    const [courses, totals, activeCourses, totalEnrollments] = await prisma.$transaction([
      findCourses,
      prisma.course.aggregate({ where, _count: true, _sum: { lessons: true } }),
      prisma.course.count({ where: { AND: [where, { status: 'active' }] } }),
      prisma.enrollment.count({ where: { course: where, accessStatus: 'ACTIVE' } }),
    ], { isolationLevel: 'Serializable' });
    const payload = {
      ...pageResponse(await formatCourses(courses, viewer), pagination, totals._count),
      summary: { activeCourses, totalLessons: totals._sum.lessons ?? 0, totalEnrollments },
    };
    if (isPublicRequest) {
      publicCoursesCache.set(cacheKey, payload);
      res.setHeader('Cache-Control', PUBLIC_CDN_CACHE_CONTROL);
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
    }
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: 'Database error' });
  }
});

app.get('/api/courses/:id', optionalAuthenticateToken, async (req, res) => {
  try {
    const isPublicRequest = !res.locals.userId && !req.headers.authorization;
    res.vary('Authorization, Cookie');
    const id = String(req.params.id);
    const cacheKey = 'detail:' + id;
    const cached = isPublicRequest ? publicCoursesCache.get(cacheKey) : undefined;
    let payload: unknown = cached?.hit ? cached.value : undefined;
    if (!payload) {
      const viewer = await courseViewer(res.locals.userId);
      const found = await prisma.course.findFirst({
        where: { AND: [{ OR: [{ id }, { slug: id }] }, visibleCourseWhere(viewer)] },
        include: courseListInclude,
      });
      if (!found) return res.status(404).json({ error: 'Không tìm thấy khóa học' });
      [payload] = await formatCourses([found], viewer);
      if (isPublicRequest) publicCoursesCache.set(cacheKey, payload);
    }
    res.setHeader('Cache-Control', isPublicRequest ? PUBLIC_CDN_CACHE_CONTROL : 'private, no-store');
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: 'Database error' });
  }
});

app.post('/api/admin/courses', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const { title, instructor, instructorId: bodyInstructorId, type, tag, originalPrice, salePrice, videoDemo, description, curriculum, schedules } = req.body ?? {};
    const tagColor = req.body?.tagColor ?? '';
    const status = req.body?.status || 'active';
    const thumbnail = req.body?.thumbnail ?? '';
    const missing = Object.entries({ title, instructor, type, tag }).filter(([, value]) => !academicText(value)).map(([key]) => key);
    if (missing.length) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ tên khóa học, giảng viên, loại và nhãn.', fields: missing });
    }
    const badPrices = Object.entries({ originalPrice, salePrice }).filter(([, value]) =>
      !(typeof value === 'number' || (typeof value === 'string' && value.trim())) || !Number.isFinite(Number(value)) || Number(value) < 0).map(([key]) => key);
    if (badPrices.length) return res.status(400).json({ error: 'Giá khóa học phải là số từ 0 trở lên.', fields: badPrices });
    if ([tagColor, status, thumbnail].some((value) => typeof value !== 'string')) {
      return res.status(400).json({ error: 'Màu nhãn, trạng thái và ảnh bìa phải là văn bản.' });
    }
    if (schedules && (!Array.isArray(schedules) || schedules.some((s: any) =>
      typeof s?.name !== 'string' || typeof s?.time !== 'string' || typeof s?.meetLink !== 'string'))) {
      return res.status(400).json({ error: 'Mỗi lớp cần có tên, giờ học và link phòng học.' });
    }
    const instructorId = res.locals.userRole === 'INSTRUCTOR' ? res.locals.userId : bodyInstructorId;
    const rawMode = req.body.deliveryMode;
    const deliveryMode = rawMode === undefined || rawMode === null || rawMode === '' ? 'LIVE' : rawMode;
    if (!DELIVERY_MODES.has(deliveryMode)) return res.status(400).json(invalidDeliveryMode);
    const rawCategoryId = typeof req.body?.categoryId === 'string' ? req.body.categoryId.trim() : '';
    const categoryId = rawCategoryId || null;
    if (categoryId) {
      const cat = await prisma.courseCategory.findUnique({ where: { id: categoryId }, select: { id: true } });
      if (!cat) return res.status(400).json({ error: 'Danh mục khóa học không tồn tại.' });
    }
    const rawSlug = typeof req.body?.slug === 'string' ? slugifyVietnamese(req.body.slug) : '';
    const slug = rawSlug || null;
    const newCourse = await scheduleTransaction(async (tx) => {
      const classes = [];
      for (const s of schedules || []) {
        classes.push({
          name: s.name, days: s.days || "", time: s.time, meetLink: s.meetLink,
          ...await classTeacherChange(tx, res.locals, s.teacherId, null),
        });
      }
      return tx.course.create({
        data: {
          title, slug, categoryId, instructor, instructorId, type, tag, tagColor, originalPrice: Number(originalPrice), salePrice: Number(salePrice),
          status, thumbnail, videoDemo, description, deliveryMode,
          curriculum: JSON.stringify(curriculum || []),
          schedules: { create: classes }
        },
        include: { schedules: true, category: { select: { id: true, name: true, slug: true } } }
      });
    });
    academicStudentsCache.clear();
    publicCoursesCache.clear();
    res.json({ success: true, course: { ...newCourse, curriculum: JSON.parse(newCourse.curriculum) } });
  } catch (err) {
    if (err instanceof AcademicHttpError) return academicError(res, err);
    res.status(500).json({ error: 'Lỗi tạo khóa học' });
  }
});

app.put('/api/admin/courses/:id', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const { title, instructor, instructorId, type, tag, tagColor, originalPrice, salePrice, status, thumbnail, videoDemo, description, curriculum, schedules, students, lessons, rating } = req.body;
    
    const course = await prisma.course.findUnique({ where: { id } });
    if (!course) return res.status(404).json({ error: 'Không tìm thấy khóa học' });
    if (res.locals.userRole === 'INSTRUCTOR' && course.instructorId !== res.locals.userId) {
      return res.status(403).json({ error: 'Không có quyền chỉnh sửa khóa học này' });
    }
    const { deliveryMode } = req.body;
    if (deliveryMode !== undefined && !DELIVERY_MODES.has(deliveryMode)) return res.status(400).json(invalidDeliveryMode);
    let nextCategoryId: string | null | undefined = undefined;
    if (req.body.categoryId !== undefined) {
      const rawCat = typeof req.body.categoryId === 'string' ? req.body.categoryId.trim() : '';
      if (rawCat) {
        const cat = await prisma.courseCategory.findUnique({ where: { id: rawCat }, select: { id: true } });
        if (!cat) return res.status(400).json({ error: 'Danh mục khóa học không tồn tại.' });
        nextCategoryId = rawCat;
      } else {
        nextCategoryId = null;
      }
    }
    const nextSlug = req.body.slug !== undefined
      ? (typeof req.body.slug === 'string' && slugifyVietnamese(req.body.slug) ? slugifyVietnamese(req.body.slug) : null)
      : undefined;

    const effectiveInstructorId = res.locals.userRole === 'INSTRUCTOR'
      ? res.locals.userId
      : instructorId;

    const updated = await scheduleTransaction(async (tx) => {
      // Chỉ kiểm trùng lịch cho lớp mới hoặc lớp đổi lịch/giảng viên.
      const rescheduled: string[] = [];
      if (Array.isArray(schedules)) {
        const existingSchedules = await tx.schedule.findMany({ where: { courseId: id } });
        const existingById = new Map(existingSchedules.map((s) => [s.id, s]));
        // Lớp không có trong danh sách được giữ nguyên; xóa lớp chỉ qua DELETE /api/admin/schedules/:id.
        for (const s of schedules) {
          const sid = typeof s?.id === 'string' ? s.id.trim() : '';
          if (sid && existingById.has(sid)) {
            const prev = existingById.get(sid)!;
            if (isForeignClass(res.locals, { teacherId: prev.teacherId, course })) {
              // Lớp của giảng viên khác: gửi lại nguyên trạng thì bỏ qua, đổi bất kỳ trường nào thì từ chối.
              const textFields = ['name', 'days', 'time', 'code', 'semester', 'shiftType', 'room', 'instructorName', 'status', 'note'] as const;
              const changed = textFields.some((key) => typeof s[key] === 'string' && s[key].trim() !== prev[key].trim()) ||
                (typeof s.meetLink === 'string' && s.meetLink.trim() !== '' && s.meetLink.trim() !== prev.meetLink.trim()) ||
                (s.maxStudents !== undefined && Number(s.maxStudents) !== prev.maxStudents) ||
                (s.teacherId !== undefined && (s.teacherId || null) !== prev.teacherId);
              if (changed) throw new AcademicHttpError(403, 'Không có quyền chỉnh sửa lớp của giảng viên khác.');
              continue;
            }
            const teacher = await classTeacherChange(tx, res.locals, s.teacherId, prev);
            const teacherId = teacher.teacherId !== undefined ? teacher.teacherId : prev.teacherId;
            const next = await tx.schedule.update({
              where: { id: sid },
              data: {
                name: typeof s.name === 'string' ? s.name.trim() : prev.name,
                days: typeof s.days === 'string' ? s.days.trim() : prev.days,
                time: typeof s.time === 'string' ? s.time.trim() : prev.time,
                meetLink: typeof s.meetLink === 'string' ? s.meetLink.trim() : prev.meetLink,
                code: typeof s.code === 'string' ? s.code.trim() : prev.code,
                semester: typeof s.semester === 'string' && s.semester.trim() ? s.semester.trim() : prev.semester,
                shiftType: typeof s.shiftType === 'string' && SCHEDULE_SHIFT_TYPES.has(s.shiftType) ? s.shiftType : prev.shiftType,
                room: typeof s.room === 'string' && s.room.trim() ? s.room.trim() : prev.room,
                teacherId,
                instructorName: teacher.instructorName ??
                  (!teacherId && typeof s.instructorName === 'string' ? s.instructorName.trim() : prev.instructorName),
                maxStudents: Number.isInteger(Number(s.maxStudents)) && Number(s.maxStudents) > 0 ? Number(s.maxStudents) : prev.maxStudents,
                status: typeof s.status === 'string' && SCHEDULE_STATUSES.has(s.status) ? s.status : prev.status,
                note: typeof s.note === 'string' ? s.note.trim() : prev.note,
              }
            });
            const moved = next.days !== prev.days.trim() || next.time !== prev.time.trim();
            if (moved && await tx.classSession.findFirst({ where: { scheduleId: sid }, select: { id: true } })) {
              throw new AcademicHttpError(409, 'Vui lòng chỉnh lịch từng buổi trong mục Lập lịch cả khóa.');
            }
            if (moved || next.semester !== prev.semester.trim() || next.instructorName !== prev.instructorName.trim() || next.teacherId !== prev.teacherId ||
                (!activeClassStatus(prev.status) && activeClassStatus(next.status))) {
              rescheduled.push(sid);
            }
          } else {
            const teacher = await classTeacherChange(tx, res.locals, s?.teacherId, null);
            const created = await tx.schedule.create({
              data: {
                courseId: id,
                name: String(s?.name || '').trim() || 'Ca học mới',
                days: String(s?.days || '').trim(),
                time: String(s?.time || '').trim(),
                meetLink: String(s?.meetLink || '').trim(),
                code: typeof s?.code === 'string' ? s.code.trim() : '',
                semester: typeof s?.semester === 'string' && s.semester.trim() ? s.semester.trim() : 'HK1-2026',
                shiftType: typeof s?.shiftType === 'string' && SCHEDULE_SHIFT_TYPES.has(s.shiftType) ? s.shiftType : 'TOI',
                room: typeof s?.room === 'string' && s.room.trim() ? s.room.trim() : 'Online · Google Meet',
                teacherId: teacher.teacherId,
                instructorName: teacher.instructorName ?? (typeof s?.instructorName === 'string' ? s.instructorName.trim() : ''),
                maxStudents: Number.isInteger(Number(s?.maxStudents)) && Number(s?.maxStudents) > 0 ? Number(s.maxStudents) : 30,
                status: typeof s?.status === 'string' && SCHEDULE_STATUSES.has(s.status) ? s.status : 'OPEN',
                note: typeof s?.note === 'string' ? s.note.trim() : '',
              }
            });
            rescheduled.push(created.id);
          }
        }
      }

      const saved = await tx.course.update({
        where: { id },
        data: {
          title,
          ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
          ...(nextCategoryId !== undefined ? { categoryId: nextCategoryId } : {}),
          instructor, instructorId: effectiveInstructorId, type, tag, tagColor, originalPrice: Number(originalPrice), salePrice: Number(salePrice),
          status, thumbnail, videoDemo, description, deliveryMode, students: students ? String(students) : "0", lessons: Number(lessons) || 0, rating: Number(rating) || 5.0, curriculum: JSON.stringify(curriculum || []),
        },
        include: { schedules: true, category: { select: { id: true, name: true, slug: true } } }
      });

      // Kiểm sau khi ghi hết để hai lớp đổi giờ cho nhau không bị chặn oan; lỗi sẽ hoàn tác toàn bộ.
      const today = scheduleClock.format(new Date()).slice(0, 10);
      for (const scheduleId of rescheduled) {
        const current = await tx.schedule.findUniqueOrThrow({ where: { id: scheduleId }, include: timetableInclude });
        if (current.sessions.length) {
          await checkPlannedInstructorConflict(tx, current, today);
          continue;
        }
        const conflict = await detectScheduleConflict(tx, current, scheduleId);
        if (conflict) throw new AcademicHttpError(409, 'Trùng lịch giảng viên với lớp học phần khác.', { conflict });
      }
      return saved;
    });
    academicStudentsCache.clear();
    publicCoursesCache.clear();
    res.json({ success: true, course: { ...updated, curriculum: JSON.parse(updated.curriculum) } });
  } catch (err) {
    if (err instanceof AcademicHttpError) return academicError(res, err);
    res.status(500).json({ error: 'Lỗi cập nhật khóa học' });
  }
});

app.delete('/api/admin/courses/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    await prisma.course.delete({ where: { id: String(req.params.id) } });
    invalidateAdminStatsCache();
    academicStudentsCache.clear();
    publicCoursesCache.clear();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Error' });
  }
});

// --- UNIVERSITY-STYLE SCHEDULE (CA HỌC) MANAGEMENT APIs ---
const SCHEDULE_SHIFT_TYPES = new Set(['SANG', 'CHIEU', 'TOI', 'CUOI_TUAN']);
const SCHEDULE_STATUSES = new Set(['OPEN', 'FULL', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']);

const normalizeScheduleMeetUrl = (raw: unknown): { ok: boolean; value: string } => {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return { ok: true, value: '' };
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, value: '' };
    }
    return { ok: true, value };
  } catch {
    return { ok: false, value: '' };
  }
};

const SCHEDULE_TIMEZONE = 'Asia/Ho_Chi_Minh';
const SCHEDULE_DAY_MS = 86_400_000;
const PRESERVED_SESSION = 'PRESERVED';
const scheduleClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: SCHEDULE_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

const isScheduleDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const parseTimeRangeMinutes = (value: string): [number, number] | null => {
  const match = value.match(/(\d{1,2}):([0-5]\d)\s*[-–]\s*(\d{1,2}):([0-5]\d)/);
  if (!match || Number(match[1]) > 23 || Number(match[3]) > 23) return null;
  const start = Number(match[1]) * 60 + Number(match[2]);
  const end = Number(match[3]) * 60 + Number(match[4]);
  return start < end ? [start, end] : null;
};

const formatScheduleTime = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

const scheduleWeekdays = (days: string): number[] => {
  const normalized = days.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const weekdays = Array.from(normalized.matchAll(/\b(?:thu\s*|t)([2-7])\b/g), (match) => Number(match[1]) - 1);
  if (/\b(?:cn|chu\s*nhat)\b/.test(normalized)) weekdays.push(0);
  return [...new Set(weekdays)];
};

const scheduleExplicitDates = (days: string): string[] => {
  const matches = days.matchAll(/\b(?:\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})\b/g);
  return [...new Set(Array.from(matches, ([date]) => date.includes('/') ? date.split('/').reverse().join('-') : date)
    .filter(isScheduleDate))];
};

type SchedulePattern = { days: string; time: string; startDate: string; endDate: string };
const isWithinScheduleDates = (schedule: SchedulePattern, date: string) =>
  (!schedule.startDate || schedule.startDate <= date) && (!schedule.endDate || date <= schedule.endDate);

const matchesScheduleDate = (schedule: SchedulePattern, date: string) =>
  isWithinScheduleDates(schedule, date) &&
  (scheduleWeekdays(schedule.days).includes(new Date(date).getUTCDay()) || scheduleExplicitDates(schedule.days).includes(date));

const hasScheduleShift = (schedule: SchedulePattern) =>
  Boolean(parseTimeRangeMinutes(schedule.time) && (scheduleWeekdays(schedule.days).length || scheduleExplicitDates(schedule.days).length));

const schedulePatternsOverlap = (a: SchedulePattern, b: SchedulePattern): boolean => {
  const aTime = parseTimeRangeMinutes(a.time);
  const bTime = parseTimeRangeMinutes(b.time);
  if (!aTime || !bTime || aTime[0] >= bTime[1] || bTime[0] >= aTime[1]) return false;
  const start = [a.startDate, b.startDate].sort()[1];
  const end = [a.endDate, b.endDate].filter(Boolean).sort()[0];
  if (start && end && start > end) return false;

  const aDays = scheduleWeekdays(a.days);
  const sharedDays = scheduleWeekdays(b.days).filter((day) => aDays.includes(day));
  if (sharedDays.length) {
    if (!start || !end) return true;
    const startDate = new Date(start);
    if (sharedDays.some((day) => startDate.getTime() + ((day - startDate.getUTCDay() + 7) % 7) * SCHEDULE_DAY_MS <= Date.parse(end))) {
      return true;
    }
  }
  return [...scheduleExplicitDates(a.days), ...scheduleExplicitDates(b.days)]
    .some((date) => matchesScheduleDate(a, date) && matchesScheduleDate(b, date));
};

const validScheduleDateRange = (startDate: string, endDate: string) =>
  (!startDate || isScheduleDate(startDate)) && (!endDate || isScheduleDate(endDate)) &&
  (!startDate || !endDate || startDate <= endDate);

const schedulePublication = (value: string): boolean | undefined =>
  value === 'PUBLISHED' ? true : value === 'DRAFT' ? false : undefined;

async function scheduleTransaction<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>, retryUnique = false): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await prisma.$transaction(operation, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) ||
          (!['P2034', 'P1008', 'P2028'].includes(error.code) && !(retryUnique && error.code === 'P2002')) || attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
    }
  }
}

const CLASS_FULL = { code: 'CLASS_FULL', error: 'Lớp học đã đủ sĩ số. Vui lòng chọn lớp khác.' };

// Phải gọi trong scheduleTransaction để hai yêu cầu đồng thời không cùng lấy chỗ cuối.
async function isClassFull(
  tx: Prisma.TransactionClient, schedule: { id: string; courseId: string; status: string; maxStudents: number },
) {
  if (schedule.status === 'FULL') return true;
  const members = await tx.enrollment.findMany({
    where: { courseId: schedule.courseId, accessStatus: 'ACTIVE' },
    select: { registeredScheduleId: true, registeredScheduleIds: true },
  });
  return members.filter((member) => parseScheduleIds(member).includes(schedule.id)).length >= schedule.maxStudents;
}

const academicText = (value: unknown) => typeof value === 'string' ? value.trim() : '';

function nextAcademicNumber(codes: (string | null)[], prefix: string) {
  let max = 0;
  for (const code of codes) {
    const normalized = code?.toUpperCase();
    if (!normalized?.startsWith(prefix + '-')) continue;
    const suffix = normalized.slice(prefix.length + 1);
    if (/^\d+$/.test(suffix) && Number.isSafeInteger(Number(suffix))) max = Math.max(max, Number(suffix));
  }
  return max + 1;
}

async function createUserWithStudentCode(data: Prisma.UserUncheckedCreateInput) {
  return scheduleTransaction(async (tx) => {
    const studentCode = await generateUniqueSixDigitStudentCode(tx);
    return tx.user.create({ data: { ...data, studentCode } });
  }, true);
}

async function getNextClassCodes(client: Prisma.TransactionClient, prefix: string, count: number) {
  const rows = await client.schedule.findMany({ select: { code: true } });
  const first = nextAcademicNumber(rows.map((row) => row.code), prefix);
  return Array.from({ length: count }, (_, index) => prefix + '-' + String(first + index).padStart(2, '0'));
}

function getCoursePrefix(course: { codePrefix: string; title: string }) {
  return (course.codePrefix || course.title).toUpperCase().normalize('NFD').replace(/Đ/g, 'D')
    .replace(/[^A-Z0-9]/g, '').slice(0, 20) || 'LOP';
}

class AcademicHttpError extends Error {
  constructor(readonly status: number, message: string, readonly details: Record<string, unknown> = {}) {
    super(message);
  }
}

function academicError(res: Response, error: unknown) {
  if (error instanceof AcademicHttpError) {
    return res.status(error.status).json({ error: error.message, ...error.details });
  }
  console.error('Academic portal error:', error);
  return res.status(500).json({ error: 'Không thể xử lý yêu cầu học vụ.' });
}

function requireCourseOwnership(locals: { userRole?: string; userId?: string }, instructorId: string | null) {
  if (locals.userRole === 'INSTRUCTOR' && instructorId !== locals.userId) {
    throw new AcademicHttpError(403, 'Không có quyền quản lý lớp hoặc khóa học này.');
  }
}

// Giảng viên chỉ thao tác trên khóa mình phụ trách; khóa chưa gán giảng viên thuộc về admin.
const isForeignInstructor = (locals: { userRole?: string; userId?: string }, instructorId?: string | null) =>
  locals.userRole === 'INSTRUCTOR' && (!instructorId || instructorId !== locals.userId);
const ownedCourseIds = async (userId: string) =>
  (await prisma.course.findMany({ where: { instructorId: userId }, select: { id: true } })).map((course) => course.id);
const isForeignCourseId = async (locals: { userRole?: string; userId?: string }, courseId: string) =>
  locals.userRole === 'INSTRUCTOR' &&
  isForeignInstructor(locals, (await prisma.course.findUnique({ where: { id: courseId }, select: { instructorId: true } }))?.instructorId);

// Giảng viên hiệu lực của lớp: teacherId, nếu trống thì giảng viên phụ trách khóa. Quyền theo lớp dựa vào đây.
type ClassTeacherRef = { teacherId: string | null; course: { instructorId: string | null } };
const classTeacherId = (schedule: ClassTeacherRef) => schedule.teacherId ?? schedule.course.instructorId;
const isForeignClass = (locals: { userRole?: string; userId?: string }, schedule: ClassTeacherRef) =>
  isForeignInstructor(locals, classTeacherId(schedule));
function requireClassAccess(locals: { userRole?: string; userId?: string }, schedule: ClassTeacherRef) {
  if (isForeignClass(locals, schedule)) throw new AcademicHttpError(403, 'Không có quyền quản lý lớp học phần này.');
}
const taughtClassWhere = (userId: string): Prisma.ScheduleWhereInput => ({
  OR: [{ teacherId: userId }, { teacherId: null, course: { instructorId: userId } }],
});

// Phạm vi của một giảng viên: khóa phụ trách, lớp mình dạy và lớp của người khác trong các khóa liên quan.
async function instructorScope(userId: string, client: Prisma.TransactionClient = prisma) {
  const courses = await client.course.findMany({
    where: { OR: [{ instructorId: userId }, { schedules: { some: { teacherId: userId } } }] },
    select: { id: true, instructorId: true, schedules: { select: { id: true, teacherId: true } } },
  });
  const owned = new Set<string>();
  const taught = new Set<string>();
  const foreign = new Set<string>();
  const courseIds = new Set<string>();
  for (const course of courses) {
    if (course.instructorId === userId) {
      owned.add(course.id);
      courseIds.add(course.id);
    }
    for (const schedule of course.schedules) {
      if (classTeacherId({ teacherId: schedule.teacherId, course }) === userId) {
        taught.add(schedule.id);
        courseIds.add(course.id);
      } else {
        foreign.add(schedule.id);
      }
    }
  }
  // Thấy học viên của lớp mình; khóa mình phụ trách thì thêm học viên không thuộc lớp của người khác.
  const sees = (enrollment: { courseId: string; registeredScheduleId: string | null; registeredScheduleIds: string }) => {
    const ids = parseScheduleIds(enrollment);
    return ids.some((id) => taught.has(id)) || (owned.has(enrollment.courseId) && !ids.some((id) => foreign.has(id)));
  };
  return { owned, taught, foreign, courseIds, sees };
}

// Video, đơn xin vắng: gắn lớp thì theo giảng viên của lớp, không gắn lớp thì theo giảng viên khóa.
async function isForeignTarget(
  locals: { userRole?: string; userId?: string }, courseId: string, scheduleId: string | null,
) {
  if (locals.userRole !== 'INSTRUCTOR') return false;
  if (scheduleId) {
    const schedule = await prisma.schedule.findUnique({
      where: { id: scheduleId }, include: { course: { select: { instructorId: true } } },
    });
    if (schedule) return isForeignClass(locals, schedule);
  }
  return isForeignCourseId(locals, courseId);
}

// teacherId trong body: không gửi = giữ nguyên; null/rỗng = về giảng viên của khóa; ghi kèm instructorName.
async function classTeacherChange(
  tx: Prisma.TransactionClient, locals: { userRole?: string; userId?: string }, raw: unknown,
  current: { teacherId: string | null } | null,
): Promise<{ teacherId?: string | null; instructorName?: string }> {
  if (raw === undefined) return {};
  if (raw !== null && typeof raw !== 'string') throw new AcademicHttpError(400, 'Giảng viên của lớp không hợp lệ.');
  const teacherId = (typeof raw === 'string' && raw.trim()) || null;
  if (teacherId === (current?.teacherId ?? null)) return {};
  if (locals.userRole === 'INSTRUCTOR' && !(current === null && teacherId === locals.userId)) {
    throw new AcademicHttpError(403, 'Chỉ quản trị viên được phân công giảng viên cho lớp.');
  }
  if (!teacherId) return { teacherId: null, instructorName: '' };
  const teacher = await tx.user.findUnique({ where: { id: teacherId }, select: { name: true, role: true } });
  if (teacher?.role !== 'INSTRUCTOR') throw new AcademicHttpError(400, 'Giảng viên của lớp phải là tài khoản giảng viên.');
  return { teacherId, instructorName: teacher.name };
}

const DELIVERY_MODES = new Set(['SELF_PACED', 'LIVE', 'BLENDED']);
const invalidDeliveryMode = { error: 'Hình thức học không hợp lệ (SELF_PACED, LIVE, BLENDED).' };

app.get('/api/admin/instructors', authenticateToken, requireAdmin, async (_req, res) => {
  try {
    const instructors = await prisma.user.findMany({
      where: { role: 'INSTRUCTOR' }, select: { id: true, name: true, email: true }, orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    res.set('Cache-Control', 'private, no-store');
    res.json({ instructors });
  } catch (err) {
    console.error('GET /api/admin/instructors error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách giảng viên.' });
  }
});

app.get('/api/admin/schedules/preview-codes', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const courseId = getQueryString(req.query.courseId);
    const count = Number(getQueryString(req.query.count) || 1);
    if (!courseId || !Number.isInteger(count) || count < 1 || count > 100) {
      throw new AcademicHttpError(400, 'Vui lòng chọn khóa học và số lớp từ 1 đến 100.');
    }
    const course = await prisma.course.findUnique({ where: { id: courseId } });
    if (!course) throw new AcademicHttpError(404, 'Không tìm thấy khóa học.');
    requireCourseOwnership(res.locals, course.instructorId);
    const coursePrefix = getCoursePrefix(course);
    res.json({ coursePrefix, nextCodes: await getNextClassCodes(prisma, coursePrefix, count) });
  } catch (error) {
    academicError(res, error);
  }
});

app.post('/api/admin/schedules/batch', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const body = req.body || {};
    const courseId = academicText(body.courseId);
    const count = Number(body.count);
    const maxStudents = body.maxStudents == null || body.maxStudents === '' ? 30 : Number(body.maxStudents);
    const startDate = academicText(body.startDate);
    const meet = normalizeScheduleMeetUrl(body.meetLink);
    if (!courseId || !Number.isInteger(count) || count < 1 || count > 100 ||
        !Number.isInteger(maxStudents) || maxStudents < 1 || maxStudents > 500 ||
        (startDate && !isScheduleDate(startDate)) || !meet.ok) {
      throw new AcademicHttpError(400, 'Khóa học, số lớp, sĩ số, ngày bắt đầu hoặc link học không hợp lệ.');
    }
    const created = await scheduleTransaction(async (tx) => {
      const course = await tx.course.findUnique({ where: { id: courseId } });
      if (!course) throw new AcademicHttpError(404, 'Không tìm thấy khóa học.');
      requireCourseOwnership(res.locals, course.instructorId);
      const teacher = await classTeacherChange(tx, res.locals, body.teacherId, null);
      const codes = await getNextClassCodes(tx, getCoursePrefix(course), count);
      const schedules = [];
      for (const code of codes) {
        schedules.push(await tx.schedule.create({
          data: {
            courseId, code, name: course.title + ' · ' + code, startDate, time: '', maxStudents,
            semester: academicText(body.semester) || 'HK1-2026', teacherId: teacher.teacherId,
            instructorName: teacher.instructorName ?? academicText(body.instructorName),
            room: academicText(body.room) || 'Online · Google Meet', meetLink: meet.value, note: academicText(body.note),
          },
        }));
      }
      return schedules;
    }, true);
    academicStudentsCache.clear();
    publicCoursesCache.clear();
    res.status(201).json({ success: true, created });
  } catch (error) {
    academicError(res, error);
  }
});

async function detectScheduleConflict(
  tx: Prisma.TransactionClient,
  candidate: SchedulePattern & TeacherSlot & { semester: string; status: string },
  excludeId?: string
) {
  if (['CANCELLED', 'COMPLETED'].includes(candidate.status)) return null;
  const peers = await tx.schedule.findMany({
    where: {
      semester: candidate.semester,
      status: { notIn: ['CANCELLED', 'COMPLETED'] },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: {
      id: true, courseId: true, code: true, name: true, days: true, time: true, startDate: true, endDate: true, instructorName: true,
      teacherId: true,
      course: { select: { instructor: true, instructorId: true } },
    },
  });
  const conflict = peers.find((peer) => sameScheduleInstructor(candidate, peer) && schedulePatternsOverlap(candidate, peer));
  if (!conflict) return null;
  const { course: _course, instructorName: _instructorName, teacherId: _teacherId, ...details } = conflict;
  return { ...details, scheduleId: conflict.id };
}

app.get('/api/admin/schedules', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const isInstructor = res.locals.userRole === 'INSTRUCTOR';
    const userId = res.locals.userId;

    const courseIdFilter = getQueryString(req.query.courseId);
    const semesterFilter = getQueryString(req.query.semester);
    const shiftTypeFilter = getQueryString(req.query.shiftType);
    const statusFilter = getQueryString(req.query.status);
    const scheduleIdFilter = getQueryString(req.query.scheduleId);
    const publication = schedulePublication(getQueryString(req.query.publishStatus));
    const search = getQueryString(req.query.search).toLowerCase();

    const scope = isInstructor ? await instructorScope(userId) : null;
    const scopedCourses = await prisma.course.findMany({
      where: scope ? { id: { in: [...scope.courseIds] } } : undefined,
      select: { id: true, title: true, instructor: true, instructorId: true, status: true },
      orderBy: { createdAt: 'desc' },
    });
    const allowedCourseIds = scopedCourses.map((c) => c.id);

    const baseWhere: Prisma.ScheduleWhereInput = isInstructor ? taughtClassWhere(userId) : {};

    const [allScopedSchedules, enrollments] = await Promise.all([
      prisma.schedule.findMany({
        where: baseWhere,
        include: {
          course: { select: { id: true, title: true, instructor: true, instructorId: true, tag: true, status: true } },
          overrides: { where: { type: { not: PRESERVED_SESSION } }, orderBy: { sessionDate: 'asc' } },
          _count: { select: { sessions: true } },
        },
        orderBy: [{ semester: 'desc' }, { createdAt: 'desc' }],
      }),
      prisma.enrollment.findMany({
        where: isInstructor ? { courseId: { in: allowedCourseIds }, accessStatus: 'ACTIVE' } : { accessStatus: 'ACTIVE' },
        select: { courseId: true, registeredScheduleId: true, registeredScheduleIds: true },
      }).then((rows) => scope ? rows.filter(scope.sees) : rows),
    ]);

    const enrolledCountBySchedule = new Map<string, number>();
    let unassignedStudentsCount = 0;
    for (const enr of enrollments) {
      const sids = parseScheduleIds(enr);
      if (sids.length === 0) {
        unassignedStudentsCount += 1;
      } else {
        for (const sid of sids) {
          enrolledCountBySchedule.set(sid, (enrolledCountBySchedule.get(sid) || 0) + 1);
        }
      }
    }

    const summary = {
      total: allScopedSchedules.length,
      open: 0,
      full: 0,
      inProgress: 0,
      completed: 0,
      cancelled: 0,
      published: 0,
      draft: 0,
      needsClassAssignment: 0,
      unassignedStudentsCount,
      totalEnrolled: 0,
      byShift: { SANG: 0, CHIEU: 0, TOI: 0, CUOI_TUAN: 0 } as Record<string, number>,
    };
    const semesterSet = new Set<string>();

    const today = scheduleClock.format(new Date()).slice(0, 10);
    const enrichedAll = allScopedSchedules.map(({ _count, ...s }) => {
      const enrolledCount = enrolledCountBySchedule.get(s.id) || 0;
      const maxStudents = s.maxStudents || 30;
      const availableSlots = Math.max(0, maxStudents - enrolledCount);
      if (s.semester) semesterSet.add(s.semester);

      if (s.status === 'OPEN') summary.open += 1;
      else if (s.status === 'FULL') summary.full += 1;
      else if (s.status === 'IN_PROGRESS') summary.inProgress += 1;
      else if (s.status === 'COMPLETED') summary.completed += 1;
      else if (s.status === 'CANCELLED') summary.cancelled += 1;

      if (s.isPublished) summary.published += 1;
      else summary.draft += 1;
      const needsClassAssignment = !s.code.trim() || !s.days.trim() || !s.time.trim();
      if (needsClassAssignment) summary.needsClassAssignment += 1;

      summary.totalEnrolled += enrolledCount;
      if (s.shiftType in summary.byShift) {
        summary.byShift[s.shiftType] += 1;
      }

      return {
        ...s,
        needsClassAssignment,
        scheduleState: s.isPublished ? 'PUBLISHED' : _count.sessions || hasScheduleShift(s) ? 'DRAFT' : 'UNSCHEDULED',
        sessionCount: _count.sessions,
        isOverduePublish: !s.isPublished && Boolean(s.startDate) && s.startDate <= today,
        effectiveInstructor: s.instructorName || s.course?.instructor || '',
        enrolledCount,
        availableSlots,
      };
    });

    const filtered = enrichedAll.filter((s) => {
      if (scheduleIdFilter && scheduleIdFilter !== 'ALL' && s.id !== scheduleIdFilter) return false;
      if (publication !== undefined && s.isPublished !== publication) return false;
      if (courseIdFilter && courseIdFilter !== 'ALL' && s.courseId !== courseIdFilter) return false;
      if (semesterFilter && semesterFilter !== 'ALL' && s.semester !== semesterFilter) return false;
      if (shiftTypeFilter && shiftTypeFilter !== 'ALL' && s.shiftType !== shiftTypeFilter) return false;
      if (statusFilter && statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (search) {
        const hay = [
          s.code,
          s.name,
          s.days,
          s.time,
          s.room,
          s.semester,
          s.effectiveInstructor,
          s.course?.title || '',
          s.note,
        ].join(' ').toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const pagination = parsePagination(req.query);
    const semesters = Array.from(semesterSet).sort((a, b) => b.localeCompare(a));

    if (pagination.enabled) {
      const items = filtered.slice(pagination.skip, pagination.skip + pagination.take);
      return res.json({
        ...pageResponse(items, pagination, filtered.length),
        schedules: items,
        courses: scopedCourses,
        semesters,
        summary,
      });
    }

    res.json({
      items: filtered,
      total: filtered.length,
      schedules: filtered,
      courses: scopedCourses,
      semesters,
      summary,
    });
  } catch (err) {
    console.error('GET /api/admin/schedules error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách ca học.' });
  }
});

app.post('/api/admin/schedules', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const {
      courseId,
      code,
      name,
      semester,
      shiftType,
      days,
      startDate,
      endDate,
      time,
      room,
      meetLink,
      instructorName,
      maxStudents,
      status,
      note,
    } = req.body;

    const cleanCourseId = String(courseId || '').trim();
    const cleanName = String(name || '').trim();
    const cleanTime = String(time || '').trim();
    const cleanDays = String(days || '').trim();
    const cleanStartDate = String(startDate ?? '').trim();
    const cleanEndDate = String(endDate ?? '').trim();
    if (!cleanCourseId || !cleanName || !cleanTime) {
      return res.status(400).json({ error: 'Vui lòng nhập đầy đủ khóa học, tên ca học và khung giờ.' });
    }

    const course = await prisma.course.findUnique({ where: { id: cleanCourseId } });
    if (!course) return res.status(404).json({ error: 'Không tìm thấy khóa học.' });
    if (res.locals.userRole === 'INSTRUCTOR' && course.instructorId !== res.locals.userId) {
      return res.status(403).json({ error: 'Bạn chỉ có quyền tạo ca học cho khóa học mình phụ trách.' });
    }

    const cleanShiftType = typeof shiftType === 'string' && shiftType.trim() ? shiftType.trim().toUpperCase() : 'TOI';
    if (!SCHEDULE_SHIFT_TYPES.has(cleanShiftType)) {
      return res.status(400).json({ error: 'Khung ca học không hợp lệ (SANG, CHIEU, TOI, CUOI_TUAN).' });
    }

    const cleanStatus = typeof status === 'string' && status.trim() ? status.trim().toUpperCase() : 'OPEN';
    if (!SCHEDULE_STATUSES.has(cleanStatus)) {
      return res.status(400).json({ error: 'Trạng thái ca học không hợp lệ.' });
    }

    const parsedMax = maxStudents === undefined || maxStudents === '' ? 30 : Number(maxStudents);
    if (!Number.isInteger(parsedMax) || parsedMax < 1 || parsedMax > 500) {
      return res.status(400).json({ error: 'Sĩ số tối đa phải là số nguyên từ 1 đến 500.' });
    }

    const urlCheck = normalizeScheduleMeetUrl(meetLink);
    if (!urlCheck.ok) {
      return res.status(400).json({ error: 'Link phòng học phải bắt đầu bằng http:// hoặc https://.' });
    }

    const requestedCode = String(code || '').trim().toUpperCase();
    const cleanSemester = String(semester || '').trim() || 'HK1-2026';
    const cleanRoom = String(room || '').trim() || 'Online · Google Meet';
    const cleanInstructor = String(instructorName || '').trim();
    const cleanNote = String(note || '').trim();

    if (!validScheduleDateRange(cleanStartDate, cleanEndDate)) {
      return res.status(400).json({ error: 'Ngày bắt đầu và kết thúc phải hợp lệ (YYYY-MM-DD) và đúng thứ tự.' });
    }

    const result = await scheduleTransaction(async (tx) => {
      const cleanCode = requestedCode || (await getNextClassCodes(tx, 'CA', 1))[0];
      if (requestedCode && await tx.schedule.findFirst({ where: { code: requestedCode }, select: { id: true } })) {
        throw new AcademicHttpError(409, 'Mã lớp đã tồn tại.');
      }
      const teacher = await classTeacherChange(tx, res.locals, req.body.teacherId, null);
      const className = teacher.instructorName ?? cleanInstructor;
      const conflict = await detectScheduleConflict(tx, {
        courseId: cleanCourseId, semester: cleanSemester, days: cleanDays, time: cleanTime,
        startDate: cleanStartDate, endDate: cleanEndDate, instructorName: className,
        teacherId: teacher.teacherId ?? null, course, status: cleanStatus,
      });
      if (conflict) return { conflict };
      const schedule = await tx.schedule.create({
        data: {
          courseId: cleanCourseId,
          code: cleanCode,
          name: cleanName,
          semester: cleanSemester,
          shiftType: cleanShiftType,
          days: cleanDays,
          startDate: cleanStartDate,
          endDate: cleanEndDate,
          time: cleanTime,
          room: cleanRoom,
          meetLink: urlCheck.value,
          teacherId: teacher.teacherId,
          instructorName: className,
          maxStudents: parsedMax,
          status: cleanStatus,
          note: cleanNote,
        },
        include: {
          course: { select: { id: true, title: true, instructor: true, instructorId: true, tag: true, status: true } },
        },
      });
      return { schedule };
    }, true);
    if (result.conflict) {
      return res.status(409).json({ error: 'Trùng lịch giảng viên với lớp học phần khác.', conflict: result.conflict });
    }

    const created = result.schedule;
    academicStudentsCache.clear();
    publicCoursesCache.clear();

    res.status(201).json({
      success: true,
      schedule: {
        ...created,
        effectiveInstructor: created.instructorName || created.course?.instructor || '',
        enrolledCount: 0,
        availableSlots: created.maxStudents,
      },
      conflictWarning: null,
    });
  } catch (err) {
    if (err instanceof AcademicHttpError) return academicError(res, err);
    console.error('POST /api/admin/schedules error:', err);
    res.status(500).json({ error: 'Không thể tạo ca học mới.' });
  }
});

app.put('/api/admin/schedules/:id', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.schedule.findUnique({
      where: { id },
      include: { course: { select: { id: true, title: true, instructor: true, instructorId: true } } },
    });
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy ca học.' });
    if (isForeignClass(res.locals, existing)) {
      return res.status(403).json({ error: 'Không có quyền chỉnh sửa ca học này.' });
    }

    const {
      courseId,
      code,
      name,
      semester,
      shiftType,
      days,
      startDate,
      endDate,
      time,
      room,
      meetLink,
      instructorName,
      maxStudents,
      status,
      note,
    } = req.body;

    let targetCourseId = existing.courseId;
    let targetCourse = existing.course;
    if (courseId && String(courseId).trim() !== existing.courseId) {
      const nextCourse = await prisma.course.findUnique({ where: { id: String(courseId).trim() } });
      if (!nextCourse) return res.status(404).json({ error: 'Khóa học đích không tồn tại.' });
      if (res.locals.userRole === 'INSTRUCTOR' && nextCourse.instructorId !== res.locals.userId) {
        return res.status(403).json({ error: 'Không có quyền chuyển ca sang khóa học này.' });
      }
      targetCourseId = nextCourse.id;
      targetCourse = nextCourse;
    }

    const cleanName = name !== undefined ? String(name).trim() : existing.name;
    const cleanTime = time !== undefined ? String(time).trim() : existing.time;
    if (!cleanName || (!cleanTime && existing.time.trim())) {
      return res.status(400).json({ error: 'Tên ca học và khung giờ không được để trống.' });
    }

    const cleanShiftType = shiftType !== undefined ? String(shiftType).trim().toUpperCase() : existing.shiftType;
    if (!SCHEDULE_SHIFT_TYPES.has(cleanShiftType)) {
      return res.status(400).json({ error: 'Khung ca học không hợp lệ (SANG, CHIEU, TOI, CUOI_TUAN).' });
    }

    const cleanStatus = status !== undefined ? String(status).trim().toUpperCase() : existing.status;
    if (!SCHEDULE_STATUSES.has(cleanStatus)) {
      return res.status(400).json({ error: 'Trạng thái ca học không hợp lệ.' });
    }

    const parsedMax = maxStudents !== undefined && maxStudents !== '' ? Number(maxStudents) : existing.maxStudents;
    if (!Number.isInteger(parsedMax) || parsedMax < 1 || parsedMax > 500) {
      return res.status(400).json({ error: 'Sĩ số tối đa phải là số nguyên từ 1 đến 500.' });
    }

    const urlCheck = meetLink !== undefined ? normalizeScheduleMeetUrl(meetLink) : { ok: true, value: existing.meetLink };
    if (!urlCheck.ok) {
      return res.status(400).json({ error: 'Link phòng học phải bắt đầu bằng http:// hoặc https://.' });
    }

    const cleanSemester = semester !== undefined ? (String(semester).trim() || 'HK1-2026') : existing.semester;
    const cleanDays = days !== undefined ? String(days).trim() : existing.days;
    const cleanStartDate = startDate !== undefined ? String(startDate ?? '').trim() : existing.startDate;
    const cleanEndDate = endDate !== undefined ? String(endDate ?? '').trim() : existing.endDate;
    const cleanInstructor = instructorName !== undefined ? String(instructorName).trim() : existing.instructorName;

    if (!validScheduleDateRange(cleanStartDate, cleanEndDate)) {
      return res.status(400).json({ error: 'Ngày bắt đầu và kết thúc phải hợp lệ (YYYY-MM-DD) và đúng thứ tự.' });
    }

    const result = await scheduleTransaction(async (tx) => {
      const current = await tx.schedule.findUniqueOrThrow({ where: { id }, include: timetableInclude });
      requireClassAccess(res.locals, current);
      const teacher = await classTeacherChange(tx, res.locals, req.body.teacherId, current);
      const teacherId = teacher.teacherId !== undefined ? teacher.teacherId : current.teacherId;
      const className = teacher.instructorName ?? (teacherId ? current.instructorName : cleanInstructor);
      const initialCode = !current.code.trim() ? academicText(code).toUpperCase() : '';
      if (initialCode && await tx.schedule.findFirst({ where: { code: initialCode }, select: { id: true } })) {
        throw new AcademicHttpError(409, 'Mã lớp đã tồn tại.');
      }
      if (targetCourseId !== current.courseId && (current.sessions.length ||
          await tx.classAssignment.findFirst({ where: { scheduleId: id }, select: { id: true } }))) {
        throw new AcademicHttpError(409, 'Không thể đổi khóa học của lớp đã lập lịch hoặc giao bài.');
      }
      if (current.sessions.length) {
        if (cleanDays !== existing.days || cleanTime !== existing.time ||
            cleanStartDate !== existing.startDate || cleanEndDate !== existing.endDate) {
          throw new AcademicHttpError(409, 'Vui lòng chỉnh lịch từng buổi trong mục Lập lịch cả khóa.');
        }
        await checkPlannedInstructorConflict(tx, { ...current, teacherId, instructorName: className, status: cleanStatus },
          scheduleClock.format(new Date()).slice(0, 10));
      }
      const conflict = current.sessions.length ? null : await detectScheduleConflict(tx, {
        courseId: targetCourseId, semester: cleanSemester, days: cleanDays, time: cleanTime,
        startDate: cleanStartDate, endDate: cleanEndDate, instructorName: className,
        teacherId, course: targetCourse, status: cleanStatus,
      }, id);
      if (conflict) return { conflict };
      const schedule = await tx.schedule.update({
        where: { id },
        data: {
          courseId: targetCourseId,
          ...(initialCode ? { code: initialCode } : {}),
          name: cleanName,
          semester: cleanSemester,
          shiftType: cleanShiftType,
          days: cleanDays,
          startDate: cleanStartDate,
          endDate: cleanEndDate,
          time: cleanTime,
          room: room !== undefined ? (String(room).trim() || 'Online · Google Meet') : existing.room,
          meetLink: urlCheck.value,
          teacherId,
          instructorName: className,
          maxStudents: parsedMax,
          status: cleanStatus,
          note: note !== undefined ? String(note).trim() : existing.note,
        },
        include: {
          course: { select: { id: true, title: true, instructor: true, instructorId: true, tag: true, status: true } },
        },
      });
      return { schedule };
    });
    if (result.conflict) {
      return res.status(409).json({ error: 'Trùng lịch giảng viên với lớp học phần khác.', conflict: result.conflict });
    }

    const updated = result.schedule;
    academicStudentsCache.clear();
    publicCoursesCache.clear();

    res.json({
      success: true,
      schedule: {
        ...updated,
        effectiveInstructor: updated.instructorName || updated.course?.instructor || '',
      },
      conflictWarning: null,
    });
  } catch (err) {
    if (err instanceof AcademicHttpError) return academicError(res, err);
    console.error('PUT /api/admin/schedules/:id error:', err);
    res.status(500).json({ error: 'Không thể cập nhật ca học.' });
  }
});

app.patch('/api/admin/schedules/:id/status', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const nextStatus = String(req.body?.status || '').trim().toUpperCase();
    if (!SCHEDULE_STATUSES.has(nextStatus)) {
      return res.status(400).json({ error: 'Trạng thái ca học không hợp lệ (OPEN, FULL, IN_PROGRESS, COMPLETED, CANCELLED).' });
    }

    const existing = await prisma.schedule.findUnique({
      where: { id },
      include: { course: { select: { instructorId: true } } },
    });
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy ca học.' });
    if (isForeignClass(res.locals, existing)) {
      return res.status(403).json({ error: 'Không có quyền đổi trạng thái ca học này.' });
    }

    const updated = await prisma.schedule.update({
      where: { id },
      data: { status: nextStatus },
    });

    academicStudentsCache.clear();
    publicCoursesCache.clear();

    res.json({ success: true, schedule: updated });
  } catch (err) {
    console.error('PATCH /api/admin/schedules/:id/status error:', err);
    res.status(500).json({ error: 'Không thể cập nhật trạng thái ca học.' });
  }
});

app.delete('/api/admin/schedules/:id', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const force = req.query.force === 'true';

    const existing = await prisma.schedule.findUnique({
      where: { id },
      include: { course: { select: { instructorId: true } } },
    });
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy ca học.' });
    if (isForeignClass(res.locals, existing)) {
      return res.status(403).json({ error: 'Không có quyền xóa ca học này.' });
    }

    const courseEnrollments = await prisma.enrollment.findMany({
      where: { courseId: existing.courseId },
      select: { id: true, registeredScheduleId: true, registeredScheduleIds: true },
    });
    const affected = courseEnrollments.filter((enr) => parseScheduleIds(enr).includes(id));

    // Điểm danh và bài nộp bị xóa theo lớp (cascade) nên cũng phải xác nhận bắt buộc.
    const [attendanceCount, submissionCount] = await Promise.all([
      prisma.sessionAttendance.count({ where: { scheduleId: id } }),
      prisma.assignmentSubmission.count({ where: { assignment: { scheduleId: id } } }),
    ]);

    if ((affected.length > 0 || attendanceCount > 0 || submissionCount > 0) && !force) {
      const records = [
        attendanceCount ? `${attendanceCount} lượt điểm danh` : '',
        submissionCount ? `${submissionCount} bài nộp` : '',
      ].filter(Boolean).join(', ');
      return res.status(409).json({
        error: records
          ? `Ca học đang có ${affected.length ? `${affected.length} học viên đăng ký, ` : ''}${records}. Xác nhận xóa bắt buộc sẽ xóa vĩnh viễn dữ liệu này.`
          : `Ca học đang có ${affected.length} học viên đăng ký. Xác nhận xóa bắt buộc để gỡ lịch của các học viên này.`,
        enrolledCount: affected.length,
        attendanceCount,
        submissionCount,
        requiresForce: true,
      });
    }

    await scheduleTransaction(async (tx) => {
      // Đọc lại trong giao dịch để không ghi đè thay đổi xếp lớp vừa xảy ra.
      const rows = await tx.enrollment.findMany({
        where: { courseId: existing.courseId },
        select: { id: true, registeredScheduleId: true, registeredScheduleIds: true },
      });
      for (const enr of rows.filter((row) => parseScheduleIds(row).includes(id))) {
        const remaining = parseScheduleIds(enr).filter((sid) => sid !== id);
        await tx.enrollment.update({
          where: { id: enr.id },
          data: {
            registeredScheduleId: remaining[0] || null,
            registeredScheduleIds: JSON.stringify(remaining),
          },
        });
      }
      await tx.schedule.delete({ where: { id } });
    });

    academicStudentsCache.clear();
    publicCoursesCache.clear();

    res.json({ success: true, removedFromEnrollments: affected.length });
  } catch (err) {
    console.error('DELETE /api/admin/schedules/:id error:', err);
    res.status(500).json({ error: 'Không thể xóa ca học.' });
  }
});

app.get('/api/admin/schedules/:id/students', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const schedule = await prisma.schedule.findUnique({
      where: { id },
      include: {
        course: { select: { id: true, title: true, instructor: true, instructorId: true } },
      },
    });
    if (!schedule) return res.status(404).json({ error: 'Không tìm thấy ca học.' });
    if (isForeignClass(res.locals, schedule)) {
      return res.status(403).json({ error: 'Không có quyền xem danh sách học viên của ca này.' });
    }
    const scope = res.locals.userRole === 'INSTRUCTOR' ? await instructorScope(res.locals.userId) : null;

    const enrollments = await prisma.enrollment.findMany({
      where: { courseId: schedule.courseId, accessStatus: 'ACTIVE' },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true, studentCode: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const students = enrollments
      .filter((enr) => parseScheduleIds(enr).includes(id))
      .map((enr) => ({
        id: enr.user.id,
        enrollmentId: enr.id,
        name: enr.user.name,
        email: enr.user.email,
        studentCode: enr.user.studentCode,
        phone: enr.user.phone || '',
        enrolledAt: enr.createdAt,
      }));

    const assignedUserIds = new Set(students.map((s) => s.id));
    const availableStudents = enrollments
      .filter((enr) => !assignedUserIds.has(enr.user.id) && (!scope || scope.sees(enr)))
      .map(({ user }) => ({ id: user.id, name: user.name, email: user.email, studentCode: user.studentCode, phone: user.phone || '' }));

    res.json({
      schedule: {
        ...schedule,
        effectiveInstructor: schedule.instructorName || schedule.course?.instructor || '',
        enrolledCount: students.length,
        availableSlots: Math.max(0, (schedule.maxStudents || 30) - students.length),
      },
      students,
      availableStudents,
    });
  } catch (err) {
    console.error('GET /api/admin/schedules/:id/students error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách học viên của ca học.' });
  }
});

app.post('/api/admin/schedules/:id/assign-students', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const { userIds, notifyEmail, replaceExisting } = req.body;
    const cleanUserIds = Array.from(
      new Set((Array.isArray(userIds) ? userIds : []).map((uid: unknown) => String(uid || '').trim()).filter(Boolean))
    );
    if (cleanUserIds.length === 0) {
      return res.status(400).json({ error: 'Vui lòng chọn ít nhất một học viên để xếp vào ca học.' });
    }

    const result = await scheduleTransaction(async (tx) => {
      const schedule = await tx.schedule.findUnique({
        where: { id },
        include: timetableInclude,
      });
      if (!schedule) return { status: 404, error: 'Không tìm thấy ca học.' };
      if (isForeignClass(res.locals, schedule)) {
        return { status: 403, error: 'Không có quyền xếp học viên vào ca học này.' };
      }
      const scope = res.locals.userRole === 'INSTRUCTOR' ? await instructorScope(res.locals.userId, tx) : null;
      if (['CANCELLED', 'COMPLETED'].includes(schedule.status)) {
        return { status: 400, error: 'Ca học này đã kết thúc hoặc bị hủy, không thể xếp thêm học viên.' };
      }

      const [students, enrollments, members, actor] = await Promise.all([
        tx.user.findMany({ where: { id: { in: cleanUserIds } }, select: { id: true, name: true, email: true } }),
        tx.enrollment.findMany({ where: { userId: { in: cleanUserIds }, accessStatus: 'ACTIVE' } }),
        tx.enrollment.findMany({
          where: { courseId: schedule.courseId, accessStatus: 'ACTIVE' },
          select: { registeredScheduleId: true, registeredScheduleIds: true },
        }),
        tx.user.findUnique({ where: { id: res.locals.userId }, select: { name: true } }),
      ]);
      const studentsById = new Map(students.map((student) => [student.id, student]));
      const enrollmentsByUser = new Map<string, typeof enrollments>();
      for (const enrollment of enrollments) {
        const group = enrollmentsByUser.get(enrollment.userId) || [];
        group.push(enrollment);
        enrollmentsByUser.set(enrollment.userId, group);
      }
      const peerIds = [...new Set(enrollments.flatMap(parseScheduleIds))].filter((peerId) => peerId !== id);
      const peers = await tx.schedule.findMany({
        where: { id: { in: peerIds }, status: { notIn: ['CANCELLED', 'COMPLETED'] } }, include: timetableInclude,
      });
      const peersById = new Map(peers.map((peer) => [peer.id, peer]));
      const conflictingSchedules = new Map(peers.filter((peer) => timetableSchedulesOverlap(schedule, peer, scheduleClock.format(new Date()).slice(0, 10))).map((peer) => [peer.id, peer]));
      const scheduleLabel = `${schedule.code ? `[${schedule.code}] ` : ''}${schedule.name} (${schedule.days || 'Lịch học'} · ${schedule.time})`;
      const assigned: { userId: string; name: string; email: string }[] = [];
      const skipped: { userId: string; name: string; email: string; code: string; reason: string }[] = [];
      let enrolledCount = members.filter((member) => parseScheduleIds(member).includes(id)).length;

      for (const userId of cleanUserIds) {
        const student = studentsById.get(userId);
        const person = { userId, name: student?.name || '', email: student?.email || '' };
        const studentEnrollments = enrollmentsByUser.get(userId) || [];
        const enrollment = studentEnrollments.find((row) => row.courseId === schedule.courseId);
        if (!enrollment) {
          skipped.push({ ...person, code: 'NOT_ENROLLED', reason: 'Học viên chưa ghi danh khóa học này.' });
          continue;
        }
        const prevIds = parseScheduleIds(enrollment);
        if (prevIds.includes(id)) {
          skipped.push({ ...person, code: 'ALREADY_ASSIGNED', reason: 'Học viên đã ở lớp học phần này.' });
          continue;
        }
        const priorClass = prevIds.map((peerId) => peersById.get(peerId))
          .find((peer) => peer?.courseId === schedule.courseId && (peer.code.trim() || hasScheduleShift(peer)));
        if (scope && (!scope.sees(enrollment) || prevIds.some((peerId) => scope.foreign.has(peerId)))) {
          skipped.push({ ...person, code: 'FORBIDDEN', reason: 'Học viên đang thuộc phạm vi của giảng viên khác.' });
          continue;
        }
        if (priorClass && !replaceExisting) {
          skipped.push({ ...person, code: 'CLASS_TRANSFER_REQUIRED', reason: 'Học viên đã có lớp trong khóa học này. Vui lòng dùng Chuyển lớp.' });
          continue;
        }
        if (await isClassFull(tx, schedule)) {
          skipped.push({ ...person, code: 'FULL', reason: 'Lớp học phần đã đủ sĩ số.' });
          continue;
        }
        const occupiedIds = studentEnrollments
          .filter((row) => !replaceExisting || row.id !== enrollment.id)
          .flatMap(parseScheduleIds);
        const conflict = occupiedIds.map((peerId) => conflictingSchedules.get(peerId)).find(Boolean);
        if (conflict) {
          skipped.push({
            ...person, code: 'STUDENT_CONFLICT',
            reason: `Trùng lịch với lớp ${conflict.code || conflict.name} · ${conflict.days} · ${conflict.time}.`,
          });
          continue;
        }

        const nextIds = [id];
        let history: unknown[] = [];
        try {
          const parsed = JSON.parse(enrollment.history);
          if (Array.isArray(parsed)) history = parsed;
        } catch {}
        history.unshift({
          time: new Date().toLocaleString('vi-VN', { timeZone: SCHEDULE_TIMEZONE }),
          action: `${actor?.name || 'Trung tâm'} xếp vào ca: ${scheduleLabel}`,
        });
        await tx.enrollment.update({
          where: { id: enrollment.id },
          data: {
            registeredScheduleId: nextIds[0],
            registeredScheduleIds: JSON.stringify(nextIds),
            history: JSON.stringify(history.slice(0, 30)),
          },
        });
        enrolledCount += 1;
        assigned.push(person);
      }

      // Chỉ báo đúng người vừa thêm; lớp nháp chờ publish mới gửi lịch.
      if (schedule.isPublished) {
        await createScheduleNotification(tx, assigned.map((person) => ({ id: person.userId, name: person.name, email: person.email })),
          'SCHEDULE_ASSIGNED', 'Bạn đã được xếp lớp', (schedule.course.title || 'Khóa học') + ' · ' + scheduleLabel);
      }

      return {
        schedule: {
          ...schedule,
          effectiveInstructor: schedule.instructorName || schedule.course.instructor,
          enrolledCount,
          availableSlots: Math.max(0, schedule.maxStudents - enrolledCount),
        },
        scheduleLabel, assigned, skipped,
      };
    });
    if ('error' in result) return res.status(result.status ?? 500).json({ error: result.error });
    const { schedule, scheduleLabel, assigned, skipped } = result;
    const effectiveInstructor = schedule.effectiveInstructor || 'Giảng viên';
    const assignedEmails = assigned.map((student) => student.email).filter(Boolean);

    invalidateAdminStatsCache();
    academicStudentsCache.clear();
    notificationsCache.clear();

    let emailSummary: any = null;
    if (schedule.isPublished && notifyEmail !== false && assignedEmails.length > 0) {
      const siteOrigin = getPublicSiteOrigin();
      const subject = `[Xếp lịch học] ${schedule.course?.title || 'Khóa học'} — ${schedule.code ? `${schedule.code} · ` : ''}${schedule.name}`;
      const html = buildAcademicEmailHtml(
        'Thông báo xếp lịch học chính thức',
        [
          `Trung tâm đã xếp lịch học cho bạn ở học phần <strong>${escapeHtml(schedule.course?.title || '')}</strong> (${escapeHtml(schedule.semester || 'HK1-2026')}).`,
          `Thông tin ca học: <strong>${escapeHtml(scheduleLabel)}</strong>`,
          `Phòng học / Hình thức: <strong>${escapeHtml(schedule.room || 'Online · Google Meet')}</strong> · Giảng viên: <strong>${escapeHtml(effectiveInstructor)}</strong>`,
          schedule.meetLink ? `Link vào lớp trực tuyến: <a href="${escapeHtml(schedule.meetLink)}">${escapeHtml(schedule.meetLink)}</a>` : '',
          `Vui lòng đăng nhập hệ thống để kiểm tra chi tiết thời khóa biểu của bạn. <strong>Nếu lịch học này chưa phù hợp, vui lòng liên hệ trực tiếp với trung tâm (<a href="${siteOrigin}/contact">${siteOrigin}/contact</a> hoặc phản hồi email này) để được hỗ trợ xếp lịch mới.</strong>`,
        ],
        'Kiểm tra Lịch học của tôi',
        `${getLmsSiteOrigin()}/dashboard/schedule`,
        {
          badge: 'THÔNG BÁO XẾP LỊCH',
          greeting: 'Chào bạn,',
        }
      );
      emailSummary = await sendBulkAcademicEmails(assignedEmails, subject, html, 'SCHEDULE_ASSIGNED', schedule.courseId);
    }

    res.json({
      success: true,
      assignedCount: assigned.length,
      assigned,
      skipped,
      schedule,
      emailSummary,
    });
  } catch (err) {
    console.error('POST /api/admin/schedules/:id/assign-students error:', err);
    res.status(500).json({ error: 'Không thể xếp học viên vào ca học.' });
  }
});

app.delete('/api/admin/schedules/:id/students/:userId', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const targetUserId = String(req.params.userId);
    const schedule = await prisma.schedule.findUnique({
      where: { id },
      include: { course: { select: { instructorId: true } } },
    });
    if (!schedule) return res.status(404).json({ error: 'Không tìm thấy ca học.' });
    if (isForeignClass(res.locals, schedule)) {
      return res.status(403).json({ error: 'Không có quyền gỡ học viên khỏi ca học này.' });
    }

    const removed = await scheduleTransaction(async (tx) => {
      const existing = await tx.enrollment.findUnique({
        where: { courseId_userId: { courseId: schedule.courseId, userId: targetUserId } },
      });
      if (!existing) return false;
      const remaining = parseScheduleIds(existing).filter((sid) => sid !== id);
      await tx.enrollment.update({
        where: { id: existing.id },
        data: {
          registeredScheduleId: remaining[0] || null,
          registeredScheduleIds: JSON.stringify(remaining),
        },
      });
      return true;
    });
    if (!removed) return res.status(404).json({ error: 'Học viên chưa có ghi danh trong khóa học này.' });

    invalidateAdminStatsCache();
    academicStudentsCache.clear();
    res.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/admin/schedules/:id/students/:userId error:', err);
    res.status(500).json({ error: 'Không thể gỡ học viên khỏi ca học.' });
  }
});

// --- WEEKLY TIMETABLE, PUBLISH, OVERRIDES & UNASSIGNED STUDENTS ---
const OVERRIDE_TYPES = new Set(['RESCHEDULED', 'MAKEUP', 'CANCELLED']);
const formatDisplayDateVn = (isoDate: string): string => {
  const [y, m, d] = isoDate.split('-');
  return y && m && d ? `${d}/${m}/${y}` : isoDate;
};

const scheduleIsoDate = (timestamp: number) => new Date(timestamp).toISOString().slice(0, 10);

const getTimetableDays = (start: number, length: number) =>
  Array.from({ length }, (_, i) => {
    const day = new Date(start + i * SCHEDULE_DAY_MS);
    const date = day.toISOString().slice(0, 10);
    return { date, weekday: WEEKDAY_VN_NAMES[day.getUTCDay()], shortDate: date.slice(5).split('-').reverse().join('/') };
  });

const getTimetableWindow = (startDate: string, endDate: string) => {
  const start = Date.parse(startDate);
  const length = (Date.parse(endDate) - start) / SCHEDULE_DAY_MS + 1;
  return { startDate, endDate, days: getTimetableDays(start, length) };
};

const getWeekWindow = (weekStartRaw?: string) => {
  const anchor = new Date(weekStartRaw && isScheduleDate(weekStartRaw) ? weekStartRaw : scheduleClock.format(new Date()).slice(0, 10));
  const monday = anchor.getTime() - ((anchor.getUTCDay() + 6) % 7) * SCHEDULE_DAY_MS;
  const weekStart = scheduleIsoDate(monday);
  const weekEnd = scheduleIsoDate(monday + 6 * SCHEDULE_DAY_MS);
  return { weekStart, weekEnd, startDate: weekStart, endDate: weekEnd, days: getTimetableDays(monday, 7) };
};

const getOverrideChangeLabel = (override: { type: string; originalDate?: string; sessionDate: string }): string => {
  if (override.type === 'MAKEUP') return 'Học bù';
  if (override.type === 'CANCELLED') return 'Nghỉ buổi';
  if (override.originalDate && override.originalDate !== override.sessionDate) return 'Dời buổi';
  return 'Đổi giờ';
};

const timetableInclude = {
  course: { select: { id: true, title: true, instructor: true, instructorId: true } },
  overrides: { orderBy: { sessionDate: 'asc' } },
  sessions: { orderBy: { sessionNumber: 'asc' } },
} satisfies Prisma.ScheduleInclude;

type TimetableSchedule = Prisma.ScheduleGetPayload<{ include: typeof timetableInclude }>;
type TimetableOverride = TimetableSchedule['overrides'][number];
type PlannedSession = TimetableSchedule['sessions'][number];

const overrideSourceDate = (override: TimetableOverride) =>
  override.type === 'MAKEUP' ? '' : override.originalDate || override.sessionDate;

const overrideDisplayDate = (override: TimetableOverride) =>
  override.type === 'CANCELLED' ? overrideSourceDate(override) : override.sessionDate;

const buildTimetableSession = (
  schedule: TimetableSchedule, date: string, enrolledCount: number, override?: TimetableOverride, planned?: PlannedSession,
) => {
  const preserved = override?.type === PRESERVED_SESSION ? override : undefined;
  const change = preserved ? undefined : override;
  const id = change ? `${schedule.id}_${date}_${change.id}` : `${schedule.id}_${date}`;
  const status = change?.type || planned?.status || schedule.status;
  const changeType = change?.type || (planned && planned.status !== 'SCHEDULED' ? planned.status : null);
  const originalDate = change ? overrideSourceDate(change) : planned?.originalDate;
  const cancelled = status === 'CANCELLED';
  const time = override?.time || (planned ? planned.startTime + ' - ' + planned.endTime : schedule.time);
  const range = parseTimeRangeMinutes(time);
  const instructor = schedule.instructorName || schedule.course.instructor;
  return {
    id, key: id, sessionId: planned?.id ?? null, sessionNumber: planned?.sessionNumber ?? null,
    sessionTitle: planned?.title ?? null, scheduleId: schedule.id, courseId: schedule.courseId, courseTitle: schedule.course.title,
    code: schedule.code, name: schedule.name, semester: schedule.semester, shiftType: schedule.shiftType,
    date, weekday: WEEKDAY_VN_NAMES[new Date(date).getUTCDay()], time,
    startTime: range ? formatScheduleTime(range[0]) : '',
    endTime: range ? formatScheduleTime(range[1]) : '',
    room: override?.room || planned?.room || schedule.room || 'Online · Google Meet',
    meetLink: cancelled ? '' : preserved ? preserved.meetLink : change?.meetLink || planned?.meetLink || schedule.meetLink,
    instructor, effectiveInstructor: instructor, enrolledCount, maxStudents: schedule.maxStudents,
    isPublished: schedule.isPublished, status,
    isCancelled: cancelled, overrideId: change?.id ?? null, overrideType: change?.type ?? null,
    changeType, changeLabel: changeType ? getOverrideChangeLabel({ type: changeType, originalDate, sessionDate: date }) : null,
    note: preserved ? preserved.note : change?.note || planned?.note || schedule.note,
    changeNote: change?.note || (changeType ? planned?.note || '' : ''),
    originalDate: originalDate || null,
  };
};

type TimetableSession = ReturnType<typeof buildTimetableSession>;
const compareTimetableSessions = (a: TimetableSession, b: TimetableSession) =>
  a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime) || a.id.localeCompare(b.id);

function buildPlannedTimetableSessions(schedule: TimetableSchedule, enrolledCount: number) {
  const overridesBySource = new Map(schedule.overrides
    .filter((override) => override.type !== 'MAKEUP')
    .map((override) => [overrideSourceDate(override), override]));
  const used = new Set<string>();
  const regular = schedule.sessions.map((session) => {
    const override = overridesBySource.get(session.sessionDate);
    if (override) used.add(override.id);
    return buildTimetableSession(schedule, override ? overrideDisplayDate(override) : session.sessionDate,
      enrolledCount, override, session);
  });
  const extra = schedule.overrides
    .filter((override) => !used.has(override.id))
    .map((override) => buildTimetableSession(schedule, overrideDisplayDate(override), enrolledCount, override));
  return [...regular, ...extra];
}

const buildTimetableSessions = (
  schedules: TimetableSchedule[],
  window: ReturnType<typeof getTimetableWindow>,
  enrolledCountMap: Map<string, number>
) => schedules.flatMap((schedule) => {
  if (schedule.status === 'CANCELLED') return [];
  const enrolledCount = enrolledCountMap.get(schedule.id) || 0;
  if (schedule.sessions.length) {
    return buildPlannedTimetableSessions(schedule, enrolledCount)
      .filter(({ date }) => date >= window.startDate && date <= window.endDate);
  }
  const replacedDates = new Set(schedule.overrides.map(overrideSourceDate));
  const regular = window.days
    .filter(({ date }) => !replacedDates.has(date) && matchesScheduleDate(schedule, date))
    .map(({ date }) => buildTimetableSession(schedule, date, enrolledCount));
  const overrides = schedule.overrides
    .map((override) => ({ override, date: overrideDisplayDate(override) }))
    .filter(({ date }) => date >= window.startDate && date <= window.endDate)
    .map(({ date, override }) => buildTimetableSession(schedule, date, enrolledCount, override));
  return [...regular, ...overrides];
}).sort(compareTimetableSessions);

const getNextTimetableSession = (schedules: TimetableSchedule[], today: string, now: string, horizon = 90) => {
  const endDate = scheduleIsoDate(Date.parse(today) + horizon * SCHEDULE_DAY_MS);
  const candidates: TimetableSession[] = [];
  const upcoming = (session: TimetableSession) =>
    Boolean(session.startTime) && session.date <= endDate &&
    (session.date > today || (session.date === today && session.startTime + ':00' >= now));

  for (const schedule of schedules) {
    if (['CANCELLED', 'COMPLETED'].includes(schedule.status)) continue;
    if (schedule.sessions.length) {
      candidates.push(...buildPlannedTimetableSessions(schedule, 0)
        .filter((session) => !session.isCancelled && upcoming(session)));
      continue;
    }
    const replacedDates = new Set(schedule.overrides.map(overrideSourceDate));
    for (const override of schedule.overrides) {
      if (override.type === 'CANCELLED') continue;
      const session = buildTimetableSession(schedule, overrideDisplayDate(override), 0, override);
      if (upcoming(session)) candidates.push(session);
    }
    for (const date of scheduleExplicitDates(schedule.days)) {
      if (replacedDates.has(date) || !isWithinScheduleDates(schedule, date)) continue;
      const session = buildTimetableSession(schedule, date, 0);
      if (upcoming(session)) candidates.push(session);
    }
    const range = parseTimeRangeMinutes(schedule.time);
    if (!range || schedule.startDate > endDate) continue;
    const start = Date.parse(schedule.startDate > today ? schedule.startDate : today);
    for (const weekday of scheduleWeekdays(schedule.days)) {
      let timestamp = start + ((weekday - new Date(start).getUTCDay() + 7) % 7) * SCHEDULE_DAY_MS;
      let date = scheduleIsoDate(timestamp);
      while (date <= endDate && (replacedDates.has(date) || (date === today && formatScheduleTime(range[0]) + ':00' < now))) {
        timestamp += 7 * SCHEDULE_DAY_MS;
        date = scheduleIsoDate(timestamp);
      }
      if (date <= endDate && isWithinScheduleDates(schedule, date)) candidates.push(buildTimetableSession(schedule, date, 0));
    }
  }
  return candidates.sort(compareTimetableSessions)[0] || null;
};

const publicationTargets = (
  locals: { userRole?: string; userId?: string },
  scheduleIds: string[],
  semester?: string,
  courseId?: string,
): Prisma.ScheduleWhereInput => ({
  status: { not: 'CANCELLED' },
  ...(locals.userRole === 'INSTRUCTOR' ? { AND: [taughtClassWhere(locals.userId!)] } : {}),
  ...(scheduleIds.length ? { id: { in: scheduleIds } } : {}),
  ...(semester && semester !== 'ALL' ? { semester } : {}),
  ...(courseId && courseId !== 'ALL' ? { courseId } : {}),
});

const parsePublicationScheduleIds = (value: unknown): string[] =>
  [...new Set((Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [])
    .filter((id): id is string => typeof id === 'string').map((id) => id.trim()).filter(Boolean))];

type ScheduleRecipient = { id: string; name: string; email: string; studentCode?: string | null };
async function scheduleRecipientsById(tx: Prisma.TransactionClient, schedules: { id: string; courseId: string }[]) {
  const enrollments = await tx.enrollment.findMany({
    where: { courseId: { in: [...new Set(schedules.map((schedule) => schedule.courseId))] }, accessStatus: 'ACTIVE' },
    include: { user: { select: { id: true, name: true, email: true, studentCode: true } } },
  });
  const courseBySchedule = new Map(schedules.map((schedule) => [schedule.id, schedule.courseId]));
  const recipients = new Map<string, ScheduleRecipient[]>();
  for (const enrollment of enrollments) {
    for (const scheduleId of parseScheduleIds(enrollment)) {
      if (courseBySchedule.get(scheduleId) !== enrollment.courseId) continue;
      const members = recipients.get(scheduleId) || [];
      members.push(enrollment.user);
      recipients.set(scheduleId, members);
    }
  }
  return recipients;
}

async function createScheduleNotification(
  tx: Prisma.TransactionClient, students: ScheduleRecipient[], type: string, title: string, content: string
) {
  if (!students.length) return;
  await tx.notification.create({
    data: { type, title, content, recipients: { create: students.map(({ id }) => ({ userId: id })) } },
  });
}

type ScheduleEmailSummary = {
  total: number; sent: number; failed: number; skipped: number; reason?: string; smtpConfigured: boolean;
};
const emptyScheduleEmailSummary = (): ScheduleEmailSummary =>
  ({ total: 0, sent: 0, failed: 0, skipped: 0, smtpConfigured: isSmtpConfigured() });

const schedulePublishedSubject = (schedule: TimetableSchedule) =>
  `[Công bố thời khóa biểu · ${schedule.semester}] ${schedule.course.title} — ${schedule.code || schedule.name}`;
const scheduleOverrideSubject = (schedule: TimetableSchedule, override: TimetableOverride) =>
  `[${getOverrideChangeLabel(override)} · ${formatDisplayDateVn(override.sessionDate)} · ${override.time}] ${schedule.course.title} — ${schedule.code ? `[${schedule.code}] ` : ''}${schedule.name}`;
const quickSessionSubject = (schedule: TimetableSchedule, override: TimetableOverride) =>
  `[Thêm buổi học · ${formatDisplayDateVn(override.sessionDate)} · ${override.time}] ${schedule.course.title} — ${schedule.code || schedule.name}`;

async function sendScheduleEmails(
  recipients: ScheduleRecipient[], subject: string, html: string, type: string, courseId: string, permanentDedup = false,
): Promise<ScheduleEmailSummary> {
  const summary = emptyScheduleEmailSummary();
  const emails = [...new Set(recipients.map((student) => student.email.trim().toLowerCase()).filter((email) => email.includes('@')))];
  summary.total = emails.length;
  if (emails.length && !summary.smtpConfigured) {
    summary.reason = 'Chưa cấu hình dịch vụ gửi email. Thông báo đã lưu trên hệ thống.';
  }

  for (const toEmail of emails) {
    let claimId: string | undefined;
    try {
      if (summary.smtpConfigured) {
        const claim = await scheduleTransaction(async (tx) => {
          const recent = await tx.emailLog.findFirst({
            where: {
              toEmail, subject,
              OR: [
                { status: 'SENT', ...(permanentDedup ? {} : { createdAt: { gte: new Date(Date.now() - 10 * 60_000) } }) },
                { status: 'SENDING', createdAt: { gte: new Date(Date.now() - 10 * 60_000) } },
              ],
            },
            select: { id: true },
          });
          if (recent) return null;
          return tx.emailLog.create({ data: { toEmail, subject, type, courseId, status: 'SENDING' }, select: { id: true } });
        });
        if (!claim) {
          summary.skipped += 1;
          continue;
        }
        claimId = claim.id;
      }
      const status = await sendAcademicEmail({ toEmail, subject, html, type, courseId });
      if (status === 'SENT') summary.sent += 1;
      else if (status === 'FAILED') summary.failed += 1;
      else summary.skipped += 1;
    } catch (error) {
      console.error('Schedule email error:', error);
      summary.failed += 1;
    } finally {
      if (claimId) {
        await prisma.emailLog.deleteMany({ where: { id: claimId } }).catch((error) => {
          console.error('Schedule email claim cleanup error:', error);
        });
      }
    }
  }
  if (summary.failed && !summary.reason) {
    summary.reason = 'Một số email gửi thất bại. Thông báo đã lưu trên hệ thống.';
  }
  return summary;
}

const countScheduleSessions = (schedule: TimetableSchedule): number => {
  if (schedule.sessions.length) return buildPlannedTimetableSessions(schedule, 0).filter((session) => !session.isCancelled).length;
  const start = Date.parse(schedule.startDate);
  const end = Date.parse(schedule.endDate);
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return buildTimetableSessions([schedule], getWeekWindow(), new Map()).filter((session) => !session.isCancelled).length;
  }
  const weekdays = scheduleWeekdays(schedule.days);
  const firstWeekday = new Date(start).getUTCDay();
  let count = 0;
  for (const weekday of weekdays) {
    const first = start + ((weekday - firstWeekday + 7) % 7) * SCHEDULE_DAY_MS;
    if (first <= end) count += Math.floor((end - first) / (7 * SCHEDULE_DAY_MS)) + 1;
  }
  for (const date of scheduleExplicitDates(schedule.days)) {
    if (isWithinScheduleDates(schedule, date) && !weekdays.includes(new Date(date).getUTCDay())) count += 1;
  }
  const replacedDates = new Set(schedule.overrides.map(overrideSourceDate));
  for (const date of replacedDates) {
    if (date && matchesScheduleDate(schedule, date)) count -= 1;
  }
  return count + schedule.overrides.filter((override) => override.type !== 'CANCELLED').length;
};

app.get('/api/admin/schedules/publish-preview', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const ids = parsePublicationScheduleIds(req.query.scheduleIds);
    const where = publicationTargets(res.locals, ids, getQueryString(req.query.semester), getQueryString(req.query.courseId));
    const targets = await prisma.schedule.findMany({ where, include: timetableInclude, orderBy: { code: 'asc' } });
    const recipients = await scheduleRecipientsById(prisma, targets);
    const issues: { scheduleId?: string; code?: string; severity: 'error' | 'warning'; message: string }[] = [];
    if (ids.some((id) => !targets.some((target) => target.id === id))) {
      issues.push({ severity: 'error', message: 'Một số lớp đã chọn không khả dụng để công bố.' });
    }
    const studentIds = new Set<string>();
    const classes = targets.map((schedule) => {
      const students = recipients.get(schedule.id) || [];
      students.forEach((student) => studentIds.add(student.id));
      const { id, code, name, course, days, time, startDate, endDate, maxStudents, isPublished, status } = schedule;
      if (!hasScheduleShift(schedule)) {
        issues.push({ scheduleId: id, code, severity: 'error', message: 'Lớp chưa có thứ hoặc khung giờ hợp lệ.' });
      }
      if (!startDate || !endDate) {
        issues.push({ scheduleId: id, code, severity: 'warning', message: 'Lớp chưa có đủ mốc ngày. Số buổi xem trước tính theo tuần hiện tại.' });
      } else if (!validScheduleDateRange(startDate, endDate)) {
        issues.push({ scheduleId: id, code, severity: 'error', message: 'Khoảng ngày của lớp không hợp lệ.' });
      }
      if (!students.length) {
        issues.push({ scheduleId: id, code, severity: 'warning', message: 'Lớp chưa có học viên.' });
      }
      if (students.length > maxStudents) {
        issues.push({ scheduleId: id, code, severity: 'warning', message: 'Số học viên vượt sĩ số tối đa.' });
      }
      return {
        id, code, name, course, courseTitle: course.title, days, time, startDate, endDate, maxStudents, isPublished, status,
        enrolledCount: students.length, sessionCount: countScheduleSessions(schedule),
      };
    });
    const publishedCount = classes.filter((schedule) => schedule.isPublished).length;
    res.json({
      classCount: classes.length, draftCount: classes.length - publishedCount, publishedCount,
      sessionCount: classes.reduce((sum, schedule) => sum + schedule.sessionCount, 0),
      studentCount: studentIds.size, issues, classes,
    });
  } catch (error) {
    console.error('GET /api/admin/schedules/publish-preview error:', error);
    res.status(500).json({ error: 'Không thể xem trước công bố lịch.' });
  }
});

app.post('/api/admin/schedules/publish', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const { scheduleIds, semester, courseId, notifyEmail } = req.body || {};
    const ids = parsePublicationScheduleIds(scheduleIds);
    if (scheduleIds !== undefined && !ids.length) {
      return res.status(400).json({ error: 'Vui lòng chọn ít nhất một lớp để công bố.' });
    }
    const where = publicationTargets(res.locals, ids, typeof semester === 'string' ? semester.trim() : '', typeof courseId === 'string' ? courseId.trim() : '');
    const now = new Date();
    const result = await scheduleTransaction(async (tx) => {
      const targets = await tx.schedule.findMany({ where, include: timetableInclude });
      if (!targets.length || (ids.length > 0 && ids.length !== targets.length)) return null;
      const invalid = targets.find((schedule) => !schedule.isPublished &&
        (!hasScheduleShift(schedule) || !validScheduleDateRange(schedule.startDate, schedule.endDate)));
      if (invalid) return { invalid };

      const recipients = await scheduleRecipientsById(tx, targets);
      const drafts = targets.filter((schedule) => !schedule.isPublished);
      if (drafts.length) {
        await tx.schedule.updateMany({
          where: { id: { in: drafts.map((schedule) => schedule.id) } }, data: { isPublished: true, publishedAt: now },
        });
        for (const schedule of drafts) {
          await createScheduleNotification(tx, recipients.get(schedule.id) || [], 'SCHEDULE_PUBLISHED',
            'Đã công bố thời khóa biểu', `Lớp ${schedule.code || schedule.name} · ${schedule.course.title}: ${schedule.days} · ${schedule.time}.`);
        }
      }
      const publishedAt = drafts.length
        ? now
        : targets.reduce<Date | null>((latest, schedule) =>
          schedule.publishedAt && (!latest || schedule.publishedAt > latest) ? schedule.publishedAt : latest, null);
      return { targets, recipients, publishedAt };
    });
    if (!result) return res.status(404).json({ error: 'Một hoặc nhiều lớp không khả dụng để công bố.' });
    if (result.invalid) return res.status(400).json({ error: `Lớp ${result.invalid.code || result.invalid.name} chưa có lịch học hợp lệ.` });

    notificationsCache.clear();
    academicStudentsCache.clear();
    publicCoursesCache.clear();

    const emailSummary = emptyScheduleEmailSummary();
    if (notifyEmail !== false) {
      const siteOrigin = getPublicSiteOrigin();
      for (const sched of result.targets) {
        const students = result.recipients.get(sched.id) || [];
        const scheduleLabel = `${sched.code ? `[${sched.code}] ` : ''}${sched.name} (${sched.days || 'Lịch học'} · ${sched.time})`;
        const effectiveInstructor = sched.instructorName || sched.course?.instructor || 'Giảng viên';
        const subject = schedulePublishedSubject(sched);
        const html = buildAcademicEmailHtml(
          'Thời khóa biểu chính thức đã được công bố',
          [
            `Trung tâm vừa công bố thời khóa biểu chính thức đợt <strong>${escapeHtml(sched.semester || 'HK1-2026')}</strong> cho học phần <strong>${escapeHtml(sched.course?.title || '')}</strong>.`,
            `Lớp học phần của bạn: <strong>${escapeHtml(scheduleLabel)}</strong>`,
            `Phòng học / Hình thức: <strong>${escapeHtml(sched.room || 'Online · Google Meet')}</strong> · Giảng viên: <strong>${escapeHtml(effectiveInstructor)}</strong>`,
            sched.meetLink ? `Link vào lớp trực tuyến: <a href="${escapeHtml(sched.meetLink)}">${escapeHtml(sched.meetLink)}</a>` : '',
            `Vui lòng đăng nhập mục Thời khóa biểu của tôi để kiểm tra chi tiết. <strong>Nếu lịch học này chưa phù hợp, vui lòng liên hệ trực tiếp với trung tâm (<a href="${siteOrigin}/contact">${siteOrigin}/contact</a> hoặc phản hồi email này) để được xếp lịch mới.</strong>`,
          ],
          'Xem Thời khóa biểu của tôi',
          `${getLmsSiteOrigin()}/dashboard/schedule`,
          { badge: 'CÔNG BỐ LỊCH HỌC' }
        );

        const summary = await sendScheduleEmails(students, subject, html, 'SCHEDULE_PUBLISHED', sched.courseId);
        emailSummary.total += summary.total;
        emailSummary.sent += summary.sent;
        emailSummary.failed += summary.failed;
        emailSummary.skipped += summary.skipped;
        if (summary.reason) emailSummary.reason = summary.reason;
      }
    }

    res.json({
      success: true, publishedCount: result.targets.length, publishedIds: result.targets.map((schedule) => schedule.id),
      publishedAt: result.publishedAt?.toISOString(), emailSummary,
    });
  } catch (err) {
    console.error('POST /api/admin/schedules/publish error:', err);
    res.status(500).json({ error: 'Không thể công bố lịch học.' });
  }
});

app.get('/api/admin/schedules/timetable', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const isInstructor = res.locals.userRole === 'INSTRUCTOR';
    const userId = res.locals.userId;

    const weekStartParam = getQueryString(req.query.weekStart);
    const semesterFilter = getQueryString(req.query.semester);
    const courseIdFilter = getQueryString(req.query.courseId);
    const scheduleIdFilter = getQueryString(req.query.scheduleId);

    const publication = schedulePublication(getQueryString(req.query.publishStatus));
    const weekWindow = getWeekWindow(weekStartParam);

    const where: Prisma.ScheduleWhereInput = {};
    if (publication !== undefined) where.isPublished = publication;
    const scope = isInstructor ? await instructorScope(userId) : null;
    if (isInstructor) where.AND = [taughtClassWhere(userId)];
    if (semesterFilter && semesterFilter !== 'ALL') where.semester = semesterFilter;
    if (courseIdFilter && courseIdFilter !== 'ALL') where.courseId = courseIdFilter;
    if (scheduleIdFilter && scheduleIdFilter !== 'ALL') where.id = scheduleIdFilter;

    const [schedules, enrollments] = await Promise.all([
      prisma.schedule.findMany({
        where,
        include: timetableInclude,
        orderBy: [{ semester: 'desc' }, { createdAt: 'desc' }],
      }),
      prisma.enrollment.findMany({
        where: scope ? { courseId: { in: [...scope.courseIds] }, accessStatus: 'ACTIVE' } : { accessStatus: 'ACTIVE' },
        select: { registeredScheduleId: true, registeredScheduleIds: true },
      }),
    ]);

    const enrolledCountMap = new Map<string, number>();
    for (const enr of enrollments) {
      for (const sid of parseScheduleIds(enr)) {
        enrolledCountMap.set(sid, (enrolledCountMap.get(sid) || 0) + 1);
      }
    }

    const sessions = buildTimetableSessions(schedules, weekWindow, enrolledCountMap);

    res.json({
      weekStart: weekWindow.weekStart,
      weekEnd: weekWindow.weekEnd,
      timezone: SCHEDULE_TIMEZONE,
      days: weekWindow.days.map(({ date, weekday, shortDate }) => ({ date, weekday, shortDate })),
      sessions,
    });
  } catch (err) {
    console.error('GET /api/admin/schedules/timetable error:', err);
    res.status(500).json({ error: 'Không thể tải thời khóa biểu tuần.' });
  }
});

app.get('/api/admin/schedules/unassigned-students', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const isInstructor = res.locals.userRole === 'INSTRUCTOR';
    const userId = res.locals.userId;
    const courseIdFilter = getQueryString(req.query.courseId);
    const includeAssigned = getQueryString(req.query.includeAssigned) === 'true';
    const search = getQueryString(req.query.search).toLowerCase();

    const enrollmentWhere: Prisma.EnrollmentWhereInput = { accessStatus: 'ACTIVE' };
    const scope = isInstructor ? await instructorScope(userId) : null;
    if (scope) enrollmentWhere.courseId = { in: [...scope.courseIds] };
    if (courseIdFilter && courseIdFilter !== 'ALL') {
      enrollmentWhere.courseId = !scope || scope.courseIds.has(courseIdFilter) ? courseIdFilter : { in: [] };
    }

    const [enrollments, schedules] = await Promise.all([
      prisma.enrollment.findMany({
        where: enrollmentWhere,
        include: {
          user: { select: { id: true, name: true, email: true, phone: true, studentCode: true } },
          course: { select: { id: true, title: true, instructor: true, deliveryMode: true } },
        },
        orderBy: { createdAt: 'asc' },
      }).then((rows) => scope ? rows.filter(scope.sees) : rows),
      prisma.schedule.findMany({
        where: {
          ...(courseIdFilter && courseIdFilter !== 'ALL' ? { courseId: courseIdFilter } : {}),
          ...(isInstructor ? taughtClassWhere(userId) : {}),
        },
        orderBy: [{ semester: 'desc' }, { createdAt: 'desc' }],
      }),
    ]);

    const enrolledCountBySchedule = new Map<string, number>();
    for (const enr of enrollments) {
      for (const sid of parseScheduleIds(enr)) {
        enrolledCountBySchedule.set(sid, (enrolledCountBySchedule.get(sid) || 0) + 1);
      }
    }

    const schedulesById = new Map(schedules.map((schedule) => {
      const enrolledCount = enrolledCountBySchedule.get(schedule.id) || 0;
      const { id, courseId, code, name, semester, days, time, startDate, endDate, room, status, isPublished, maxStudents } = schedule;
      return [id, {
        id, courseId, code, name, semester, days, time, startDate, endDate, room, status, isPublished, maxStudents,
        enrolledCount, availableSlots: Math.max(0, maxStudents - enrolledCount),
      }];
    }));
    type ScheduleBrief = NonNullable<ReturnType<typeof schedulesById.get>>;
    const openSchedulesByCourse: Record<string, ScheduleBrief[]> = {};
    for (const schedule of schedulesById.values()) {
      if (!schedule.availableSlots || ['FULL', 'CANCELLED', 'COMPLETED'].includes(schedule.status) || !hasScheduleShift(schedule)) continue;
      (openSchedulesByCourse[schedule.courseId] ??= []).push(schedule);
    }

    const todayMs = Date.parse(scheduleClock.format(new Date()).slice(0, 10));
    const rows = enrollments
      .filter((enrollment) => enrollment.course.deliveryMode !== 'SELF_PACED')
      .filter((enrollment) => !search ||
        [enrollment.user.name, enrollment.user.email, enrollment.user.phone, enrollment.user.studentCode, enrollment.course.title]
          .join(' ').toLowerCase().includes(search))
      .map((enrollment) => {
        const assignedSchedules = parseScheduleIds(enrollment)
          .map((id) => schedulesById.get(id))
          .filter((schedule) => schedule?.courseId === enrollment.courseId && schedule.status !== 'CANCELLED');
        const assignmentStatus = assignedSchedules.length === 0 ? 'NO_CLASS'
          : assignedSchedules.some(hasScheduleShift) ? 'ASSIGNED' : 'NO_SHIFT';
        return {
          enrollmentId: enrollment.id, userId: enrollment.userId, name: enrollment.user.name, email: enrollment.user.email,
          phone: enrollment.user.phone || '', studentCode: enrollment.user.studentCode, courseId: enrollment.courseId, courseTitle: enrollment.course.title,
          instructor: enrollment.course.instructor, enrolledAt: enrollment.createdAt, assignmentStatus,
          assignedScheduleIds: assignedSchedules.map((schedule) => schedule.id), assignedSchedules,
          deliveryMode: enrollment.course.deliveryMode,
          waitingDays: Math.max(0, Math.round((todayMs - Date.parse(scheduleClock.format(enrollment.createdAt).slice(0, 10))) / SCHEDULE_DAY_MS)),
          openSchedules: openSchedulesByCourse[enrollment.courseId] || [],
        };
      });
    const summary = { noClass: 0, noShift: 0, totalWaiting: 0, assigned: 0 };
    for (const row of rows) {
      if (row.assignmentStatus === 'NO_CLASS') summary.noClass += 1;
      else if (row.assignmentStatus === 'NO_SHIFT') summary.noShift += 1;
      else summary.assigned += 1;
    }
    summary.totalWaiting = summary.noClass + summary.noShift;
    const students = includeAssigned ? rows : rows.filter((row) => row.assignmentStatus !== 'ASSIGNED');
    res.json({ students, total: students.length, summary, openSchedulesByCourse });
  } catch (err) {
    console.error('GET /api/admin/schedules/unassigned-students error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách học viên chưa xếp lớp.' });
  }
});

function regularScheduleDates(pattern: SchedulePattern, startDate: string, endDate: string): string[] {
  if (startDate > endDate) return [];
  const start = Date.parse(startDate);
  const end = Date.parse(endDate);
  const dates = new Set(scheduleExplicitDates(pattern.days).filter((date) => date >= startDate && date <= endDate));
  for (const weekday of scheduleWeekdays(pattern.days)) {
    const first = start + ((weekday - new Date(start).getUTCDay() + 7) % 7) * SCHEDULE_DAY_MS;
    for (let timestamp = first; timestamp <= end; timestamp += 7 * SCHEDULE_DAY_MS) {
      dates.add(scheduleIsoDate(timestamp));
    }
  }
  return [...dates].sort();
}

async function preserveScheduleSessions(tx: Prisma.TransactionClient, current: TimetableSchedule) {
  const time = parseTimeRangeMinutes(current.time);
  if (!time) return [];
  const [today, now] = scheduleClock.format(new Date()).split(' ');
  const createdDate = scheduleClock.format(current.createdAt).split(' ')[0];
  const pastEnd = current.endDate && current.endDate < today ? current.endDate : today;
  const started = formatScheduleTime(time[0]) <= now;
  const pastDates = regularScheduleDates(current, current.startDate || createdDate, pastEnd)
    .filter((date) => date < today || started);
  for (const date of scheduleExplicitDates(current.days)) {
    if (date < createdDate && date < today && isWithinScheduleDates(current, date)) pastDates.push(date);
  }
  const where = { scheduleId: current.id };
  const select = { sessionDate: true } as const;
  const records = await Promise.all([
    tx.sessionAttendance.findMany({ where, select, distinct: ['sessionDate'] }),
    tx.sessionRecording.findMany({ where, select, distinct: ['sessionDate'] }),
    tx.absenceRequest.findMany({ where, select, distinct: ['sessionDate'] }),
  ]);
  for (const record of records.flat()) {
    if (isScheduleDate(record.sessionDate) && matchesScheduleDate(current, record.sessionDate)) pastDates.push(record.sessionDate);
  }
  const replaced = new Set(current.overrides.map(overrideSourceDate));
  return [...new Set(pastDates)].filter((date) => !replaced.has(date));
}

async function detectQuickSessionConflict(
  tx: Prisma.TransactionClient, schedule: TimetableSchedule, dates: Set<string>,
  range: [number, number], includeOwnRegular: boolean,
) {
  if (!dates.size) return null;
  const candidateDates = [...dates];
  const peers = await tx.schedule.findMany({
    where: { status: { notIn: ['CANCELLED', 'COMPLETED'] } },
    include: timetableInclude,
  });
  const overlapsTime = (time: string) => {
    const other = parseTimeRangeMinutes(time);
    return other && range[0] < other[1] && other[0] < range[1];
  };
  for (const peer of peers) {
    if (!sameScheduleInstructor(schedule, peer)) continue;
    if (peer.sessions.length) {
      const conflict = buildPlannedTimetableSessions(peer, 0).find((row) =>
        !row.isCancelled && dates.has(row.date) && overlapsTime(row.time));
      if (conflict) return { scheduleId: peer.id, code: peer.code, name: peer.name, date: conflict.date, time: conflict.time };
      continue;
    }
    for (const override of peer.overrides) {
      const date = overrideDisplayDate(override);
      const time = override.time || peer.time;
      if (override.type !== 'CANCELLED' && dates.has(date) && overlapsTime(time)) {
        return { scheduleId: peer.id, code: peer.code, name: peer.name, date, time };
      }
    }
    if ((!includeOwnRegular && peer.id === schedule.id) || !overlapsTime(peer.time)) continue;
    const replaced = new Set(peer.overrides.map(overrideSourceDate));
    const date = candidateDates.find((date) => !replaced.has(date) && matchesScheduleDate(peer, date));
    if (date) return { scheduleId: peer.id, code: peer.code, name: peer.name, date, time: peer.time };
  }
  return null;
}

async function getManagedSchedule(
  tx: Prisma.TransactionClient, id: string, locals: { userRole?: string; userId?: string },
) {
  const schedule = await tx.schedule.findUnique({ where: { id }, include: timetableInclude });
  if (!schedule) throw new AcademicHttpError(404, 'Không tìm thấy lớp học phần.');
  requireClassAccess(locals, schedule);
  return schedule;
}

const activeClassStatus = (status: string) => !['CANCELLED', 'COMPLETED'].includes(status);
const sessionWeekday = (day: unknown) => {
  if ((typeof day === 'number' || (typeof day === 'string' && /^[0-7]$/.test(day))) &&
      Number.isInteger(Number(day)) && Number(day) >= 0 && Number(day) <= 7) return Number(day) % 7;
  return scheduleWeekdays(academicText(day))[0];
};

type SessionDraft = Pick<PlannedSession, 'sessionNumber' | 'title' | 'sessionDate' | 'startTime' | 'endTime' |
  'meetLink' | 'room' | 'status' | 'originalDate' | 'note' | 'isCustomEdited'>;
type SessionEdit = { id?: string; draft: SessionDraft; explicitlyEdited: boolean };

function sessionTime(start: unknown, end: unknown) {
  const startTime = academicText(start);
  const endTime = academicText(end);
  const time = startTime + ' - ' + endTime;
  const range = /^\d{1,2}:\d{2} - \d{1,2}:\d{2}$/.test(time) && parseTimeRangeMinutes(time);
  if (!range) throw new AcademicHttpError(400, 'Giờ bắt đầu và kết thúc phải hợp lệ và đúng thứ tự.');
  return { startTime: formatScheduleTime(range[0]), endTime: formatScheduleTime(range[1]) };
}

function generateCourseSessions(
  body: Record<string, unknown>, schedule: TimetableSchedule, curriculum: string,
) {
  const startDate = academicText(body.startDate);
  const totalSessions = Number(body.totalSessions);
  if (!isScheduleDate(startDate) || !Number.isInteger(totalSessions) || totalSessions < 1 || totalSessions > 500 ||
      !Array.isArray(body.weekdays) || body.weekdays.length < 1 || body.weekdays.length > 7) {
    throw new AcademicHttpError(400, 'Cần ngày bắt đầu, lịch theo thứ và số buổi từ 1 đến 500.');
  }
  const weekdays = new Map<number, ReturnType<typeof sessionTime>>();
  for (const row of body.weekdays) {
    const day = sessionWeekday(row?.day);
    if (day === undefined || weekdays.has(day)) throw new AcademicHttpError(400, 'Thứ trong tuần không hợp lệ hoặc bị trùng.');
    weekdays.set(day, sessionTime(row.startTime, row.endTime));
  }
  const holidays = body.holidays ?? [];
  if (!Array.isArray(holidays) || holidays.length > 1000 ||
      holidays.some((date) => typeof date !== 'string' || !isScheduleDate(date))) {
    throw new AcademicHttpError(400, 'Ngày nghỉ phải theo định dạng YYYY-MM-DD.');
  }
  const skippedDates = new Set(holidays);
  const meet = normalizeScheduleMeetUrl(body.meetLink ?? schedule.meetLink);
  const room = academicText(body.room) || schedule.room;
  if (!meet.ok) throw new AcademicHttpError(400, 'Link phòng học không hợp lệ.');
  let titles: unknown[] = [];
  try {
    const parsed = JSON.parse(curriculum);
    if (Array.isArray(parsed)) titles = parsed;
  } catch { /* Older courses may have invalid curriculum JSON. */ }

  const sessions: SessionDraft[] = [];
  for (let timestamp = Date.parse(startDate); sessions.length < totalSessions; timestamp += SCHEDULE_DAY_MS) {
    const date = scheduleIsoDate(timestamp);
    if (!isScheduleDate(date)) throw new AcademicHttpError(400, 'Khoảng ngày lập lịch vượt quá giới hạn.');
    const range = weekdays.get(new Date(timestamp).getUTCDay());
    if (!range || skippedDates.has(date)) continue;
    const number = sessions.length + 1;
    const item = titles[number - 1];
    const title = academicText(item) || academicText((item as { title?: unknown } | null)?.title);
    sessions.push({
      sessionNumber: number, title: title || 'Buổi ' + number, sessionDate: date,
      ...range, meetLink: meet.value, room, status: 'SCHEDULED', originalDate: '', note: '', isCustomEdited: false,
    });
  }
  const config = {
    startDate, totalSessions, holidays: [...skippedDates], meetLink: meet.value, room, timezone: SCHEDULE_TIMEZONE,
    weekdays: [...weekdays].map(([day, range]) => ({ day, ...range })),
  };
  return { sessions, config };
}

function parseSessionEdits(value: unknown, generated: SessionDraft[], existing: PlannedSession[]): SessionEdit[] {
  if (value === undefined) return generated.map((draft) => ({ draft, explicitlyEdited: false }));
  if (!Array.isArray(value) || value.length !== generated.length) {
    throw new AcademicHttpError(400, 'Danh sách buổi học phải khớp với tổng số buổi.');
  }
  const existingById = new Map(existing.map((row) => [row.id, row]));
  const existingByNumber = new Map(existing.map((row) => [row.sessionNumber, row]));
  const seen = new Set<number>();
  return value.map((row, index) => {
    const number = Number(row?.sessionNumber ?? index + 1);
    const base = generated[number - 1];
    const id = academicText(row?.id ?? row?.sessionId);
    const previous = id ? existingById.get(id) : undefined;
    if (!row || !base || seen.has(number) || (id && previous?.sessionNumber !== number)) {
      throw new AcademicHttpError(400, 'Số thứ tự hoặc mã buổi học không hợp lệ.');
    }
    seen.add(number);
    const sessionDate = academicText(row.sessionDate ?? row.date ?? base.sessionDate);
    const meet = normalizeScheduleMeetUrl(row.meetLink ?? base.meetLink);
    const status = academicText(row.status || existingByNumber.get(number)?.status || base.status).toUpperCase();
    if (!isScheduleDate(sessionDate) || !meet.ok || !['SCHEDULED', 'RESCHEDULED', 'MAKEUP', 'CANCELLED'].includes(status)) {
      throw new AcademicHttpError(400, 'Ngày, link hoặc trạng thái buổi học không hợp lệ.');
    }
    const draft: SessionDraft = {
      ...base, sessionDate, ...sessionTime(row.startTime ?? base.startTime, row.endTime ?? base.endTime),
      title: academicText(row.title ?? row.sessionTitle) || base.title, meetLink: meet.value,
      room: academicText(row.room ?? base.room), status, note: academicText(row.note),
    };
    const explicitlyEdited = row.isCustomEdited === true || (row.isCustomEdited !== false &&
      (Object.keys(draft) as (keyof SessionDraft)[]).some((key) => draft[key] !== base[key]));
    draft.isCustomEdited = explicitlyEdited;
    return { id, draft, explicitlyEdited };
  }).sort((a, b) => a.draft.sessionNumber - b.draft.sessionNumber);
}

function timetableSchedulesOverlap(a: TimetableSchedule, b: TimetableSchedule, fromDate = '') {
  if (!a.sessions.length && !b.sessions.length && !a.overrides.length && !b.overrides.length) {
    return schedulePatternsOverlap(a, b) && (!fromDate ||
      schedulePatternsOverlap({ ...a, startDate: a.startDate > fromDate ? a.startDate : fromDate }, b));
  }
  const overlapsOn = (row: TimetableSession, other: TimetableSession) =>
    !other.isCancelled && schedulePatternsOverlap(
      { days: row.date, startDate: row.date, endDate: row.date, time: row.time },
      { days: other.date, startDate: other.date, endDate: other.date, time: other.time },
    );
  if (a.sessions.length || b.sessions.length) {
    const [planned, other] = a.sessions.length ? [a, b] : [b, a];
    const otherByDate = new Map<string, TimetableSession[]>();
    if (other.sessions.length) {
      for (const row of buildPlannedTimetableSessions(other, 0)) {
        const group = otherByDate.get(row.date) || [];
        group.push(row);
        otherByDate.set(row.date, group);
      }
    }
    return buildPlannedTimetableSessions(planned, 0)
      .filter((row) => !row.isCancelled && row.date >= fromDate)
      .some((row) => {
        const candidates = other.sessions.length ? otherByDate.get(row.date) || [] :
          buildTimetableSessions([other], getTimetableWindow(row.date, row.date), new Map());
        return candidates.some((candidate) => overlapsOn(row, candidate));
      });
  }
  const affectedDates = [...new Set([...a.overrides, ...b.overrides]
    .flatMap((override) => [overrideSourceDate(override), overrideDisplayDate(override)]).filter(Boolean))];
  for (const date of affectedDates.filter((date) => date >= fromDate)) {
    const window = getTimetableWindow(date, date);
    const aRows = buildTimetableSessions([a], window, new Map());
    const bRows = buildTimetableSessions([b], window, new Map());
    if (aRows.some((row) => !row.isCancelled && bRows.some((other) => overlapsOn(row, other)))) return true;
  }
  // Between adjusted days both classes follow their original recurring patterns.
  let startDate = fromDate;
  for (const date of affectedDates.filter((date) => date >= fromDate).sort()) {
    const end = scheduleIsoDate(Date.parse(date) - SCHEDULE_DAY_MS);
    const pattern = { ...a, startDate: a.startDate > startDate ? a.startDate : startDate,
      endDate: a.endDate && a.endDate < end ? a.endDate : end };
    if (schedulePatternsOverlap(pattern, b)) return true;
    startDate = scheduleIsoDate(Date.parse(date) + SCHEDULE_DAY_MS);
  }
  return schedulePatternsOverlap({ ...a, startDate: a.startDate > startDate ? a.startDate : startDate }, b);
}

type TeacherSlot = {
  courseId: string; teacherId: string | null; instructorName: string;
  course: { instructor: string; instructorId: string | null };
};
function sameScheduleInstructor(a: TeacherSlot, b: TeacherSlot) {
  if (a.teacherId && b.teacherId) return a.teacherId === b.teacherId;
  const name = (slot: TeacherSlot) => (slot.instructorName || slot.course.instructor).trim().toLowerCase();
  if (name(a) && name(a) === name(b)) return true;
  const [first, second] = [classTeacherId(a), classTeacherId(b)];
  // Không xác định được giảng viên thì giữ quy tắc cũ: hai lớp cùng khóa không trùng giờ.
  return first && second ? first === second : a.courseId === b.courseId;
}

async function checkPlannedInstructorConflict(tx: Prisma.TransactionClient, candidate: TimetableSchedule, today: string) {
  if (!activeClassStatus(candidate.status)) return;
  const peers = await tx.schedule.findMany({
    where: { id: { not: candidate.id }, status: { notIn: ['CANCELLED', 'COMPLETED'] } }, include: timetableInclude,
  });
  const conflict = peers.find((peer) => sameScheduleInstructor(candidate, peer) && timetableSchedulesOverlap(candidate, peer, today));
  if (conflict) {
    const details = { scheduleId: conflict.id, code: conflict.code, name: conflict.name };
    throw new AcademicHttpError(409, 'Trùng lịch giảng viên với lớp học phần khác.', { conflict: details, conflicts: [details] });
  }
}

app.post('/api/admin/schedules/:id/plan-sessions/preview', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const schedule = await getManagedSchedule(prisma, String(req.params.id), res.locals);
    const course = await prisma.course.findUniqueOrThrow({ where: { id: schedule.courseId }, select: { curriculum: true } });
    const { sessions, config } = generateCourseSessions(req.body || {}, schedule, course.curriculum);
    const previous = new Map(schedule.sessions.map((row) => [row.sessionNumber, row]));
    const today = scheduleClock.format(new Date()).slice(0, 10);
    res.json({
      sessions: sessions.map((draft) => {
        const existing = previous.get(draft.sessionNumber);
        const session = existing && (existing.sessionDate < today || existing.isCustomEdited) ? existing : draft;
        return { ...session, weekday: WEEKDAY_VN_NAMES[new Date(session.sessionDate).getUTCDay()],
          time: session.startTime + ' - ' + session.endTime };
      }),
      totalSessions: config.totalSessions,
    });
  } catch (error) {
    academicError(res, error);
  }
});

app.post('/api/admin/schedules/:id/plan-sessions', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const today = scheduleClock.format(new Date()).slice(0, 10);
    const result = await scheduleTransaction(async (tx) => {
      const schedule = await getManagedSchedule(tx, id, res.locals);
      const course = await tx.course.findUniqueOrThrow({ where: { id: schedule.courseId }, select: { curriculum: true } });
      const body = req.body || {};
      const { sessions: generated, config } = generateCourseSessions(body, schedule, course.curriculum);
      const edits = parseSessionEdits(body.sessions, generated, schedule.sessions);
      const existing = new Map(schedule.sessions.map((row) => [row.sessionNumber, row]));
      const [attendance, recordings, absences, assignments] = await Promise.all([
        tx.sessionAttendance.findMany({ where: { scheduleId: id }, select: { sessionDate: true } }),
        tx.sessionRecording.findMany({ where: { scheduleId: id }, select: { sessionDate: true } }),
        tx.absenceRequest.findMany({ where: { scheduleId: id }, select: { sessionDate: true } }),
        tx.classAssignment.findMany({ where: { scheduleId: id, sessionId: { not: null } }, select: { sessionId: true } }),
      ]);
      const linkedDates = new Set([...attendance, ...recordings, ...absences].map((row) => row.sessionDate));
      const linkedIds = new Set(assignments.map((row) => row.sessionId));
      const locked = (row: PlannedSession) => row.sessionDate < today || row.isCustomEdited ||
        linkedDates.has(row.sessionDate) || linkedDates.has(row.originalDate) || linkedIds.has(row.id) ||
        schedule.overrides.some((override) => overrideSourceDate(override) === row.sessionDate);
      const updated = edits.map(({ draft, explicitlyEdited }) => {
        const previous = existing.get(draft.sessionNumber);
        if (!previous) return { draft, previous };
        if (previous.sessionDate < today || (locked(previous) && !explicitlyEdited)) return { draft: previous, previous };
        if (previous.sessionDate !== draft.sessionDate) {
          if (draft.sessionDate < today) throw new AcademicHttpError(400, 'Không thể dời buổi học về ngày đã qua.');
          draft.originalDate = previous.originalDate || previous.sessionDate;
          if (explicitlyEdited && draft.status === 'SCHEDULED') draft.status = 'RESCHEDULED';
        } else {
          draft.originalDate = previous.originalDate;
        }
        return { draft, previous };
      });
      const removed = schedule.sessions.filter((row) => row.sessionNumber > config.totalSessions);
      if (removed.some(locked)) {
        throw new AcademicHttpError(409, 'Số buổi mới sẽ xóa buổi đã diễn ra, đã chỉnh riêng hoặc có dữ liệu liên kết.');
      }
      const dates = updated.map(({ draft }) => draft.sessionDate).sort();
      if (new Set(dates).size !== dates.length) {
        throw new AcademicHttpError(409, 'Có nhiều buổi cùng ngày sau khi giữ các buổi đã chỉnh. Vui lòng đổi ngày cho các buổi còn lại.');
      }
      const dateMoves = updated.filter(({ draft, previous }) => previous && previous.sessionDate !== draft.sessionDate);
      const linkedMoves = dateMoves.filter(({ previous }) => linkedDates.has(previous!.sessionDate));
      const movingDates = new Set(dateMoves.map(({ previous }) => previous!.sessionDate));
      if (dateMoves.some(({ draft }) => linkedDates.has(draft.sessionDate) && !movingDates.has(draft.sessionDate))) {
        throw new AcademicHttpError(409, 'Ngày đích đã có dữ liệu của một buổi khác.');
      }
      const movedBySource = new Map(dateMoves.map(({ draft, previous }) => [previous!.sessionDate, draft.sessionDate]));
      const legacyDates = schedule.sessions.length ? [] : (await preserveScheduleSessions(tx, schedule))
        .filter((date) => !dates.includes(date));
      const overrides = schedule.overrides.map((override) => {
        const moved = movedBySource.get(overrideSourceDate(override));
        if (!moved) return override;
        return { ...override, originalDate: moved,
          sessionDate: override.sessionDate === overrideSourceDate(override) ? moved : override.sessionDate };
      });
      const timestamp = new Date();
      const prospective = updated.map(({ draft, previous }, index): PlannedSession => ({
        ...draft, id: previous?.id || 'preview-' + index, scheduleId: id,
        createdAt: previous?.createdAt || timestamp, updatedAt: timestamp,
      }));
      await checkPlannedInstructorConflict(tx, { ...schedule, sessions: prospective, overrides }, today);

      // Date-keyed data follows the stable session ID, including when two dates are exchanged.
      const moveSessionData = async (fromDate: string, sessionDate: string) => {
        const where = { scheduleId: id, sessionDate: fromDate };
        await tx.sessionAttendance.updateMany({ where, data: { sessionDate } });
        await tx.sessionRecording.updateMany({ where, data: { sessionDate } });
        await tx.absenceRequest.updateMany({ where, data: { sessionDate } });
      };
      for (const { previous } of linkedMoves) await moveSessionData(previous!.sessionDate, 'moving-' + previous!.id);
      for (const { draft, previous } of linkedMoves) await moveSessionData('moving-' + previous!.id, draft.sessionDate);
      if (legacyDates.length) {
        await tx.scheduleSessionOverride.createMany({ data: legacyDates.map((date) => ({
          scheduleId: id, type: PRESERVED_SESSION, originalDate: date, sessionDate: date,
          time: schedule.time, room: schedule.room, meetLink: schedule.meetLink, note: schedule.note,
        })) });
      }
      for (const override of overrides) {
        const current = schedule.overrides.find((item) => item.id === override.id)!;
        if (current.originalDate !== override.originalDate || current.sessionDate !== override.sessionDate) {
          await tx.scheduleSessionOverride.update({
            where: { id: override.id }, data: { originalDate: override.originalDate, sessionDate: override.sessionDate },
          });
        }
      }
      if (removed.length) await tx.classSession.deleteMany({ where: { id: { in: removed.map((row) => row.id) } } });
      const newSessions = updated.filter(({ previous }) => !previous).map(({ draft }) => ({ ...draft, scheduleId: id }));
      if (newSessions.length) await tx.classSession.createMany({ data: newSessions });
      for (const { draft, previous } of updated) {
        if (previous && (Object.keys(draft) as (keyof SessionDraft)[]).some((key) => draft[key] !== previous[key])) {
          await tx.classSession.update({ where: { id: previous.id }, data: draft });
        }
      }
      const sessions = await tx.classSession.findMany({ where: { scheduleId: id }, orderBy: { sessionNumber: 'asc' } });
      const times = [...new Set(config.weekdays.map((item) => item.startTime + ' - ' + item.endTime))].join(' / ');
      const saved = await tx.schedule.update({
        where: { id },
        data: {
          startDate: dates[0], endDate: dates[dates.length - 1], days: config.weekdays.map(({ day }) => WEEKDAY_VN_NAMES[day]).join(', '),
          time: times, totalSessions: sessions.length, scheduleConfig: JSON.stringify(config), meetLink: config.meetLink, room: config.room,
        },
      });
      return { schedule: saved, sessions };
    });
    academicStudentsCache.clear();
    publicCoursesCache.clear();
    res.json({ success: true, ...result });
  } catch (error) {
    academicError(res, error);
  }
});

app.post('/api/admin/schedules/:id/quick-sessions', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const { mode, sessionDate, days, startDate, endDate, startTime, endTime, time, meetLink, title, note, notifyEmail } = req.body || {};
    if (mode !== 'single' && mode !== 'recurring') {
      return res.status(400).json({ error: 'Vui lòng chọn thêm một buổi hoặc lặp hằng tuần.' });
    }
    const timeText = `${startTime} - ${endTime}`;
    const timeRange = parseTimeRangeMinutes(timeText);
    const suppliedRange = typeof time === 'string' ? parseTimeRangeMinutes(time) : null;
    if (![startTime, endTime].every((value) => typeof value === 'string' && /^\d{2}:\d{2}$/.test(value)) ||
        !timeRange || (time !== undefined && (suppliedRange?.[0] !== timeRange[0] || suppliedRange?.[1] !== timeRange[1]))) {
      return res.status(400).json({ error: 'Vui lòng nhập giờ bắt đầu và kết thúc hợp lệ (HH:mm).' });
    }
    const urlCheck = normalizeScheduleMeetUrl(meetLink);
    if (!urlCheck.ok) {
      return res.status(400).json({ error: 'Link phòng học phải bắt đầu bằng http:// hoặc https://.' });
    }

    const dayTokens = typeof days === 'string' ? days.split(/[,;]+/) : Array.isArray(days) ? days : [];
    const cleanDays = dayTokens.map((day) => typeof day === 'string' ? day.trim() : '');
    if (mode === 'single' && (typeof sessionDate !== 'string' || !isScheduleDate(sessionDate))) {
      return res.status(400).json({ error: 'Ngày buổi học không hợp lệ (YYYY-MM-DD).' });
    }
    if (mode === 'recurring' && (
      typeof startDate !== 'string' || typeof endDate !== 'string' ||
      !isScheduleDate(startDate) || !isScheduleDate(endDate) || startDate > endDate ||
      !cleanDays.length || cleanDays.some((day) => !scheduleWeekdays(day).length || scheduleExplicitDates(day).length)
    )) {
      return res.status(400).json({ error: 'Vui lòng chọn thứ trong tuần và khoảng ngày hợp lệ (YYYY-MM-DD).' });
    }
    const cleanNote = [mode === 'single' && typeof title === 'string' ? title.trim() : '', typeof note === 'string' ? note.trim() : '']
      .filter(Boolean).join('\n');
    const pattern: SchedulePattern = { days: cleanDays.join(', '), time: timeText, startDate, endDate };
    const requestedDates: string[] = mode === 'single' ? [sessionDate] : regularScheduleDates(pattern, startDate, endDate);
    if (!requestedDates.length) return res.status(400).json({ error: 'Khoảng ngày đã chọn không có buổi học.' });

    const result = await scheduleTransaction(async (tx) => {
      const current = await tx.schedule.findUnique({ where: { id }, include: timetableInclude });
      if (!current) return { status: 404 as const, error: 'Không tìm thấy lớp học phần.' };
      if (isForeignClass(res.locals, current)) {
        return { status: 403 as const, error: 'Không có quyền thêm buổi học cho lớp này.' };
      }
      if (['CANCELLED', 'COMPLETED'].includes(current.status)) {
        return { status: 400 as const, error: 'Lớp đã kết thúc hoặc đã hủy.' };
      }

      const single = mode === 'single';
      if (!single && current.sessions.length) {
        return { status: 409 as const, error: 'Lớp đã có lịch từng buổi. Dùng Lập lịch cả khóa để đổi lịch lặp.' };
      }
      const effectiveMeet = urlCheck.value || current.meetLink;
      if (single) {
        const existing = current.overrides.find((override) =>
          override.type === 'MAKEUP' && override.sessionDate === sessionDate && override.time === timeText &&
          override.meetLink === effectiveMeet && override.note === cleanNote,
        );
        if (existing) return { status: 201 as const, schedule: current, override: existing, students: [] };
      }

      const preservedDates = single ? [] : await preserveScheduleSessions(tx, current);
      const replaced = new Set([...preservedDates, ...current.overrides.map(overrideSourceDate)]);
      const dates = single ? requestedDates : requestedDates.filter((date) => !replaced.has(date));
      const conflict = await detectQuickSessionConflict(tx, current, new Set(dates), timeRange, single);
      if (conflict) return { status: 409 as const, error: 'Trùng lịch giảng viên.', conflict };

      if (single) {
        const override = await tx.scheduleSessionOverride.create({
          data: { scheduleId: id, type: 'MAKEUP', sessionDate, time: timeText, meetLink: effectiveMeet, note: cleanNote },
        });
        const students = current.isPublished ? (await scheduleRecipientsById(tx, [current])).get(id) || [] : [];
        await createScheduleNotification(tx, students, 'SCHEDULE_CHANGED', 'Thêm buổi học',
          `Lớp ${current.code || current.name} · ${current.course.title}: ${formatDisplayDateVn(sessionDate)} · ${timeText}.`);
        return { status: 201 as const, schedule: { ...current, overrides: [...current.overrides, override] }, override, students };
      }

      if (preservedDates.length) {
        // Preserve the regular session at the original date used by attendance and recordings.
        await tx.scheduleSessionOverride.createMany({
          data: preservedDates.map((date) => ({
            scheduleId: id, type: PRESERVED_SESSION, originalDate: date, sessionDate: date,
            time: current.time, room: current.room, meetLink: current.meetLink, note: current.note,
          })),
        });
      }
      const schedule = await tx.schedule.update({
        where: { id },
        data: { ...pattern, ...(meetLink !== undefined ? { meetLink: urlCheck.value } : {}), ...(note !== undefined ? { note: cleanNote } : {}) },
        include: timetableInclude,
      });
      const sessionsPreview = dates.map((date) => buildTimetableSession(schedule, date, 0));
      return { status: 200 as const, schedule, sessionsPreview };
    });

    if ('error' in result) return res.status(result.status).json({ error: result.error, conflict: result.conflict });
    academicStudentsCache.clear();
    publicCoursesCache.clear();
    const schedule = {
      ...result.schedule,
      overrides: result.schedule.overrides.filter((override) => override.type !== PRESERVED_SESSION),
    };
    if (result.status === 200) {
      return res.json({ success: true, mode, createdCount: result.sessionsPreview.length, sessionsPreview: result.sessionsPreview, schedule });
    }

    notificationsCache.clear();
    const { override, students } = result;
    let emailSummary = emptyScheduleEmailSummary();
    if (notifyEmail !== false && students.length) {
      const subject = quickSessionSubject(schedule, override);
      const meetUrl = normalizeScheduleMeetUrl(override.meetLink).value;
      const html = buildAcademicEmailHtml('Thông báo thêm buổi học', [
        `Lớp <strong>${escapeHtml(schedule.code || schedule.name)}</strong> · ${escapeHtml(schedule.course.title)}`,
        `${formatDisplayDateVn(sessionDate)} · ${timeText}`,
        escapeHtml(cleanNote),
        meetUrl ? `Link phòng học: <a href="${escapeHtml(meetUrl)}">${escapeHtml(meetUrl)}</a>` : '',
      ].filter(Boolean), 'Xem Thời khóa biểu của tôi', `${getLmsSiteOrigin()}/dashboard/schedule`);
      emailSummary = await sendScheduleEmails(students, subject, html, 'SCHEDULE_CHANGED', schedule.courseId);
    }
    return res.status(201).json({ success: true, mode, createdCount: 1, override, schedule, emailSummary });
  } catch (err) {
    console.error('POST /api/admin/schedules/:id/quick-sessions error:', err);
    return res.status(500).json({ error: 'Không thể thêm buổi học.' });
  }
});

app.post('/api/admin/schedules/:id/overrides', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const { type, originalDate, sessionDate, time, room, meetLink, note, notifyEmail } = req.body || {};

    const schedule = await prisma.schedule.findUnique({
      where: { id },
      include: timetableInclude,
    });
    if (!schedule) return res.status(404).json({ error: 'Không tìm thấy lớp học phần.' });
    if (isForeignClass(res.locals, schedule)) {
      return res.status(403).json({ error: 'Không có quyền điều chỉnh buổi học của lớp này.' });
    }

    const cleanType = String(type || 'RESCHEDULED').trim().toUpperCase();
    if (!OVERRIDE_TYPES.has(cleanType)) {
      return res.status(400).json({ error: 'Loại điều chỉnh không hợp lệ (RESCHEDULED, MAKEUP, CANCELLED).' });
    }

    const cleanSessionDate = String(sessionDate || '').trim();
    const cleanOriginalDate = cleanType === 'MAKEUP' ? '' : String(originalDate || cleanSessionDate).trim();
    if (!isScheduleDate(cleanSessionDate)) {
      return res.status(400).json({ error: 'Ngày buổi học không hợp lệ (định dạng YYYY-MM-DD).' });
    }
    if (cleanOriginalDate && !isScheduleDate(cleanOriginalDate)) {
      return res.status(400).json({ error: 'Ngày gốc không hợp lệ (định dạng YYYY-MM-DD).' });
    }

    const cleanTime = String(time || schedule.time || '').trim();
    if (!parseTimeRangeMinutes(cleanTime)) {
      return res.status(400).json({ error: 'Vui lòng nhập khung giờ hợp lệ (HH:mm - HH:mm).' });
    }

    const urlCheck = normalizeScheduleMeetUrl(meetLink);
    if (!urlCheck.ok) {
      return res.status(400).json({ error: 'Link phòng học phải bắt đầu bằng http:// hoặc https://.' });
    }

    const cleanRoom = String(room || '').trim();
    const cleanNote = String(note || '').trim();

    // Buổi bù có thể gửi kèm originalDate của buổi được bù để thông báo nêu thời gian cũ (không lưu vào override).
    const makeupForDate = cleanType === 'MAKEUP' && isScheduleDate(String(originalDate || '').trim())
      ? String(originalDate).trim() : '';

    const { override, students, teacher, timing } = await scheduleTransaction(async (tx) => {
      const current = await tx.schedule.findUnique({ where: { id }, include: timetableInclude });
      if (!current || isForeignClass(res.locals, current)) {
        return { override: null, students: [], teacher: null, timing: null };
      }
      const planned = current.sessions.find((row) => row.sessionDate === cleanOriginalDate) ||
        current.sessions.find((row) => row.originalDate && row.originalDate === cleanOriginalDate);
      const sourceDate = cleanType === 'MAKEUP' ? '' : planned?.sessionDate || cleanOriginalDate;
      const existing = current.overrides.find((item) => cleanType === 'MAKEUP'
        ? item.type === 'MAKEUP' && item.sessionDate === cleanSessionDate && item.time === cleanTime
        : item.type !== 'MAKEUP' && overrideSourceDate(item) === sourceDate);
      const data = {
        type: cleanType, originalDate: sourceDate, sessionDate: cleanSessionDate,
        time: cleanTime, room: cleanRoom, meetLink: urlCheck.value, note: cleanNote,
      };
      const changed = !existing ||
        existing.type !== data.type || existing.originalDate !== data.originalDate ||
        existing.sessionDate !== data.sessionDate || existing.time !== data.time ||
        existing.room !== data.room || existing.meetLink !== data.meetLink || existing.note !== data.note;
      // Thời gian cũ phải đọc trước khi ghi override mới.
      const slotOn = (date: string) => {
        const session = current.sessions.find((row) => row.sessionDate === date);
        if (session) return { date, time: `${session.startTime} - ${session.endTime}` };
        const moved = current.overrides.find((item) => item.type !== 'CANCELLED' && overrideSourceDate(item) === date);
        return { date, time: moved?.time || current.time };
      };
      const replaced = existing && changed && existing.type !== 'CANCELLED'
        ? { date: existing.sessionDate, time: existing.time } : null;
      const previous = cleanType === 'MAKEUP'
        ? replaced || (makeupForDate ? slotOn(makeupForDate) : null)
        : replaced || (planned
          ? { date: planned.sessionDate, time: `${planned.startTime} - ${planned.endTime}` }
          : { date: sourceDate, time: current.time });
      const slotText = (slot: { date: string; time: string }) =>
        `${WEEKDAY_VN_NAMES[new Date(slot.date).getUTCDay()]}, ${formatDisplayDateVn(slot.date)} · ${slot.time}`;
      const timing = {
        previous: previous ? slotText(previous) : 'không có (buổi học bổ sung)',
        next: cleanType === 'CANCELLED' ? 'không có (buổi học bị hủy)' : slotText({ date: cleanSessionDate, time: cleanTime }),
        reason: cleanNote || 'Không ghi lý do',
      };
      const override = existing
        ? changed ? await tx.scheduleSessionOverride.update({ where: { id: existing.id }, data }) : existing
        : await tx.scheduleSessionOverride.create({ data: { ...data, scheduleId: id } });

      if (changed && current.sessions.length && cleanType !== 'CANCELLED') {
        await checkPlannedInstructorConflict(tx, {
          ...current, overrides: [...current.overrides.filter((item) => item.id !== override.id), override],
        }, scheduleClock.format(new Date()).slice(0, 10));
      }
      const students = current.isPublished ? (await scheduleRecipientsById(tx, [current])).get(id) || [] : [];
      const content = `Lớp ${current.code || current.name} · ${current.course.title}: ${getOverrideChangeLabel(override)}. ` +
        `Thời gian cũ: ${timing.previous}. Thời gian mới: ${timing.next}. Lý do: ${timing.reason}.`;
      if (changed && current.isPublished) {
        await createScheduleNotification(tx, students, 'SCHEDULE_CHANGED', getOverrideChangeLabel(override), content);
      }
      // Báo giảng viên phụ trách lớp nếu người thao tác là người khác.
      const teacherId = classTeacherId(current);
      const teacher = changed && teacherId && teacherId !== res.locals.userId
        ? await tx.user.findUnique({ where: { id: teacherId }, select: { id: true, name: true, email: true } })
        : null;
      if (teacher) {
        await createScheduleNotification(tx, [teacher], 'SCHEDULE_CHANGED', getOverrideChangeLabel(override), content);
      }
      return { override, students, teacher, timing };
    });
    if (!override) return res.status(403).json({ error: 'Không có quyền điều chỉnh buổi học của lớp này.' });

    notificationsCache.clear();
    let emailSummary = emptyScheduleEmailSummary();
    if (notifyEmail !== false && (students.length || teacher) && timing) {
      const siteOrigin = getPublicSiteOrigin();
      const changeLabel = getOverrideChangeLabel(override);
      const classLabel = `${schedule.code ? `[${schedule.code}] ` : ''}${schedule.name}`;
      const effectiveRoom = cleanRoom || schedule.room || 'Online · Google Meet';
      const effectiveMeet = urlCheck.value || schedule.meetLink || '';
      const subject = scheduleOverrideSubject(schedule, override);
      const lines = [
        `Lớp học phần <strong>${escapeHtml(classLabel)}</strong> (${escapeHtml(schedule.course?.title || '')}) có cập nhật lịch học: <strong>${escapeHtml(changeLabel)}</strong>.`,
        `Thời gian cũ: <strong>${escapeHtml(timing.previous)}</strong>`,
        `Thời gian mới: <strong>${escapeHtml(timing.next)}</strong>`,
        cleanType !== 'CANCELLED' ? `Phòng học: <strong>${escapeHtml(effectiveRoom)}</strong>` : '',
        `Lý do: ${escapeHtml(timing.reason)}`,
        cleanType !== 'CANCELLED' && effectiveMeet ? `Link phòng học: <a href="${escapeHtml(effectiveMeet)}">${escapeHtml(effectiveMeet)}</a>` : '',
        `Nếu lịch điều chỉnh chưa phù hợp, vui lòng liên hệ trung tâm (<a href="${siteOrigin}/contact">${siteOrigin}/contact</a>) để được hỗ trợ.`,
      ];
      const html = buildAcademicEmailHtml(
        `Thông báo ${changeLabel.toLowerCase()} — ${formatDisplayDateVn(cleanSessionDate)}`,
        lines,
        'Xem Thời khóa biểu của tôi',
        `${getLmsSiteOrigin()}/dashboard/schedule`,
        { badge: changeLabel.toUpperCase() }
      );
      emailSummary = await sendScheduleEmails(students, subject, html, 'SCHEDULE_CHANGED', schedule.courseId);
      if (teacher) await sendScheduleEmails([teacher], subject, html, 'SCHEDULE_CHANGED', schedule.courseId);
    }

    academicStudentsCache.clear();
    publicCoursesCache.clear();

    res.status(201).json({
      success: true,
      override,
      changeLabel: getOverrideChangeLabel(override),
      notifiedPublishedClass: students.length > 0,
      emailSummary,
    });
  } catch (err) {
    if (err instanceof AcademicHttpError) return academicError(res, err);
    console.error('POST /api/admin/schedules/:id/overrides error:', err);
    res.status(500).json({ error: 'Không thể lưu điều chỉnh buổi học.' });
  }
});

app.delete('/api/admin/schedules/:id/overrides/:overrideId', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const overrideId = String(req.params.overrideId);
    const schedule = await prisma.schedule.findUnique({
      where: { id },
      include: { course: { select: { instructorId: true } } },
    });
    if (!schedule) return res.status(404).json({ error: 'Không tìm thấy lớp học phần.' });
    if (isForeignClass(res.locals, schedule)) {
      return res.status(403).json({ error: 'Không có quyền xóa điều chỉnh buổi học này.' });
    }

    await prisma.scheduleSessionOverride.deleteMany({
      where: { id: overrideId, scheduleId: id },
    });
    academicStudentsCache.clear();
    publicCoursesCache.clear();
    res.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/admin/schedules/:id/overrides/:overrideId error:', err);
    res.status(500).json({ error: 'Không thể xóa điều chỉnh buổi học.' });
  }
});

const attendanceStatuses = new Set(['PRESENT', 'ABSENT', 'EXCUSED', 'LATE']);

const verifiedSessionCompletions = {
  where: { status: 'VERIFIED' },
  select: { sessionDate: true, sessionNumber: true, curriculumIndex: true, verifiedByName: true, verifiedAt: true },
  orderBy: [{ sessionDate: 'asc' }, { scheduleId: 'asc' }],
} satisfies Prisma.Enrollment$sessionCompletionsArgs;

type VerifiedCompletion = Prisma.SessionCompletionGetPayload<{ select: typeof verifiedSessionCompletions.select }>;

function readEnrollmentArray(value: string): unknown[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function verifiedProgress(
  completions: VerifiedCompletion[],
  course: { curriculum: string; lessons: number },
  schedule?: { totalSessions: number },
) {
  const completedIndexes = new Set<number>();
  const verifiedCompletions = completions.filter(({ curriculumIndex }) => {
    if (curriculumIndex === null) return true;
    if (completedIndexes.has(curriculumIndex)) return false;
    completedIndexes.add(curriculumIndex);
    return true;
  });
  const verifiedSessionsCount = verifiedCompletions.length;
  const totalProgressSessions = schedule?.totalSessions || readEnrollmentArray(course.curriculum).length || course.lessons || 0;
  const verifiedCurriculumIndexes = [...completedIndexes].sort((a, b) => a - b);
  return {
    verifiedSessionsCount, totalProgressSessions, verifiedCurriculumIndexes, verifiedCompletions,
    progressPercent: totalProgressSessions > 0 ? Math.min(100, Math.round(verifiedSessionsCount / totalProgressSessions * 100)) : 0,
  };
}

function enrollmentProgressSchedule(
  enrollment: { registeredScheduleId: string | null; registeredScheduleIds: string },
  schedules: { id: string; status: string; totalSessions: number }[],
) {
  const assigned = parseScheduleIds(enrollment);
  return assigned.map((id) => schedules.find((schedule) => schedule.id === id && schedule.status !== 'CANCELLED'))
    .find((schedule) => schedule !== undefined);
}

const findTimetableSession = (schedule: TimetableSchedule, date: string, enrolledCount = 0) => {
  const sameDay = buildTimetableSessions([schedule], getWeekWindow(date), new Map([[schedule.id, enrolledCount]]))
    .filter((session) => session.date === date);
  return sameDay.find((session) => session.overrideId && !session.isCancelled) ||
    sameDay.find((session) => !session.isCancelled) || sameDay[0];
};

function completionSessionWhere(session: TimetableSession): Prisma.SessionCompletionWhereInput {
  const matches: Prisma.SessionCompletionWhereInput[] = [{ sessionDate: session.date }];
  if (session.sessionId) matches.push({ sessionId: session.sessionId });
  if (session.originalDate) matches.push({ sessionDate: session.originalDate, sessionId: null });
  return { OR: matches };
}

function completionsByUser<T extends { userId: string; sessionDate: string }>(records: T[], sessionDate: string) {
  const matches = new Map<string, T>();
  for (const record of records) {
    if (record.sessionDate === sessionDate || !matches.has(record.userId)) matches.set(record.userId, record);
  }
  return matches;
}

app.get('/api/instructor/dashboard-summary', authenticateToken, requireAdminOrInstructor, async (_req, res) => {
  try {
    const scope = res.locals.userRole === 'INSTRUCTOR' ? await instructorScope(res.locals.userId) : null;
    const today = scheduleClock.format(new Date()).slice(0, 10);
    const [schedules, pendingGradingCount, unresolvedQuestionsCount] = await Promise.all([
      prisma.schedule.findMany({
        where: {
          isPublished: true, status: { notIn: ['CANCELLED', 'COMPLETED'] },
          ...(scope ? { id: { in: [...scope.taught] } } : {}),
        },
        include: timetableInclude,
      }),
      prisma.assignmentSubmission.count({
        where: { status: { in: ['SUBMITTED', 'LATE'] }, ...(scope ? { assignment: { scheduleId: { in: [...scope.taught] } } } : {}) },
      }),
      prisma.discussion.count({
        where: {
          isResolved: false,
          ...(scope ? { OR: [
            { scheduleId: null, courseId: { in: [...scope.courseIds] } },
            { scheduleId: { in: [...scope.taught] } },
            { courseId: { in: [...scope.owned] }, scheduleId: { notIn: [...scope.foreign] } },
          ] } : {}),
        },
      }),
    ]);
    const todayClassesCount = new Set(buildTimetableSessions(schedules, getTimetableWindow(today, today), new Map())
      .filter((session) => !session.isCancelled).map((session) => session.scheduleId)).size;
    res.set('Cache-Control', 'private, no-store');
    res.json({ todayClassesCount, pendingGradingCount, unresolvedQuestionsCount });
  } catch (error) {
    academicError(res, error);
  }
});

app.get('/api/admin/schedules/:id/session-detail', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const scheduleId = String(req.params.id);
    const sessionDate = getQueryString(req.query.date);
    if (!isScheduleDate(sessionDate)) return res.status(400).json({ error: 'Ngày buổi học không hợp lệ (YYYY-MM-DD).' });
    const schedule = await prisma.schedule.findUnique({ where: { id: scheduleId }, include: timetableInclude });
    if (!schedule) return res.status(404).json({ error: 'Không tìm thấy lớp học phần.' });
    if (isForeignClass(res.locals, schedule)) {
      return res.status(403).json({ error: 'Không có quyền xem chi tiết buổi học này.' });
    }

    const members = (await scheduleRecipientsById(prisma, [schedule])).get(scheduleId) || [];
    const session = findTimetableSession(schedule, sessionDate, members.length);
    if (!session) return res.status(404).json({ error: 'Không tìm thấy buổi học trong ngày đã chọn.' });
    const planned = schedule.sessions.find((item) => item.id === session.sessionId);
    const dates = [...new Set([sessionDate, session.originalDate, planned?.sessionDate, planned?.originalDate]
      .filter((date): date is string => Boolean(date)))];
    const subjects = [schedulePublishedSubject(schedule), ...schedule.overrides
      .filter((override) => override.type !== PRESERVED_SESSION && dates.includes(overrideDisplayDate(override)))
      .flatMap((override) => override.type === 'MAKEUP'
        ? [scheduleOverrideSubject(schedule, override), quickSessionSubject(schedule, override)]
        : [scheduleOverrideSubject(schedule, override)])];
    const [attendance, completions, recordings, absenceRequests, emailLogs, documents, assignments] = await Promise.all([
      prisma.sessionAttendance.findMany({ where: { scheduleId, sessionDate: { in: dates } } }),
      prisma.sessionCompletion.findMany({
        where: { scheduleId, courseId: schedule.courseId, ...completionSessionWhere(session) },
        orderBy: { verifiedAt: 'desc' },
      }),
      prisma.sessionRecording.findMany({ where: { scheduleId, sessionDate: { in: dates } }, orderBy: { createdAt: 'desc' } }),
      prisma.absenceRequest.findMany({ where: { scheduleId, sessionDate: { in: dates } }, orderBy: { createdAt: 'desc' } }),
      prisma.emailLog.findMany({
        where: {
          courseId: schedule.courseId, status: { not: 'SENDING' }, subject: { in: subjects },
          toEmail: { in: members.map((member) => member.email.trim().toLowerCase()) },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      prisma.studyDocument.findMany({
        where: { status: 'ACTIVE', OR: [{ scheduleId }, { courseId: schedule.courseId, scheduleId: null }] },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.classAssignment.findMany({
        where: { scheduleId }, orderBy: { dueAt: 'asc' },
        include: { submissions: { select: { status: true } } },
      }),
    ]);
    const attendanceByUser = new Map<string, typeof attendance[number]>();
    for (const record of attendance) {
      if (record.sessionDate === sessionDate || !attendanceByUser.has(record.userId)) {
        attendanceByUser.set(record.userId, record);
      }
    }
    const completionByUser = completionsByUser(completions, sessionDate);
    const students = members.map(({ id, name, email, studentCode }) => {
      const record = attendanceByUser.get(id);
      const completion = completionByUser.get(id);
      return {
        userId: id, name, email, studentCode, attendanceStatus: record?.status ?? null, attendanceNote: record?.note ?? '',
        completionStatus: completion?.status === 'VERIFIED' ? 'VERIFIED' : 'UNVERIFIED',
        verifiedByName: completion?.verifiedByName ?? null, verifiedAt: completion?.verifiedAt ?? null,
        completionNote: completion?.note ?? '',
      };
    });
    res.json({
      schedule: {
        ...schedule, overrides: schedule.overrides.filter((override) => override.type !== PRESERVED_SESSION),
        effectiveInstructor: session.instructor, enrolledCount: members.length,
        availableSlots: Math.max(0, schedule.maxStudents - members.length),
      },
      sessionDate, session, students, recordings, absenceRequests,
      documents: documents.map((doc) => ({ ...doc, scope: doc.scheduleId ? 'CLASS' : 'COURSE' })),
      assignments: assignments.map(({ id, title, description, dueAt, allowLate, isPublished, attachmentUrl, submissions }) => ({
        id, title, description, dueAt, allowLate, isPublished, attachmentUrl,
        submissionCount: submissions.length, gradedCount: submissions.filter(isGradedSubmission).length,
      })),
      recentEmailLogs: emailLogs.map((log) => ({ ...log, recipient: log.toEmail })),
    });
  } catch (error) {
    console.error('GET /api/admin/schedules/:id/session-detail error:', error);
    res.status(500).json({ error: 'Không thể tải chi tiết buổi học.' });
  }
});

app.put('/api/admin/schedules/:id/attendance', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const scheduleId = String(req.params.id);
    const { sessionDate, records } = req.body || {};
    if (typeof sessionDate !== 'string' || !isScheduleDate(sessionDate) || !Array.isArray(records) || !records.length) {
      return res.status(400).json({ error: 'Vui lòng nhập ngày hợp lệ và ít nhất một bản ghi điểm danh.' });
    }
    const recordsByUser = new Map<string, { userId: string; status: string; note: string }>();
    for (const record of records) {
      if (typeof record?.userId !== 'string' || !record.userId.trim() || !attendanceStatuses.has(record.status) ||
          (record.note !== undefined && typeof record.note !== 'string')) {
        return res.status(400).json({ error: 'Thông tin học viên hoặc trạng thái điểm danh không hợp lệ.' });
      }
      const userId = record.userId.trim();
      recordsByUser.set(userId, { userId, status: record.status, note: record.note?.trim() || '' });
    }

    const result = await scheduleTransaction(async (tx) => {
      const schedule = await tx.schedule.findUnique({ where: { id: scheduleId }, include: timetableInclude });
      if (!schedule) return { status: 404, error: 'Không tìm thấy lớp học phần.' };
      if (isForeignClass(res.locals, schedule)) {
        return { status: 403, error: 'Không có quyền điểm danh lớp học phần này.' };
      }
      const session = findTimetableSession(schedule, sessionDate);
      if (!session || session.isCancelled) {
        return { status: 400, error: 'Chỉ có thể điểm danh một buổi học đang diễn ra theo lịch.' };
      }
      const students = (await scheduleRecipientsById(tx, [schedule])).get(scheduleId) || [];
      const memberIds = new Set(students.map((student) => student.id));
      if ([...recordsByUser.keys()].some((userId) => !memberIds.has(userId))) {
        return { status: 400, error: 'Có học viên chưa được xếp vào lớp học phần này.' };
      }

      const saved = [];
      for (const { userId, status, note } of recordsByUser.values()) {
        const markedById = res.locals.userId;
        saved.push(await tx.sessionAttendance.upsert({
          where: { scheduleId_sessionDate_userId: { scheduleId, sessionDate, userId } },
          create: { scheduleId, sessionDate, userId, status, note, markedById },
          update: { status, note, markedById },
        }));
      }
      return { records: saved };
    });
    if ('error' in result) return res.status(result.status ?? 500).json({ error: result.error });
    res.json({ success: true, savedCount: result.records.length, records: result.records });
  } catch (error) {
    console.error('PUT /api/admin/schedules/:id/attendance error:', error);
    res.status(500).json({ error: 'Không thể lưu điểm danh buổi học.' });
  }
});

app.put('/api/admin/schedules/:id/session-completion', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const scheduleId = String(req.params.id);
    const { sessionDate, sessionId, sessionNumber, curriculumIndex, records } = req.body || {};
    if (typeof sessionDate !== 'string' || !isScheduleDate(sessionDate) || !Array.isArray(records) || !records.length ||
        (sessionId != null && (typeof sessionId !== 'string' || !sessionId.trim())) ||
        (sessionNumber != null && (!Number.isInteger(sessionNumber) || sessionNumber < 1 || sessionNumber > 2147483647)) ||
        (curriculumIndex != null && (!Number.isInteger(curriculumIndex) || curriculumIndex < 0 || curriculumIndex > 2147483647))) {
      return res.status(400).json({ error: 'Thông tin buổi học hoặc danh sách xác nhận không hợp lệ.' });
    }
    const recordsByUser = new Map<string, { completed: boolean; note?: string }>();
    for (const record of records) {
      if (typeof record?.userId !== 'string' || !record.userId.trim() || typeof record.completed !== 'boolean' ||
          (record.note !== undefined && typeof record.note !== 'string')) {
        return res.status(400).json({ error: 'Thông tin học viên hoặc trạng thái hoàn thành không hợp lệ.' });
      }
      recordsByUser.set(record.userId.trim(), { completed: record.completed, note: record.note?.trim() });
    }

    const verifiedById = res.locals.userId as string;
    const result = await scheduleTransaction(async (tx) => {
      const schedule = await tx.schedule.findUnique({ where: { id: scheduleId }, include: timetableInclude });
      if (!schedule) return { status: 404, error: 'Không tìm thấy lớp học phần.' };
      if (isForeignClass(res.locals, schedule)) {
        return { status: 403, error: 'Không có quyền xác nhận hoàn thành cho lớp học phần này.' };
      }
      const session = findTimetableSession(schedule, sessionDate);
      if (!session || session.isCancelled) {
        return { status: 400, error: 'Chỉ có thể xác nhận hoàn thành cho buổi học có trong lịch và chưa bị hủy.' };
      }
      if (session.sessionId && sessionId != null && sessionId.trim() !== session.sessionId) {
        return { status: 400, error: 'Mã buổi học không khớp với lịch đã chọn.' };
      }

      const enrollments = await tx.enrollment.findMany({
        where: { courseId: schedule.courseId, userId: { in: [...recordsByUser.keys()] }, accessStatus: 'ACTIVE' },
        select: { id: true, userId: true, registeredScheduleId: true, registeredScheduleIds: true },
      });
      if (enrollments.length !== recordsByUser.size || enrollments.some((enrollment) => !parseScheduleIds(enrollment).includes(scheduleId))) {
        return { status: 400, error: 'Có học viên chưa được xếp vào lớp học phần này.' };
      }
      const verifier = await tx.user.findUniqueOrThrow({ where: { id: verifiedById }, select: { name: true } });
      const existing = await tx.sessionCompletion.findMany({
        where: { scheduleId, enrollmentId: { in: enrollments.map(({ id }) => id) }, ...completionSessionWhere(session) },
        orderBy: { verifiedAt: 'desc' },
      });
      const existingByUser = completionsByUser(existing, sessionDate);
      const verifiedAt = new Date();
      const resolvedSessionNumber = session.sessionNumber ?? sessionNumber ?? undefined;
      const resolvedCurriculumIndex = session.sessionNumber != null ? session.sessionNumber - 1 : curriculumIndex ??
        (resolvedSessionNumber == null ? undefined : resolvedSessionNumber - 1);
      const saved = [];
      for (const { id: enrollmentId, userId } of enrollments) {
        const record = recordsByUser.get(userId)!;
        const data = {
          status: record.completed ? 'VERIFIED' : 'REVOKED', note: record.note,
          verifiedById, verifiedByName: verifier.name, verifiedAt,
          sessionId: session.sessionId ?? sessionId?.trim(),
          sessionNumber: resolvedSessionNumber, curriculumIndex: resolvedCurriculumIndex,
        };
        const previousDate = existingByUser.get(userId)?.sessionDate ?? sessionDate;
        saved.push(await tx.sessionCompletion.upsert({
          where: { enrollmentId_scheduleId_sessionDate: { enrollmentId, scheduleId, sessionDate: previousDate } },
          create: { ...data, enrollmentId, courseId: schedule.courseId, scheduleId, sessionDate, userId },
          update: { ...data, sessionDate },
        }));
      }
      return { records: saved };
    }, true);
    if ('error' in result) return res.status(result.status ?? 500).json({ error: result.error });
    const verifiedCount = result.records.filter((record) => record.status === 'VERIFIED').length;
    res.json({ success: true, verifiedCount, revokedCount: result.records.length - verifiedCount, records: result.records });
  } catch (error) {
    console.error('PUT /api/admin/schedules/:id/session-completion error:', error);
    res.status(500).json({ error: 'Không thể lưu xác nhận hoàn thành buổi học.' });
  }
});

app.post('/api/admin/schedules/transfer-student', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const body = req.body || {};
    const userId = academicText(body.userId);
    const courseId = academicText(body.courseId);
    const fromScheduleId = academicText(body.fromScheduleId);
    const toScheduleId = academicText(body.toScheduleId);
    if (!userId || !courseId || !toScheduleId || fromScheduleId === toScheduleId) {
      throw new AcademicHttpError(400, 'Vui lòng chọn học viên, khóa học và lớp đích khác lớp nguồn.');
    }
    const [today, now] = scheduleClock.format(new Date()).split(' ');
    const result = await scheduleTransaction(async (tx) => {
      const target = await getManagedSchedule(tx, toScheduleId, res.locals);
      if (target.courseId !== courseId) throw new AcademicHttpError(400, 'Lớp đích không thuộc khóa học đã chọn.');
      const enrollments = await tx.enrollment.findMany({ where: { userId, accessStatus: 'ACTIVE' } });
      const enrolled = enrollments.find((row) => row.courseId === courseId);
      if (!enrolled) throw new AcademicHttpError(404, 'Học viên chưa ghi danh khóa học này.');
      const currentIds = parseScheduleIds(enrolled);
      const student = await tx.user.findUniqueOrThrow({
        where: { id: userId }, select: { id: true, name: true, email: true, studentCode: true },
      });
      const nextSession = target.isPublished ? getNextTimetableSession([target], today, now, 3650) : null;
      const classCode = target.code || target.name;
      const nextClass = nextSession ? ' Buổi tiếp theo ' + formatDisplayDateVn(nextSession.date) + ' · ' + nextSession.time + '.' : '';
      const message = 'Bạn đã được chuyển sang lớp ' + classCode + ' · ' + target.course.title + '.' + nextClass;
      if (currentIds.length === 1 && currentIds[0] === toScheduleId) {
        const transferLog = await tx.classTransferLog.findFirst({
          where: { enrollmentId: enrolled.id },
          orderBy: { createdAt: 'desc' },
        });
        if (!transferLog || transferLog.toScheduleId !== toScheduleId || (fromScheduleId && transferLog.fromScheduleId !== fromScheduleId)) {
          throw new AcademicHttpError(409, 'Học viên đã ở lớp đích.');
        }
        return {
          transferLog, enrollment: { ...enrolled, studentCode: student.studentCode }, changed: false, nextSession, student, classCode, message,
        };
      }
      if (res.locals.userRole === 'INSTRUCTOR') {
        const scope = await instructorScope(res.locals.userId, tx);
        if (!scope.sees(enrolled) || currentIds.some((id) => scope.foreign.has(id))) {
          throw new AcademicHttpError(403, 'Không có quyền chuyển học viên của giảng viên khác.');
        }
      }
      if (fromScheduleId && !currentIds.includes(fromScheduleId)) {
        throw new AcademicHttpError(409, 'Lớp hiện tại của học viên đã thay đổi.');
      }
      const sourceId = fromScheduleId || currentIds.find((id) => id !== toScheduleId) || null;
      if (sourceId) {
        const source = await getManagedSchedule(tx, sourceId, res.locals);
        if (source.courseId !== courseId) throw new AcademicHttpError(400, 'Lớp nguồn không thuộc khóa học đã chọn.');
      }
      if (!activeClassStatus(target.status)) throw new AcademicHttpError(409, 'Lớp đích đã kết thúc hoặc bị hủy.');
      if (!currentIds.includes(target.id) && await isClassFull(tx, target)) {
        throw new AcademicHttpError(409, 'Lớp đích đã đủ sĩ số.');
      }
      const peers = await tx.schedule.findMany({
        where: {
          id: { in: enrollments.filter((row) => row.id !== enrolled.id).flatMap(parseScheduleIds) },
          status: { notIn: ['CANCELLED', 'COMPLETED'] },
        },
        include: timetableInclude,
      });
      const conflict = peers.find((peer) => timetableSchedulesOverlap(target, peer, today));
      if (conflict) {
        throw new AcademicHttpError(409, 'Lịch học viên bị trùng với lớp ' + (conflict.code || conflict.name) + '.',
          { conflict: { scheduleId: conflict.id, code: conflict.code, name: conflict.name } });
      }
      let history: unknown[] = [];
      try {
        const parsed = JSON.parse(enrolled.history);
        if (Array.isArray(parsed)) history = parsed;
      } catch { /* Preserve an empty history for malformed legacy rows. */ }
      history.unshift({ time: new Date().toLocaleString('vi-VN', { timeZone: SCHEDULE_TIMEZONE }), action: 'Chuyển sang lớp ' + classCode });
      const enrollment = await tx.enrollment.update({
        where: { id: enrolled.id },
        data: { registeredScheduleId: target.id, registeredScheduleIds: JSON.stringify([target.id]), history: JSON.stringify(history.slice(0, 30)) },
      });
      const transferLog = await tx.classTransferLog.create({
        data: {
          enrollmentId: enrollment.id, userId, courseId, fromScheduleId: sourceId, toScheduleId,
          reason: academicText(body.reason), transferredBy: res.locals.userId,
        },
      });
      await createScheduleNotification(tx, [student], 'CLASS_TRANSFERRED', 'Đã chuyển lớp học phần', message);
      return { transferLog, enrollment: { ...enrollment, studentCode: student.studentCode }, nextSession,
        changed: true, student, classCode, message };
    });
    let emailSummary = emptyScheduleEmailSummary();
    if (result.changed) {
      notificationsCache.clear();
      academicStudentsCache.clear();
      publicCoursesCache.clear();
    }
    if (body.notifyEmail === true) {
      const subject = '[Chuyển lớp] ' + result.classCode + ' · ' + result.transferLog.id;
      const html = buildAcademicEmailHtml('Đã chuyển lớp học phần', [escapeHtml(result.message)],
        'Xem Thời khóa biểu của tôi', getLmsSiteOrigin() + '/dashboard/schedule', { badge: 'CHUYỂN LỚP' });
      emailSummary = await sendScheduleEmails([result.student], subject, html, 'CLASS_TRANSFERRED', courseId, true);
    }
    const { transferLog, enrollment, nextSession } = result;
    res.json({ success: true, transferLog, enrollment, nextSession, emailSummary });
  } catch (error) {
    academicError(res, error);
  }
});

const assignmentScheduleInfo = {
  id: true, code: true, name: true, status: true, teacherId: true, course: { select: { title: true, instructorId: true } },
} satisfies Prisma.ScheduleSelect;
const assignmentInclude = { schedule: { select: assignmentScheduleInfo } } satisfies Prisma.ClassAssignmentInclude;
type AcademicAssignment = Prisma.ClassAssignmentGetPayload<{ include: typeof assignmentInclude }>;
type StudentSubmission = Prisma.AssignmentSubmissionGetPayload<{}>;

function assignmentSubmissionStatus(dueAt: Date, submission?: StudentSubmission | null) {
  if (submission) return submission.status === 'LATE' || submission.submittedAt > dueAt && submission.status === 'GRADED' ? 'LATE' : 'SUBMITTED';
  return Date.now() > dueAt.getTime() ? 'OVERDUE' : 'NOT_SUBMITTED';
}

function localAssignmentDueAt(dueAt: Date) {
  const [dueDate, time] = scheduleClock.format(dueAt).split(' ');
  return { dueDate, dueTime: time.slice(0, 5) };
}

function assignmentForStudent(assignment: AcademicAssignment, submission?: StudentSubmission | null) {
  const { schedule, ...item } = assignment;
  const visible = submission ? studentSubmissionView(submission) : null;
  return {
    ...item, ...localAssignmentDueAt(assignment.dueAt),
    scheduleCode: schedule.code, scheduleName: schedule.name, courseTitle: schedule.course.title,
    submissionStatus: assignmentSubmissionStatus(assignment.dueAt, submission),
    mySubmission: visible, submission: visible,
  };
}

// LMS 3.0: phụ thuộc tiêm lười cho các module route (tránh import vòng và lỗi thứ tự khai báo).
const lms3Deps = (): Lms3Deps => ({
  prisma, auth: authenticateToken, adminOrInstructor: requireAdminOrInstructor, lmsAccess: requireLmsAccess,
  scheduleTransaction, HttpError: AcademicHttpError as unknown as Lms3Deps['HttpError'], sendError: academicError,
  requireClassAccess, getManagedSchedule, instructorScope, assertCourseManageAccess, resolveCourseLearnerAccess, parseScheduleIds, assignmentInclude,
  isGradedSubmission, enqueueNotificationOutbox, clearNotificationsCache: () => notificationsCache.clear(), query: getQueryString,
});

function assignmentUpdate(body: Record<string, unknown>, existing?: AcademicAssignment) {
  const title = body.title === undefined ? existing?.title || '' : academicText(body.title);
  const rawDue = academicText(body.dueAt);
  const parseDue = (value: string) => {
    if (!isScheduleDate(value.slice(0, 10)) ||
        !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?$/i.test(value)) return new Date(NaN);
    return new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : value + '+07:00');
  };
  const dueAt = body.dueAt === undefined ? existing?.dueAt : parseDue(rawDue);
  const attachment = normalizeScheduleMeetUrl(body.attachmentUrl === undefined ? existing?.attachmentUrl : body.attachmentUrl);
  if (!title || title.length > 250 || !dueAt || !Number.isFinite(dueAt.getTime()) || !attachment.ok) {
    throw new AcademicHttpError(400, 'Cần tiêu đề, hạn nộp hợp lệ và link đính kèm HTTP hoặc HTTPS.');
  }
  for (const field of ['allowLate', 'isPublished']) {
    if (body[field] !== undefined && typeof body[field] !== 'boolean') {
      throw new AcademicHttpError(400, 'Thiết lập công bố và nộp muộn phải là giá trị đúng hoặc sai.');
    }
  }
  const num = (value: unknown, fallback: number, label: string, min: number, max: number, int = false) => {
    if (value === undefined) return fallback;
    const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
    if (!Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) {
      throw new AcademicHttpError(400, label + ' không hợp lệ.');
    }
    return n;
  };
  const rubricId = body.rubricId === undefined ? existing?.rubricId ?? null : academicText(body.rubricId) || null;
  const maxScore = num(body.maxScore, existing?.maxScore ?? 10, 'Điểm tối đa', 0.01, 1000);
  const weight = num(body.weight, existing?.weight ?? 1, 'Trọng số', 0, 1000);
  const maxAttempts = num(body.maxAttempts, existing?.maxAttempts ?? 1, 'Số lần nộp tối đa', 0, 100, true);
  const submissionType = body.submissionType === undefined ? existing?.submissionType ?? 'ANY' : String(body.submissionType);
  if (!['ANY', 'TEXT', 'URL', 'FILE'].includes(submissionType)) throw new AcademicHttpError(400, 'Hình thức nộp bài không hợp lệ.');
  if (body.status !== undefined && !['DRAFT', 'PUBLISHED', 'CLOSED'].includes(String(body.status))) {
    throw new AcademicHttpError(400, 'Trạng thái bài tập phải là DRAFT, PUBLISHED hoặc CLOSED.');
  }
  let status = body.status === undefined ? existing?.status ?? 'PUBLISHED' : String(body.status);
  let isPublished = typeof body.isPublished === 'boolean' ? body.isPublished : existing?.isPublished ?? true;
  if (body.status !== undefined) isPublished = status !== 'DRAFT';
  else if (typeof body.isPublished === 'boolean') status = isPublished ? (status === 'DRAFT' ? 'PUBLISHED' : status) : 'DRAFT';
  return {
    title, dueAt, attachmentUrl: attachment.value, rubricId, maxScore, weight, maxAttempts, submissionType, status,
    maxScoreGiven: body.maxScore !== undefined,
    description: body.description === undefined ? existing?.description ?? '' : academicText(body.description),
    sessionId: body.sessionId === undefined ? existing?.sessionId ?? null : academicText(body.sessionId) || null,
    allowLate: typeof body.allowLate === 'boolean' ? body.allowLate : existing?.allowLate ?? true,
    isPublished,
  };
}

/** Rubric gắn vào bài tập phải tồn tại, chưa lưu trữ và thuộc cùng khóa học (hoặc dùng chung). */
async function resolveAssignmentRubric(
  tx: Prisma.TransactionClient, data: ReturnType<typeof assignmentUpdate>, courseId: string,
) {
  const { maxScoreGiven, ...rest } = data;
  if (!rest.rubricId) return rest;
  const rubric = await tx.rubric.findUnique({ where: { id: rest.rubricId } });
  if (!rubric || rubric.isArchived || (rubric.courseId && rubric.courseId !== courseId)) {
    throw new AcademicHttpError(400, 'Rubric không tồn tại, đã lưu trữ hoặc thuộc khóa học khác.', { code: 'INVALID_RUBRIC' });
  }
  return maxScoreGiven ? rest : { ...rest, maxScore: rubric.maxPoints };
}

async function assertAssignmentSession(tx: Prisma.TransactionClient, scheduleId: string, sessionId: string | null) {
  if (sessionId && !(await tx.classSession.findFirst({ where: { id: sessionId, scheduleId }, select: { id: true } }))) {
    throw new AcademicHttpError(400, 'Buổi học được chọn không thuộc lớp của bài tập.');
  }
}

async function getManagedAssignment(
  tx: Prisma.TransactionClient, id: string, locals: { userRole?: string; userId?: string },
) {
  const assignment = await tx.classAssignment.findUnique({ where: { id }, include: assignmentInclude });
  if (!assignment) throw new AcademicHttpError(404, 'Không tìm thấy bài tập.');
  requireClassAccess(locals, assignment.schedule);
  return assignment;
}

async function notifyAssignmentPublished(tx: Prisma.TransactionClient, assignment: AcademicAssignment) {
  const recipients = (await scheduleRecipientsById(tx, [{ id: assignment.scheduleId, courseId: assignment.courseId }]))
    .get(assignment.scheduleId) || [];
  await createScheduleNotification(tx, recipients, 'ASSIGNMENT_PUBLISHED', 'Có bài tập mới',
    'Lớp ' + (assignment.schedule.code || assignment.schedule.name) + ' · ' + assignment.title + '.');
}

app.get('/api/admin/schedules/:id/assignments', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const schedule = await getManagedSchedule(prisma, String(req.params.id), res.locals);
    const [recipients, assignments] = await Promise.all([
      scheduleRecipientsById(prisma, [schedule]),
      prisma.classAssignment.findMany({
        where: { scheduleId: schedule.id }, orderBy: { dueAt: 'asc' },
        include: { ...assignmentInclude, submissions: { select: { status: true, submittedAt: true } } },
      }),
    ]);
    const totalStudents = recipients.get(schedule.id)?.length || 0;
    const sessions = new Map(schedule.sessions.map((row) => [row.id, row]));
    res.json({ assignments: assignments.map(({ submissions, schedule: _schedule, ...assignment }) => {
      const session = sessions.get(assignment.sessionId || '');
      return {
        ...assignment, ...localAssignmentDueAt(assignment.dueAt), scheduleCode: schedule.code,
        scheduleName: schedule.name, courseTitle: schedule.course.title,
        sessionNumber: session?.sessionNumber ?? null, sessionTitle: session?.title ?? null,
        totalStudents, submittedCount: submissions.length,
        lateCount: submissions.filter(({ status, submittedAt }) =>
          status === 'LATE' || (status === 'GRADED' && submittedAt > assignment.dueAt)).length,
      };
    }) });
  } catch (error) {
    academicError(res, error);
  }
});

app.post('/api/admin/schedules/:id/assignments', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const assignment = await scheduleTransaction(async (tx) => {
      const schedule = await getManagedSchedule(tx, String(req.params.id), res.locals);
      const data = await resolveAssignmentRubric(tx, assignmentUpdate(req.body || {}), schedule.courseId);
      await assertAssignmentSession(tx, schedule.id, data.sessionId);
      const item = await tx.classAssignment.create({
        data: { ...data, scheduleId: schedule.id, courseId: schedule.courseId, createdById: res.locals.userId },
        include: assignmentInclude,
      });
      if (item.isPublished) await notifyAssignmentPublished(tx, item);
      return item;
    });
    notificationsCache.clear();
    res.status(201).json({ success: true, assignment: assignmentForStudent(assignment) });
  } catch (error) {
    academicError(res, error);
  }
});

app.put('/api/admin/assignments/:id', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const assignment = await scheduleTransaction(async (tx) => {
      const current = await getManagedAssignment(tx, String(req.params.id), res.locals);
      const data = await resolveAssignmentRubric(tx, assignmentUpdate(req.body || {}, current), current.courseId);
      if (data.sessionId !== current.sessionId) await assertAssignmentSession(tx, current.scheduleId, data.sessionId);
      const updated = await tx.classAssignment.update({ where: { id: current.id }, data, include: assignmentInclude });
      if (updated.isPublished && !current.isPublished) await notifyAssignmentPublished(tx, updated);
      return updated;
    });
    notificationsCache.clear();
    res.json({ success: true, assignment: assignmentForStudent(assignment) });
  } catch (error) {
    academicError(res, error);
  }
});

app.delete('/api/admin/assignments/:id', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    await scheduleTransaction(async (tx) => {
      const assignment = await getManagedAssignment(tx, String(req.params.id), res.locals);
      await tx.classAssignment.delete({ where: { id: assignment.id } });
    });
    res.json({ success: true });
  } catch (error) {
    academicError(res, error);
  }
});

app.get('/api/admin/assignments/:id/submissions', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const assignment = await getManagedAssignment(prisma, String(req.params.id), res.locals);
    const [enrollments, submitted] = await Promise.all([
      prisma.enrollment.findMany({
        where: { courseId: assignment.courseId, accessStatus: 'ACTIVE' },
        include: { user: { select: { id: true, name: true, email: true, studentCode: true } } },
        orderBy: { user: { name: 'asc' } },
      }),
      prisma.assignmentSubmission.findMany({ where: { assignmentId: assignment.id } }),
    ]);
    const byStudent = new Map(submitted.map((row) => [row.userId, row]));
    const summary = { totalStudents: 0, submitted: 0, late: 0, notSubmitted: 0, overdue: 0 };
    let gradedCount = 0;
    const submissions = enrollments.filter((row) => parseScheduleIds(row).includes(assignment.scheduleId)).map(({ user }) => {
      const submission = byStudent.get(user.id) || null;
      const status = assignmentSubmissionStatus(assignment.dueAt, submission);
      const graded = isGradedSubmission(submission);
      summary.totalStudents += 1;
      if (graded) gradedCount += 1;
      if (status === 'SUBMITTED') summary.submitted += 1;
      else if (status === 'LATE') summary.late += 1;
      else if (status === 'OVERDUE') summary.overdue += 1;
      else summary.notSubmitted += 1;
      return {
        submissionId: submission?.id ?? null,
        userId: user.id, studentCode: user.studentCode, name: user.name, email: user.email,
        status: graded ? 'GRADED' : status, submission,
        contentText: submission?.contentText ?? '', submissionUrl: submission?.submissionUrl ?? '',
        submittedAt: submission?.submittedAt ?? null, grade: submission?.grade ?? '',
        score: submission?.score ?? null, maxScore: submission?.maxScore ?? null,
        gradedAt: submission?.gradedAt ?? null, feedback: submission?.feedback ?? '',
      };
    });
    res.json({ assignment: assignmentForStudent(assignment), submissions, summary, gradedCount });
  } catch (error) {
    academicError(res, error);
  }
});

// --- CHẤM BÀI, SỔ ĐIỂM LỚP & BẢNG ĐIỂM HỌC VIÊN ---
const formatScoreLabel = (score: number, maxScore: number) => {
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2))));
  return `${fmt(score)}/${fmt(maxScore)}`;
};

registerLms3RubricRoutes(app, lms3Deps);

// --- CHƯƠNG, BÀI HỌC & TIẾN ĐỘ HỌC TẬP (LESSON / LESSON PROGRESS) ---
async function assertCourseManageAccess(courseId: string, locals: { userId?: string; userRole?: string }) {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new AcademicHttpError(404, 'Không tìm thấy khóa học.');
  if (locals.userRole === 'INSTRUCTOR' && course.instructorId !== locals.userId) {
    throw new AcademicHttpError(403, 'Bạn chỉ có thể quản lý chương trình của khóa học mình phụ trách.');
  }
  return course;
}

async function resolveCourseLearnerAccess(courseId: string, userId?: string) {
  const course = await prisma.course.findUnique({ where: { id: courseId }, include: { schedules: { select: { id: true, teacherId: true } } } });
  if (!course) return null;
  if (!userId) return { course, canManage: false, canLearn: false, enrollment: null };
  const [user, enrollment] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { role: true } }),
    prisma.enrollment.findUnique({ where: { courseId_userId: { courseId, userId } } }),
  ]);
  const role = effectiveRole(user?.role);
  const canManage = role === 'ADMIN' || (role === 'INSTRUCTOR' && course.instructorId === userId);
  const teachesAnyClass = role === 'INSTRUCTOR' && course.schedules.some((s) => s.teacherId === userId);
  return { course, canManage, canLearn: canManage || teachesAnyClass || Boolean(enrollment && enrollment.accessStatus === 'ACTIVE'), enrollment: enrollment && enrollment.accessStatus === 'ACTIVE' ? enrollment : null };
}

app.get('/api/courses/:id/curriculum', optionalAuthenticateToken, async (req, res) => {
  try {
    const courseId = String(req.params.id);
    const access = await resolveCourseLearnerAccess(courseId, res.locals.userId);
    if (!access) return res.status(404).json({ error: 'Không tìm thấy khóa học.' });
    if (access.course.status !== 'active' && !access.canLearn) {
      return res.status(404).json({ error: 'Không tìm thấy khóa học.' });
    }

    const [chapters, lessons, progressRows] = await Promise.all([
      prisma.chapter.findMany({
        where: access.canManage ? { courseId } : { courseId, isPublished: true },
        orderBy: { orderNo: 'asc' },
      }),
      prisma.lesson.findMany({
        where: access.canManage ? { courseId } : { courseId, status: 'PUBLISHED' },
        orderBy: { orderNo: 'asc' },
      }),
      access.enrollment
        ? prisma.lessonProgress.findMany({ where: { enrollmentId: access.enrollment.id } })
        : Promise.resolve([]),
    ]);

    const progressByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));
    const shapeLesson = (lesson: typeof lessons[number]) => {
      const unlocked = access.canLearn || lesson.isPreview;
      const prog = progressByLesson.get(lesson.id) || null;
      return {
        id: lesson.id,
        courseId: lesson.courseId,
        chapterId: lesson.chapterId,
        title: lesson.title,
        summary: lesson.summary,
        orderNo: lesson.orderNo,
        durationMinutes: lesson.durationMinutes,
        videoDurationSec: lesson.videoDurationSec,
        isPreview: lesson.isPreview,
        status: lesson.status,
        publishedAt: lesson.publishedAt,
        locked: !unlocked,
        videoUrl: unlocked ? lesson.videoUrl : null,
        content: unlocked ? lesson.content : null,
        myProgress: prog ? {
          status: prog.status,
          progress: prog.progress,
          lastPositionSec: prog.lastPositionSec,
          completedAt: prog.completedAt,
        } : null,
      };
    };

    const shapedLessons = lessons.map(shapeLesson);
    const chapterIds = new Set(chapters.map((c) => c.id));
    const groupedChapters = chapters.map((chapter) => ({
      ...chapter,
      lessons: shapedLessons.filter((l) => l.chapterId === chapter.id),
    }));
    const ungroupedLessons = shapedLessons.filter((l) => !l.chapterId || !chapterIds.has(l.chapterId));
    const completedLessons = shapedLessons.filter((l) => l.myProgress?.status === 'COMPLETED').length;

    res.json({
      course: {
        id: access.course.id,
        title: access.course.title,
        deliveryMode: access.course.deliveryMode,
        instructor: access.course.instructor,
      },
      canLearn: access.canLearn,
      canManage: access.canManage,
      chapters: groupedChapters,
      ungroupedLessons,
      stats: {
        totalLessons: shapedLessons.length,
        completedLessons,
        percent: shapedLessons.length > 0 ? Math.round((completedLessons / shapedLessons.length) * 100) : 0,
      },
    });
  } catch (error) {
    academicError(res, error);
  }
});

app.post('/api/admin/courses/:courseId/chapters', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const courseId = String(req.params.courseId);
    await assertCourseManageAccess(courseId, res.locals);
    const title = academicText(req.body?.title);
    const description = academicText(req.body?.description) || null;
    if (!title || title.length > 200) return res.status(400).json({ error: 'Vui lòng nhập tên chương (tối đa 200 ký tự).' });
    const isPublished = typeof req.body?.isPublished === 'boolean' ? req.body.isPublished : true;
    const explicitOrder = req.body?.orderNo !== undefined && req.body?.orderNo !== '' ? Number(req.body.orderNo) : null;
    if (explicitOrder !== null && (!Number.isInteger(explicitOrder) || explicitOrder < 1)) {
      return res.status(400).json({ error: 'Thứ tự chương phải là số nguyên dương.' });
    }
    const last = await prisma.chapter.findFirst({ where: { courseId }, orderBy: { orderNo: 'desc' }, select: { orderNo: true } });
    const orderNo = explicitOrder ?? ((last?.orderNo ?? 0) + 1);
    const chapter = await prisma.chapter.create({
      data: { courseId, title, description, orderNo, isPublished },
    });
    res.status(201).json({ success: true, chapter });
  } catch (error: any) {
    if (error?.code === 'P2002') return res.status(409).json({ error: 'Thứ tự chương đã tồn tại trong khóa học này.' });
    academicError(res, error);
  }
});

app.put('/api/admin/chapters/:id', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.chapter.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy chương.' });
    await assertCourseManageAccess(existing.courseId, res.locals);
    const title = req.body?.title !== undefined ? academicText(req.body.title) : existing.title;
    if (!title || title.length > 200) return res.status(400).json({ error: 'Tên chương không hợp lệ.' });
    const description = req.body?.description !== undefined ? (academicText(req.body.description) || null) : existing.description;
    const isPublished = typeof req.body?.isPublished === 'boolean' ? req.body.isPublished : existing.isPublished;
    const orderNo = req.body?.orderNo !== undefined ? Number(req.body.orderNo) : existing.orderNo;
    if (!Number.isInteger(orderNo) || orderNo < 1) return res.status(400).json({ error: 'Thứ tự chương phải là số nguyên dương.' });
    const chapter = await prisma.chapter.update({ where: { id }, data: { title, description, isPublished, orderNo } });
    res.json({ success: true, chapter });
  } catch (error: any) {
    if (error?.code === 'P2002') return res.status(409).json({ error: 'Thứ tự chương bị trùng trong khóa học này.' });
    academicError(res, error);
  }
});

app.delete('/api/admin/chapters/:id', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.chapter.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy chương.' });
    await assertCourseManageAccess(existing.courseId, res.locals);
    await prisma.chapter.delete({ where: { id } });
    res.json({ success: true });
  } catch (error) {
    academicError(res, error);
  }
});

app.post('/api/admin/courses/:courseId/lessons', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const courseId = String(req.params.courseId);
    await assertCourseManageAccess(courseId, res.locals);
    const title = academicText(req.body?.title);
    if (!title || title.length > 250) return res.status(400).json({ error: 'Vui lòng nhập tiêu đề bài học (tối đa 250 ký tự).' });
    const chapterId = academicText(req.body?.chapterId) || null;
    if (chapterId) {
      const ch = await prisma.chapter.findFirst({ where: { id: chapterId, courseId }, select: { id: true } });
      if (!ch) return res.status(400).json({ error: 'Chương được chọn không thuộc khóa học này.' });
    }
    const rawVideo = req.body?.videoUrl;
    const videoUrl = rawVideo && String(rawVideo).trim() ? normalizeHttpUrl(rawVideo) : null;
    if (rawVideo && String(rawVideo).trim() && !videoUrl) {
      return res.status(400).json({ error: 'Đường dẫn video phải là URL HTTP hoặc HTTPS hợp lệ.' });
    }
    const summary = academicText(req.body?.summary) || null;
    const content = req.body?.content !== undefined && req.body?.content !== null ? String(req.body.content) : null;
    const isPreview = Boolean(req.body?.isPreview);
    const status = req.body?.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';
    const durationMinutes = req.body?.durationMinutes !== undefined && req.body?.durationMinutes !== '' && req.body?.durationMinutes !== null
      ? Number(req.body.durationMinutes) : null;
    if (durationMinutes !== null && (!Number.isInteger(durationMinutes) || durationMinutes < 0 || durationMinutes > 1440)) {
      return res.status(400).json({ error: 'Thời lượng bài học (phút) không hợp lệ.' });
    }
    const videoDurationSec = req.body?.videoDurationSec !== undefined && req.body?.videoDurationSec !== '' && req.body?.videoDurationSec !== null
      ? Number(req.body.videoDurationSec) : (durationMinutes !== null ? durationMinutes * 60 : null);
    const explicitOrder = req.body?.orderNo !== undefined && req.body?.orderNo !== '' ? Number(req.body.orderNo) : null;
    if (explicitOrder !== null && (!Number.isInteger(explicitOrder) || explicitOrder < 1)) {
      return res.status(400).json({ error: 'Thứ tự bài học phải là số nguyên dương.' });
    }
    const last = await prisma.lesson.findFirst({ where: { courseId }, orderBy: { orderNo: 'desc' }, select: { orderNo: true } });
    const orderNo = explicitOrder ?? ((last?.orderNo ?? 0) + 1);
    const lesson = await prisma.lesson.create({
      data: {
        courseId, chapterId, title, summary, content, videoUrl, videoDurationSec, isPreview, orderNo,
        durationMinutes, status, publishedAt: status === 'PUBLISHED' ? new Date() : null,
      },
    });
    res.status(201).json({ success: true, lesson });
  } catch (error: any) {
    if (error?.code === 'P2002') return res.status(409).json({ error: 'Thứ tự bài học bị trùng trong khóa học này.' });
    academicError(res, error);
  }
});

app.put('/api/admin/lessons/:id', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.lesson.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy bài học.' });
    await assertCourseManageAccess(existing.courseId, res.locals);
    const title = req.body?.title !== undefined ? academicText(req.body.title) : existing.title;
    if (!title || title.length > 250) return res.status(400).json({ error: 'Tiêu đề bài học không hợp lệ.' });
    const chapterId = req.body?.chapterId !== undefined ? (academicText(req.body.chapterId) || null) : existing.chapterId;
    if (chapterId) {
      const ch = await prisma.chapter.findFirst({ where: { id: chapterId, courseId: existing.courseId }, select: { id: true } });
      if (!ch) return res.status(400).json({ error: 'Chương được chọn không thuộc khóa học này.' });
    }
    let videoUrl = existing.videoUrl;
    if (req.body?.videoUrl !== undefined) {
      const raw = String(req.body.videoUrl ?? '').trim();
      if (!raw) videoUrl = null;
      else {
        const parsed = normalizeHttpUrl(raw);
        if (!parsed) return res.status(400).json({ error: 'Đường dẫn video phải là URL HTTP hoặc HTTPS hợp lệ.' });
        videoUrl = parsed;
      }
    }
    const status = req.body?.status !== undefined ? (req.body.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED') : existing.status;
    const isPreview = req.body?.isPreview !== undefined ? Boolean(req.body.isPreview) : existing.isPreview;
    const summary = req.body?.summary !== undefined ? (academicText(req.body.summary) || null) : existing.summary;
    const content = req.body?.content !== undefined ? (req.body.content === null ? null : String(req.body.content)) : existing.content;
    const durationMinutes = req.body?.durationMinutes !== undefined
      ? (req.body.durationMinutes === '' || req.body.durationMinutes === null ? null : Number(req.body.durationMinutes))
      : existing.durationMinutes;
    if (durationMinutes !== null && (!Number.isInteger(durationMinutes) || durationMinutes < 0 || durationMinutes > 1440)) {
      return res.status(400).json({ error: 'Thời lượng bài học (phút) không hợp lệ.' });
    }
    const orderNo = req.body?.orderNo !== undefined ? Number(req.body.orderNo) : existing.orderNo;
    if (!Number.isInteger(orderNo) || orderNo < 1) return res.status(400).json({ error: 'Thứ tự bài học không hợp lệ.' });

    const lesson = await prisma.lesson.update({
      where: { id },
      data: {
        chapterId, title, summary, content, videoUrl, isPreview, orderNo, durationMinutes, status,
        publishedAt: status === 'PUBLISHED' ? (existing.publishedAt ?? new Date()) : null,
      },
    });
    res.json({ success: true, lesson });
  } catch (error: any) {
    if (error?.code === 'P2002') return res.status(409).json({ error: 'Thứ tự bài học bị trùng trong khóa học này.' });
    academicError(res, error);
  }
});

app.delete('/api/admin/lessons/:id', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.lesson.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy bài học.' });
    await assertCourseManageAccess(existing.courseId, res.locals);
    await prisma.lesson.delete({ where: { id } });
    res.json({ success: true });
  } catch (error) {
    academicError(res, error);
  }
});

app.get('/api/learn/courses/:courseId', authenticateToken, async (req, res) => {
  try {
    const courseId = String(req.params.courseId);
    const access = await resolveCourseLearnerAccess(courseId, res.locals.userId);
    if (!access) return res.status(404).json({ error: 'Không tìm thấy khóa học.' });
    if (!access.canLearn) return res.status(403).json({ error: 'Bạn cần ghi danh khóa học để vào phòng học bài giảng.' });

    const userId = res.locals.userId as string;
    const [chapters, lessons, progressRows, noteRows, courseAssignments, quickCheckRows] = await Promise.all([
      prisma.chapter.findMany({ where: { courseId, isPublished: true }, orderBy: { orderNo: 'asc' } }),
      prisma.lesson.findMany({
        where: { courseId, status: 'PUBLISHED' },
        orderBy: { orderNo: 'asc' },
        include: { studyDocuments: {
          where: lessonDocumentWhere(access, res.locals.userId),
          select: { id: true, title: true, fileUrl: true, fileType: true, category: true },
        } },
      }),
      access.enrollment
        ? prisma.lessonProgress.findMany({ where: { enrollmentId: access.enrollment.id } })
        : Promise.resolve([]),
      prisma.lessonNote.findMany({ where: { userId, courseId }, select: { lessonId: true, isBookmark: true } }),
      access.enrollment && access.course.deliveryMode !== 'SELF_PACED'
        ? scheduleTransaction((tx) => findStudentAssignments(tx, userId, [access.enrollment!]))
        : Promise.resolve([]),
      prisma.lessonQuickCheckAttempt.findMany({ where: { userId, lesson: { courseId } } }),
    ]);
    const progressByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));
    const noteStats = new Map<string, { noteCount: number; bookmarkCount: number }>();
    for (const n of noteRows) {
      const cur = noteStats.get(n.lessonId) ?? { noteCount: 0, bookmarkCount: 0 };
      cur.noteCount += 1;
      if (n.isBookmark) cur.bookmarkCount += 1;
      noteStats.set(n.lessonId, cur);
    }
    const shaped = lessons.map((lesson) => {
      const prog = progressByLesson.get(lesson.id) || null;
      const counts = noteStats.get(lesson.id) ?? { noteCount: 0, bookmarkCount: 0 };
      return {
        ...omitBuilderColumns(lesson),
        ...buildLearnerBlocksView(lesson, quickCheckRows.filter((a) => a.lessonId === lesson.id)),
        chapters: parseChapters(lesson.chaptersJson),
        subtitles: parseSubtitles(lesson.subtitlesJson),
        noteCount: counts.noteCount,
        bookmarkCount: counts.bookmarkCount,
        myProgress: shapeProgress(prog),
      };
    });
    const chapterIds = new Set(chapters.map((c) => c.id));
    const completedLessons = shaped.filter((l) => l.myProgress.status === 'COMPLETED').length;
    let completionRule: unknown = null;
    try { completionRule = access.course.completionRule ? JSON.parse(access.course.completionRule) : null; } catch { completionRule = null; }
    res.json({
      course: {
        id: access.course.id,
        title: access.course.title,
        deliveryMode: access.course.deliveryMode,
        instructor: access.course.instructor,
        videoDemo: access.course.videoDemo,
      },
      chapters: chapters.map((ch) => ({ ...ch, lessons: shaped.filter((l) => l.chapterId === ch.id) })),
      ungroupedLessons: shaped.filter((l) => !l.chapterId || !chapterIds.has(l.chapterId)),
      courseAssignments: courseAssignments.filter((a) => a.courseId === courseId).map((a) => {
        const view = assignmentForStudent(a, a.submissions[0]);
        const sub = view.mySubmission as any;
        return {
          id: a.id, title: a.title, description: a.description, dueAt: a.dueAt, maxScore: a.maxScore,
          scheduleId: a.scheduleId, scheduleCode: view.scheduleCode, scheduleName: view.scheduleName,
          submissionStatus: view.submissionStatus,
          mySubmission: sub ? { id: sub.id, status: sub.status, score: sub.score ?? null, maxScore: sub.maxScore ?? null, submittedAt: sub.submittedAt } : null,
        };
      }),
      completionRule,
      stats: {
        totalLessons: shaped.length,
        completedLessons,
        percent: shaped.length > 0 ? Math.round((completedLessons / shaped.length) * 100) : 0,
        totalWatchedSeconds: shaped.reduce((sum, l) => sum + l.myProgress.watchedSeconds, 0),
        totalNotes: noteRows.length,
      },
    });
  } catch (error) {
    academicError(res, error);
  }
});

app.get('/api/learn/lessons/:lessonId', authenticateToken, async (req, res) => {
  try {
    const lessonId = String(req.params.lessonId);
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      include: {
        chapter: { select: { id: true, title: true, orderNo: true } },
        studyDocuments: { select: { id: true, title: true, fileUrl: true, fileType: true, category: true, scheduleId: true } },
      },
    });
    if (!lesson) return res.status(404).json({ error: 'Không tìm thấy bài học.' });
    const access = await resolveCourseLearnerAccess(lesson.courseId, res.locals.userId);
    if (!access) return res.status(404).json({ error: 'Không tìm thấy khóa học.' });
    const allowed = access.canManage || (lesson.status === 'PUBLISHED' && (access.canLearn || lesson.isPreview));
    if (!allowed) return res.status(403).json({ error: 'Bạn cần ghi danh khóa học để xem bài học này.' });
    const visibleDocuments = await prisma.studyDocument.findMany({
      where: { lessonId, ...lessonDocumentWhere(access, res.locals.userId) }, select: { id: true },
    });
    const visibleIds = new Set(visibleDocuments.map((doc) => doc.id));
    lesson.studyDocuments = lesson.studyDocuments.filter((doc) => visibleIds.has(doc.id));
    const prog = access.enrollment
      ? await prisma.lessonProgress.findUnique({ where: { enrollmentId_lessonId: { enrollmentId: access.enrollment.id, lessonId } } })
      : null;
    const quickCheckRows = await prisma.lessonQuickCheckAttempt.findMany({ where: { userId: res.locals.userId, lessonId } });
    const blocksView = buildLearnerBlocksView(lesson, quickCheckRows);
    res.json({
      lesson: { ...omitBuilderColumns(lesson), ...blocksView, chapters: parseChapters(lesson.chaptersJson), subtitles: parseSubtitles(lesson.subtitlesJson) },
      publishedVersion: blocksView.publishedVersion,
      publishedBlocks: blocksView.publishedBlocks,
      quickCheckState: blocksView.quickCheckState,
      myProgress: shapeProgress(prog),
    });
  } catch (error) {
    academicError(res, error);
  }
});

app.put('/api/learn/lessons/:lessonId/progress', authenticateToken, async (req, res) => {
  try {
    const lessonId = String(req.params.lessonId);
    const userId = res.locals.userId as string;
    const lesson = await prisma.lesson.findUnique({ where: { id: lessonId } });
    if (!lesson || lesson.status !== 'PUBLISHED') return res.status(404).json({ error: 'Không tìm thấy bài học.' });
    const enrollment = await prisma.enrollment.findUnique({
      where: { courseId_userId: { courseId: lesson.courseId, userId } },
    });
    if (!enrollment || enrollment.accessStatus !== 'ACTIVE') return res.status(403).json({ code: LMS_ACCESS_REQUIRED.code, error: 'Bạn cần ghi danh khóa học để lưu tiến độ bài học.' });

    const body = req.body ?? {};
    const lastPositionSec = body.lastPositionSec !== undefined ? Math.max(0, Math.floor(Number(body.lastPositionSec) || 0)) : undefined;
    const rawProgress = body.progress !== undefined ? Math.min(100, Math.max(0, Math.round(Number(body.progress) || 0))) : undefined;
    const completedFlag = typeof body.completed === 'boolean' ? body.completed : undefined;
    const rate = typeof body.playbackRate === 'number' && body.playbackRate >= MIN_PLAYBACK_RATE && body.playbackRate <= MAX_PLAYBACK_RATE ? body.playbackRate : undefined;
    const deviceLabel = typeof body.deviceLabel === 'string' ? body.deviceLabel.replace(/<[^>]*>/g, '').trim().slice(0, 80) : undefined;
    const sentIntervals = body.watchedInterval !== undefined || body.watchedIntervals !== undefined;
    const bodyDuration = Number(body.durationSec);
    const durationSec = bodyDuration > 0 && Number.isFinite(bodyDuration)
      ? Math.floor(bodyDuration)
      : (sentIntervals && lesson.videoDurationSec && lesson.videoDurationSec > 0 ? lesson.videoDurationSec : 0);
    const tracked = durationSec > 0 && (sentIntervals || body.durationSec !== undefined);
    const incoming: unknown[] = [];
    if (body.watchedInterval !== undefined) incoming.push(body.watchedInterval);
    if (Array.isArray(body.watchedIntervals)) incoming.push(...body.watchedIntervals);

    // Optimistic concurrency theo sessionRevision: nhiều tab/thiết bị cùng gửi không bao giờ cộng trùng hay ghi đè mất đoạn xem.
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const existing = await prisma.lessonProgress.findUnique({
        where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } },
      });
      const merged = mergeWatchedRanges(existing ? safeJsonArray(existing.watchedRangesJson) : [], incoming, durationSec || null);
      let nextProgress: number;
      let nextStatus: string;
      if (tracked && completedFlag !== true) {
        const ratio = merged.watchedSeconds / durationSec;
        const reached = ratio >= COMPLETION_WATCH_RATIO || existing?.status === 'COMPLETED';
        nextProgress = reached ? 100 : Math.min(99, Math.round(ratio * 100));
        nextStatus = reached ? 'COMPLETED'
          : (nextProgress > 0 || merged.watchedSeconds > 0 || (lastPositionSec ?? existing?.lastPositionSec ?? 0) > 0 ? 'IN_PROGRESS' : 'NOT_STARTED');
      } else {
        nextProgress = completedFlag === true ? 100 : (rawProgress ?? existing?.progress ?? 0);
        nextStatus = completedFlag === true || nextProgress >= 100
          ? 'COMPLETED'
          : (nextProgress > 0 || (lastPositionSec ?? existing?.lastPositionSec ?? 0) > 0 ? 'IN_PROGRESS' : 'NOT_STARTED');
      }
      const now = new Date();
      const common = {
        status: nextStatus,
        progress: nextProgress,
        lastPositionSec: lastPositionSec ?? existing?.lastPositionSec ?? 0,
        watchedSeconds: merged.watchedSeconds,
        watchedRangesJson: JSON.stringify(merged.ranges),
        playbackRate: rate ?? existing?.playbackRate ?? 1,
        sessionRevision: (existing?.sessionRevision ?? 0) + 1,
        lastHeartbeatAt: now,
        lastDeviceLabel: deviceLabel ?? existing?.lastDeviceLabel ?? '',
        startedAt: existing?.startedAt ?? (nextStatus !== 'NOT_STARTED' ? now : null),
        completedAt: nextStatus === 'COMPLETED' ? (existing?.completedAt ?? now) : null,
      };
      try {
        if (existing) {
          const result = await prisma.lessonProgress.updateMany({
            where: { id: existing.id, sessionRevision: existing.sessionRevision }, data: common,
          });
          if (result.count === 0) continue;
        } else {
          await prisma.lessonProgress.create({ data: { enrollmentId: enrollment.id, lessonId, ...common } });
        }
      } catch (error: any) {
        if (error?.code === 'P2002') continue;
        throw error;
      }
      const saved = await prisma.lessonProgress.findUniqueOrThrow({
        where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } },
      });
      return res.json({ success: true, progress: { ...saved, watchedRanges: merged.ranges } });
    }
    res.status(409).json({ error: 'Tiến độ đang được cập nhật từ nhiều nơi, vui lòng thử lại.' });
  } catch (error) {
    academicError(res, error);
  }
});

const safeJsonArray = (raw: string | null | undefined): unknown[] => {
  try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
};

async function findStudentAssignments(
  tx: Prisma.TransactionClient, userId: string,
  enrollments: Pick<Prisma.EnrollmentGetPayload<{}>, 'courseId' | 'registeredScheduleId' | 'registeredScheduleIds'>[],
  dueAt?: Prisma.DateTimeFilter,
) {
  const classes = enrollments.flatMap((row) => {
    const ids = parseScheduleIds(row);
    return ids.length ? [{ courseId: row.courseId, scheduleId: { in: ids } }] : [];
  });
  if (!classes.length) return [];
  return tx.classAssignment.findMany({
    where: {
      OR: classes, isPublished: true,
      schedule: { status: { notIn: ['CANCELLED', 'COMPLETED'] } }, dueAt,
    },
    include: { ...assignmentInclude, submissions: { where: { userId } } },
    orderBy: { dueAt: 'asc' },
  });
}

app.get('/api/academic/my-assignments', authenticateToken, requireLmsAccess, async (_req, res) => {
  try {
    const userId = res.locals.userId as string;
    const result = await scheduleTransaction(async (tx) => {
      const [user, enrollments, submissions] = await Promise.all([
        tx.user.findUnique({ where: { id: userId }, select: { studentCode: true } }),
        tx.enrollment.findMany({ where: { userId, accessStatus: 'ACTIVE' }, select: { courseId: true, registeredScheduleId: true, registeredScheduleIds: true } }),
        tx.assignmentSubmission.findMany({
          where: { userId }, include: { assignment: { include: assignmentInclude } }, orderBy: { submittedAt: 'desc' },
        }),
      ]);
      const assignments = await findStudentAssignments(tx, userId, enrollments);
      const activeIds = new Set(assignments.map((row) => row.id));
      return {
        studentCode: user?.studentCode ?? null,
        activeAssignments: assignments.map(({ submissions, ...row }) => assignmentForStudent(row, submissions[0])),
        pastSubmissions: submissions.filter((row) => !activeIds.has(row.assignmentId)).map(({ assignment, ...submission }) => ({
          ...studentSubmissionView(submission), ...localAssignmentDueAt(assignment.dueAt),
          assignmentTitle: assignment.title, scheduleCode: assignment.schedule.code,
          scheduleName: assignment.schedule.name, courseTitle: assignment.schedule.course.title,
          dueAt: assignment.dueAt, displayStatus: assignmentSubmissionStatus(assignment.dueAt, submission),
        })),
      };
    });
    res.json(result);
  } catch (error) {
    academicError(res, error);
  }
});

async function getStudentAssignment(tx: Prisma.TransactionClient, id: string, userId: string) {
  const assignment = await tx.classAssignment.findUnique({ where: { id }, include: assignmentInclude });
  if (!assignment) throw new AcademicHttpError(404, 'Không tìm thấy bài tập.');
  const [viewer, enrollment, submission] = await Promise.all([
    tx.user.findUnique({ where: { id: userId }, select: { role: true } }),
    tx.enrollment.findUnique({ where: { courseId_userId: { courseId: assignment.courseId, userId } } }),
    tx.assignmentSubmission.findUnique({ where: { assignmentId_userId: { assignmentId: id, userId } } }),
  ]);
  // Tài khoản đã bị hạ về Khách hoặc bị thu hồi quyền học không được xem bài tập qua URL trực tiếp.
  if (!viewer || effectiveRole(viewer.role) === 'GUEST' || (enrollment && enrollment.accessStatus !== 'ACTIVE')) {
    throw new AcademicHttpError(403, LMS_ACCESS_REQUIRED.error);
  }
  const active = Boolean(enrollment && enrollment.accessStatus === 'ACTIVE' && parseScheduleIds(enrollment).includes(assignment.scheduleId) &&
    assignment.isPublished && activeClassStatus(assignment.schedule.status));
  if (!active && !submission) throw new AcademicHttpError(403, 'Bạn không có quyền truy cập bài tập này.');
  return { assignment, submission, active };
}

// Chỉ GRADED mới là điểm đã công bố; điểm nháp giữ status SUBMITTED/LATE.
const isGradedSubmission = (submission: { status?: string | null } | null | undefined) => submission?.status === 'GRADED';

// Học viên không được thấy điểm nháp.
const studentSubmissionView = <T extends { status: string }>(submission: T) => isGradedSubmission(submission)
  ? submission
  : { ...submission, score: null, maxScore: null, grade: '', feedback: '', gradedById: null, gradedAt: null };

app.get('/api/academic/assignments/:id', authenticateToken, async (req, res) => {
  try {
    const { assignment, submission, active } = await scheduleTransaction((tx) =>
      getStudentAssignment(tx, String(req.params.id), res.locals.userId));
    const base = assignmentForStudent(assignment, submission);
    const rubricId = (assignment as { rubricId?: string | null }).rubricId;
    let rubric: unknown = null;
    if (rubricId) {
      const r = await prisma.rubric.findUnique({
        where: { id: rubricId },
        include: { criteria: { orderBy: { orderNo: 'asc' } } },
      });
      if (r) {
        rubric = {
          id: r.id, title: r.title, maxPoints: r.maxPoints,
          criteria: r.criteria.map((c) => {
            let levels: unknown[] = [];
            try { const parsed = JSON.parse(c.levels || '[]'); if (Array.isArray(parsed)) levels = parsed; } catch { levels = []; }
            return { id: c.id, title: c.title, description: c.description, maxPoints: c.maxPoints, orderNo: c.orderNo, levels };
          }),
        };
      }
    }
    const parseHistory = (raw?: string | null) => {
      try { const parsed = JSON.parse(raw || '[]'); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
    };
    const subView = submission
      ? { ...studentSubmissionView(submission), version: submission.version, submissionHistory: parseHistory(submission.submissionHistory) }
      : null;
    res.json({
      assignment: { ...base, maxAttempts: assignment.maxAttempts, ...(rubric ? { rubric } : {}) },
      submission: subView,
      canSubmit: active && !isGradedSubmission(submission),
    });
  } catch (error) {
    academicError(res, error);
  }
});

app.post('/api/academic/assignments/:id/submit', authenticateToken, requireLmsAccess, async (req, res) => {
  try {
    const userId = res.locals.userId as string;
    const id = String(req.params.id);
    const contentText = academicText(req.body?.contentText);
    const url = normalizeScheduleMeetUrl(req.body?.submissionUrl);
    const submission = await scheduleTransaction(async (tx) => {
      const { assignment, submission: existingSubmission, active } = await getStudentAssignment(tx, id, userId);
      if (!active) throw new AcademicHttpError(403, 'Chỉ học viên đang ở lớp mới có thể nộp bài.');
      if (isGradedSubmission(existingSubmission)) {
        throw new AcademicHttpError(409, 'Bài tập đã được chấm điểm nên không thể nộp lại.', { code: 'ALREADY_GRADED' });
      }
      if (!url.ok || (!contentText && !url.value)) {
        throw new AcademicHttpError(400, 'Vui lòng nhập nội dung hoặc link nộp bài HTTP hoặc HTTPS.');
      }
      if (assignment.status === 'CLOSED') {
        throw new AcademicHttpError(409, 'Bài tập đã đóng, không nhận bài nộp.', { code: 'ASSIGNMENT_CLOSED' });
      }
      if (assignment.submissionType === 'TEXT' && !contentText) throw new AcademicHttpError(400, 'Bài tập này yêu cầu nộp nội dung văn bản.');
      if (assignment.submissionType === 'URL' && !url.value) throw new AcademicHttpError(400, 'Bài tập này yêu cầu nộp link.');
      const submittedAt = new Date();
      const late = submittedAt > assignment.dueAt;
      if (late && !assignment.allowLate) throw new AcademicHttpError(409, 'Bài tập đã hết hạn và không nhận bài nộp muộn.');
      const data = { contentText, submissionUrl: url.value, status: late ? 'LATE' : 'SUBMITTED', submittedAt };
      if (!existingSubmission) {
        return tx.assignmentSubmission.create({ data: { ...data, assignmentId: id, userId, scheduleId: assignment.scheduleId } });
      }
      // maxAttempts 0/1 (mặc định cũ) = nộp lại không giới hạn cho tới khi được chấm; chỉ khi >= 2 mới giới hạn số lần.
      if (assignment.maxAttempts >= 2 && existingSubmission.version >= assignment.maxAttempts) {
        throw new AcademicHttpError(409, 'Bạn đã dùng hết số lần nộp bài cho bài tập này.', { code: 'MAX_ATTEMPTS_REACHED' });
      }
      let history: unknown[] = [];
      try { const parsed = JSON.parse(existingSubmission.submissionHistory || '[]'); if (Array.isArray(parsed)) history = parsed; } catch { history = []; }
      history.push({
        version: existingSubmission.version, contentText: existingSubmission.contentText, submissionUrl: existingSubmission.submissionUrl,
        status: existingSubmission.status, submittedAt: existingSubmission.submittedAt,
      });
      return tx.assignmentSubmission.update({
        where: { assignmentId_userId: { assignmentId: id, userId } },
        data: { ...data, version: { increment: 1 }, submissionHistory: JSON.stringify(history.slice(-50)) },
      });
    }, true);
    res.json({ success: true, submission: studentSubmissionView(submission) });
  } catch (error) {
    academicError(res, error);
  }
});

app.get('/api/academic/my-timetable', authenticateToken, requireLmsAccess, async (req, res) => {
  try {
    const [today, now] = scheduleClock.format(new Date()).split(' ');
    const { startDate, endDate } = req.query;
    let rangeWindow: ReturnType<typeof getTimetableWindow> | undefined;
    if (startDate !== undefined || endDate !== undefined) {
      if (typeof startDate !== 'string' || typeof endDate !== 'string' ||
          !isScheduleDate(startDate) || !isScheduleDate(endDate) || startDate > endDate) {
        return res.status(400).json({ error: 'Vui lòng nhập khoảng ngày hợp lệ theo định dạng YYYY-MM-DD.' });
      }
      if (Date.parse(endDate) - Date.parse(startDate) >= 120 * SCHEDULE_DAY_MS) {
        return res.status(400).json({ error: 'Chỉ có thể xem tối đa 120 ngày mỗi lần.' });
      }
      rangeWindow = getTimetableWindow(startDate, endDate);
    }
    const weekWindow = getWeekWindow(rangeWindow?.startDate ?? (getQueryString(req.query.weekStart) || today));
    const window = rangeWindow ?? weekWindow;
    const courseId = getQueryString(req.query.courseId);
    const userId = res.locals.userId as string;
    const data = await scheduleTransaction(async (tx) => {
      const enrollments = await tx.enrollment.findMany({
        where: { userId, accessStatus: 'ACTIVE' },
        include: {
          course: { select: { title: true, instructor: true, curriculum: true, lessons: true, deliveryMode: true } },
          sessionCompletions: verifiedSessionCompletions,
        },
        orderBy: { createdAt: 'desc' },
      });
      const selectedEnrollments = courseId && courseId !== 'ALL'
        ? enrollments.filter((enrollment) => enrollment.courseId === courseId)
        : enrollments;
      const assignedIds = [...new Set(selectedEnrollments.flatMap(parseScheduleIds))];
      const [schedules, user, deadlines] = await Promise.all([
        tx.schedule.findMany({ where: { id: { in: assignedIds } }, include: timetableInclude }),
        tx.user.findUnique({
          where: { id: userId },
          select: { studentCode: true, studentProfile: { select: { studentCode: true } } },
        }),
        findStudentAssignments(tx, userId, selectedEnrollments, {
          gte: new Date(window.startDate + 'T00:00:00+07:00'), lte: new Date(window.endDate + 'T23:59:59.999+07:00'),
        }),
      ]);
      let resolvedStudentCode = await normalizeLegacyUuidStudentCode(
        tx,
        userId,
        user?.studentProfile?.studentCode,
        user?.studentCode
      );
      if (!resolvedStudentCode && enrollments.length > 0) {
        const profile = await ensureStudentProfile(tx, userId);
        resolvedStudentCode = profile.studentCode;
      }
      const placements = await buildStudentPlacements(tx, userId, selectedEnrollments, schedules);
      return { enrollments, selectedEnrollments, schedules, deadlines, placements, studentCode: resolvedStudentCode };
    });
    const courses = data.enrollments.map((enrollment) => ({
      courseId: enrollment.courseId, courseTitle: enrollment.course.title, instructor: enrollment.course.instructor,
    }));
    const schedulesById = new Map(data.schedules.map((schedule) => [schedule.id, schedule]));
    const assignmentDeadlines = data.deadlines.map(({ submissions, schedule, ...assignment }) => {
      const sub = submissions[0];
      const status = isGradedSubmission(sub) ? 'GRADED' : assignmentSubmissionStatus(assignment.dueAt, sub);
      return {
        id: assignment.id, assignmentId: assignment.id, scheduleId: assignment.scheduleId,
        scheduleCode: schedule.code, scheduleName: schedule.name, courseId: assignment.courseId,
        courseTitle: schedule.course.title, title: assignment.title, dueAt: assignment.dueAt,
        ...localAssignmentDueAt(assignment.dueAt), status, submissionStatus: status,
      };
    });
    const myClasses = data.selectedEnrollments.flatMap((enrollment) => parseScheduleIds(enrollment).flatMap((id) => {
      const schedule = schedulesById.get(id);
      if (!schedule || schedule.courseId !== enrollment.courseId || schedule.status === 'CANCELLED') return [];
      return [{
        enrollmentId: enrollment.id, courseId: enrollment.courseId, courseTitle: schedule.course.title,
        scheduleId: id, code: schedule.code, name: schedule.name, scheduleCode: schedule.code, scheduleName: schedule.name,
        instructor: schedule.instructorName || schedule.course.instructor,
        // Lịch nháp không lộ ngày, giờ, phòng hay link.
        ...(schedule.isPublished
          ? { startDate: schedule.startDate, endDate: schedule.endDate, days: schedule.days, time: schedule.time, room: schedule.room, meetLink: schedule.meetLink }
          : { startDate: '', endDate: '', days: '', time: '', room: '', meetLink: '' }),
        isPublished: schedule.isPublished, sessionCount: schedule.isPublished ? schedule.sessions.length : 0,
        scheduleState: schedule.isPublished ? 'PUBLISHED' : hasScheduleShift(schedule) ? 'DRAFT' : 'UNSCHEDULED',
        ...verifiedProgress(enrollment.sessionCompletions, enrollment.course, schedule),
      }];
    }));
    const assignedSchedules: TimetableSchedule[] = [];
    type CourseNotice = { enrollmentId: string; courseId: string; courseTitle: string; instructor: string };
    const unassignedCourses: (CourseNotice & { status: 'WAITING_CLASS' })[] = [];
    const unpublishedCourses: (CourseNotice & { scheduleCode: string; scheduleName: string; status: 'UNPUBLISHED_SCHEDULE' })[] = [];

    for (const enrollment of data.selectedEnrollments) {
      const notice = {
        enrollmentId: enrollment.id, courseId: enrollment.courseId,
        courseTitle: enrollment.course.title, instructor: enrollment.course.instructor,
      };
      let found = false;
      for (const id of parseScheduleIds(enrollment)) {
        const schedule = schedulesById.get(id);
        if (!schedule || schedule.courseId !== enrollment.courseId || schedule.status === 'CANCELLED') continue;
        if (schedule.isPublished) {
          assignedSchedules.push(schedule);
        } else {
          unpublishedCourses.push({ ...notice, scheduleCode: schedule.code, scheduleName: schedule.name, status: 'UNPUBLISHED_SCHEDULE' });
        }
        found = true;
      }
      if (!found && enrollment.course.deliveryMode !== 'SELF_PACED') unassignedCourses.push({ ...notice, status: 'WAITING_CLASS' });
    }

    res.set('Cache-Control', 'private, no-store');
    res.json({
      weekStart: weekWindow.weekStart, weekEnd: weekWindow.weekEnd, ...window, timezone: SCHEDULE_TIMEZONE, today,
      sessions: buildTimetableSessions(assignedSchedules, window, new Map()),
      studentCode: data.studentCode, myClasses, assignmentDeadlines, courses, nextSession: getNextTimetableSession(assignedSchedules, today, now), unassignedCourses, unpublishedCourses,
      placements: data.placements,
    });
  } catch (err) {
    console.error('GET /api/academic/my-timetable error:', err);
    res.status(500).json({ error: 'Không thể tải thời khóa biểu của bạn.' });
  }
});

// ---------- Xếp lớp & yêu cầu "lịch không phù hợp" (V2 đợt 1) ----------
type ConflictRow = Prisma.ScheduleConflictRequestGetPayload<object>;

const conflictSummary = (row: ConflictRow) => ({
  id: row.id, status: row.status, reason: row.reason, followUpNote: row.followUpNote, staffNote: row.staffNote,
  effectiveDate: row.effectiveDate, resolvedAt: row.resolvedAt, createdAt: row.createdAt, updatedAt: row.updatedAt,
});

const classBrief = (schedule: { id: string; code: string; name: string; days: string; time: string }) =>
  ({ id: schedule.id, code: schedule.code, name: schedule.name, days: schedule.days, time: schedule.time });

// Lớp hiện tại của một lượt học: ưu tiên lớp đã công bố, bỏ lớp đã hủy.
function currentClassOf<T extends { id: string; courseId: string; status: string; isPublished: boolean }>(
  enrollment: { courseId: string; registeredScheduleId: string | null; registeredScheduleIds: string },
  schedulesById: Map<string, T>,
): T | null {
  const mine = parseScheduleIds(enrollment).flatMap((id) => {
    const schedule = schedulesById.get(id);
    return schedule && schedule.courseId === enrollment.courseId && schedule.status !== 'CANCELLED' ? [schedule] : [];
  });
  return mine.find((schedule) => schedule.isPublished) ?? mine[0] ?? null;
}

async function buildStudentPlacements(
  client: Prisma.TransactionClient,
  userId: string,
  enrollments: {
    id: string; courseId: string; registeredScheduleId: string | null; registeredScheduleIds: string;
    course: { title: string; instructor: string; deliveryMode: string };
  }[],
  schedules: TimetableSchedule[],
) {
  const requests = await client.scheduleConflictRequest
    .findMany({
      where: { userId, enrollmentId: { in: enrollments.map((row) => row.id) } },
      orderBy: { createdAt: 'desc' },
    })
    .catch(() => [] as ConflictRow[]);
  const schedulesById = new Map(schedules.map((schedule) => [schedule.id, schedule]));
  return enrollments.map((enrollment) => {
    const selfPaced = enrollment.course.deliveryMode === 'SELF_PACED';
    const schedule = selfPaced ? null : currentClassOf(enrollment, schedulesById);
    const published = schedule?.isPublished ? schedule : null;
    const mine = requests.filter((row) => row.enrollmentId === enrollment.id);
    const open = mine.find((row) => row.status === 'OPEN');
    return {
      enrollmentId: enrollment.id, courseId: enrollment.courseId, courseTitle: enrollment.course.title,
      deliveryMode: enrollment.course.deliveryMode,
      placementState: selfPaced ? 'SELF_PACED' : published ? 'PUBLISHED' : schedule ? 'WAITING_PUBLISH' : 'WAITING_CLASS',
      currentSchedule: published ? {
        ...classBrief(published), room: published.room,
        instructorName: published.instructorName || enrollment.course.instructor,
      } : null,
      openConflictRequest: open ? conflictSummary(open) : null,
      latestConflictRequest: mine[0] ? conflictSummary(mine[0]) : null,
    };
  });
}

const studentConflictView = (row: ConflictRow) => ({
  ...conflictSummary(row), enrollmentId: row.enrollmentId, courseId: row.courseId, currentScheduleId: row.currentScheduleId,
});

app.get('/api/my/schedule-conflicts', authenticateToken, requireLmsAccess, async (_req, res) => {
  try {
    const rows = await prisma.scheduleConflictRequest.findMany({
      where: { userId: res.locals.userId }, orderBy: { createdAt: 'desc' },
    });
    res.set('Cache-Control', 'private, no-store');
    res.json({ items: rows.map(studentConflictView) });
  } catch (error) {
    academicError(res, error);
  }
});

app.post('/api/my/schedule-conflicts', authenticateToken, requireLmsAccess, async (req, res) => {
  try {
    const userId = res.locals.userId as string;
    const enrollmentId = academicText(req.body?.enrollmentId);
    const courseId = academicText(req.body?.courseId);
    const reason = academicText(req.body?.reason);
    if (!reason || reason.length > 1500) {
      return res.status(400).json({ error: 'Vui lòng nhập lý do, tối đa 1.500 ký tự.' });
    }
    if (!enrollmentId && !courseId) return res.status(400).json({ error: 'Vui lòng chọn khóa học.' });

    // retryUnique: hai lần gửi đồng thời đụng partial unique index (P2002) sẽ thử lại và nối vào yêu cầu OPEN.
    const result = await scheduleTransaction(async (tx) => {
      const enrollment = await tx.enrollment.findFirst({
        where: { userId, accessStatus: 'ACTIVE', ...(enrollmentId ? { id: enrollmentId } : { courseId }) },
        include: { course: { select: { title: true } }, user: { select: { name: true } } },
      });
      if (!enrollment) throw new AcademicHttpError(404, 'Bạn chưa ghi danh khóa học này.');

      const open = await tx.scheduleConflictRequest.findFirst({ where: { enrollmentId: enrollment.id, status: 'OPEN' } });
      if (open) {
        const line = '[' + new Date().toLocaleString('vi-VN', { timeZone: SCHEDULE_TIMEZONE }) + '] ' + reason;
        const followUpNote = (open.followUpNote ? open.followUpNote + '\n' + line : line).slice(-6000);
        const request = await tx.scheduleConflictRequest.update({ where: { id: open.id }, data: { followUpNote } });
        return { request, updatedExisting: true };
      }

      const schedules = await tx.schedule.findMany({ where: { id: { in: parseScheduleIds(enrollment) } } });
      const current = currentClassOf(enrollment, new Map(schedules.map((schedule) => [schedule.id, schedule])));
      if (!current?.isPublished || !activeClassStatus(current.status)) {
        throw new AcademicHttpError(400, 'Khóa này chưa có lịch lớp được công bố nên chưa thể báo vướng lịch.');
      }
      const request = await tx.scheduleConflictRequest.create({
        data: {
          enrollmentId: enrollment.id, userId: enrollment.userId, courseId: enrollment.courseId,
          currentScheduleId: current.id, reason,
        },
      });
      const admins = await tx.user.findMany({ where: { role: 'ADMIN' }, select: { id: true, name: true, email: true } });
      await createScheduleNotification(tx, admins, 'SCHEDULE_CONFLICT_REPORTED', 'Học viên báo lịch không phù hợp',
        enrollment.user.name + ' · ' + enrollment.course.title + ' · lớp ' + (current.code || current.name));
      return { request, updatedExisting: false };
    }, true);

    invalidateAdminStatsCache();
    notificationsCache.clear();
    res.status(result.updatedExisting ? 200 : 201)
      .json({ success: true, updatedExisting: result.updatedExisting, request: studentConflictView(result.request) });
  } catch (error) {
    academicError(res, error);
  }
});

const conflictInclude = {
  enrollment: { select: { courseId: true, registeredScheduleId: true, registeredScheduleIds: true } },
  user: { select: { name: true, email: true, phone: true, studentCode: true } },
  course: { select: { title: true, instructor: true } },
  currentSchedule: true,
  targetSchedule: true,
} satisfies Prisma.ScheduleConflictRequestInclude;

async function conflictViews(
  client: Prisma.TransactionClient,
  rows: Prisma.ScheduleConflictRequestGetPayload<{ include: typeof conflictInclude }>[],
  locals: { userRole?: string; userId?: string },
) {
  const courseIds = [...new Set(rows.map((row) => row.courseId))];
  const [schedules, members] = await Promise.all([
    client.schedule.findMany({
      where: { courseId: { in: courseIds } }, include: { course: { select: { instructorId: true, instructor: true } } },
      orderBy: [{ code: 'asc' }, { createdAt: 'asc' }],
    }),
    client.enrollment.findMany({
      where: { courseId: { in: courseIds }, accessStatus: 'ACTIVE' }, select: { registeredScheduleId: true, registeredScheduleIds: true },
    }),
  ]);
  const counts = new Map<string, number>();
  for (const member of members) {
    for (const id of parseScheduleIds(member)) counts.set(id, (counts.get(id) || 0) + 1);
  }
  const schedulesById = new Map(schedules.map((schedule) => [schedule.id, schedule]));
  return rows.map(({ enrollment, user, course, currentSchedule, targetSchedule, ...row }) => {
    // Yêu cầu đang mở hiển thị lớp thực tế hiện tại; yêu cầu đã xử lý giữ lớp lúc gửi.
    const current = (row.status === 'OPEN' ? currentClassOf(enrollment, schedulesById) : null) ?? currentSchedule;
    const openTargetSchedules = row.status !== 'OPEN' ? [] : schedules
      .filter((schedule) => schedule.courseId === row.courseId && schedule.id !== current?.id &&
        activeClassStatus(schedule.status) && hasScheduleShift(schedule) && !isForeignClass(locals, schedule))
      .map((schedule) => {
        const enrolledCount = counts.get(schedule.id) || 0;
        return {
          ...classBrief(schedule), maxStudents: schedule.maxStudents, enrolledCount,
          availableSlots: schedule.status === 'FULL' ? 0 : Math.max(0, schedule.maxStudents - enrolledCount),
          isPublished: schedule.isPublished, instructorName: schedule.instructorName || schedule.course.instructor,
        };
      });
    return {
      id: row.id, enrollmentId: row.enrollmentId, userId: row.userId,
      studentName: user.name, studentEmail: user.email, studentPhone: user.phone, studentCode: user.studentCode,
      courseId: row.courseId, courseTitle: course.title,
      currentSchedule: current ? { ...classBrief(current), isPublished: current.isPublished } : null,
      reason: row.reason, followUpNote: row.followUpNote, status: row.status, staffNote: row.staffNote,
      targetSchedule: targetSchedule ? classBrief(targetSchedule) : null,
      effectiveDate: row.effectiveDate, resolvedById: row.resolvedById, resolvedAt: row.resolvedAt,
      createdAt: row.createdAt, updatedAt: row.updatedAt, openTargetSchedules,
    };
  });
}

const CONFLICT_STATUSES = new Set(['OPEN', 'RESOLVED_KEEP', 'RESOLVED_TRANSFERRED']);

app.get('/api/admin/schedule-conflicts', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const status = getQueryString(req.query.status) || 'ALL';
    const courseId = getQueryString(req.query.courseId);
    if (status !== 'ALL' && !CONFLICT_STATUSES.has(status)) {
      return res.status(400).json({ error: 'Trạng thái yêu cầu không hợp lệ.' });
    }
    const scope = res.locals.userRole === 'INSTRUCTOR' ? await instructorScope(res.locals.userId) : null;
    const all = await prisma.scheduleConflictRequest.findMany({
      where: scope ? { courseId: { in: [...scope.courseIds] } } : {},
      include: conflictInclude,
      orderBy: { createdAt: 'asc' },
    });
    const visible = scope ? all.filter((row) => scope.sees(row.enrollment)) : all;
    const inCourse = courseId && courseId !== 'ALL' ? visible.filter((row) => row.courseId === courseId) : visible;
    const count = (value: string) => inCourse.filter((row) => row.status === value).length;
    res.set('Cache-Control', 'private, no-store');
    res.json({
      items: await conflictViews(prisma, status === 'ALL' ? inCourse : inCourse.filter((row) => row.status === status), res.locals),
      openCount: visible.filter((row) => row.status === 'OPEN').length,
      summary: { open: count('OPEN'), resolvedKeep: count('RESOLVED_KEEP'), resolvedTransferred: count('RESOLVED_TRANSFERRED') },
    });
  } catch (error) {
    academicError(res, error);
  }
});

app.post('/api/admin/schedule-conflicts/:id/resolve', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const decision = academicText(req.body?.decision);
    const staffNote = academicText(req.body?.staffNote);
    const toScheduleId = academicText(req.body?.toScheduleId);
    const today = scheduleClock.format(new Date()).slice(0, 10);
    const effectiveDate = academicText(req.body?.effectiveDate) || today;
    if (decision !== 'KEEP' && decision !== 'TRANSFER') {
      return res.status(400).json({ error: 'Quyết định phải là giữ lớp (KEEP) hoặc chuyển lớp (TRANSFER).' });
    }
    if (!staffNote || staffNote.length > 1500) {
      return res.status(400).json({ error: 'Vui lòng nhập phản hồi cho học viên, tối đa 1.500 ký tự.' });
    }
    const transfer = decision === 'TRANSFER';
    if (transfer && !toScheduleId) return res.status(400).json({ error: 'Vui lòng chọn lớp đích.' });
    if (transfer && !isScheduleDate(effectiveDate)) return res.status(400).json({ error: 'Ngày hiệu lực không hợp lệ.' });

    const result = await scheduleTransaction(async (tx) => {
      const row = await tx.scheduleConflictRequest.findUnique({ where: { id }, include: conflictInclude });
      if (!row) throw new AcademicHttpError(404, 'Không tìm thấy yêu cầu.');
      const enrollments = await tx.enrollment.findMany({ where: { userId: row.userId, accessStatus: 'ACTIVE' } });
      const enrolled = enrollments.find((item) => item.id === row.enrollmentId);
      if (!enrolled) throw new AcademicHttpError(404, 'Học viên không còn ghi danh khóa học này.');
      const currentIds = parseScheduleIds(enrolled);
      if (res.locals.userRole === 'INSTRUCTOR') {
        const scope = await instructorScope(res.locals.userId, tx);
        if (!scope.sees(enrolled) || currentIds.some((sid) => scope.foreign.has(sid))) {
          throw new AcademicHttpError(403, 'Không có quyền xử lý yêu cầu của học viên này.');
        }
      }
      if (row.status !== 'OPEN') throw new AcademicHttpError(409, 'Yêu cầu này đã được xử lý.', { code: 'ALREADY_RESOLVED' });

      const [student, course] = await Promise.all([
        tx.user.findUniqueOrThrow({ where: { id: row.userId }, select: { id: true, name: true, email: true } }),
        tx.course.findUniqueOrThrow({ where: { id: row.courseId }, select: { title: true } }),
      ]);
      let target: Awaited<ReturnType<typeof getManagedSchedule>> | null = null;
      let transferLog: Prisma.ClassTransferLogGetPayload<object> | null = null;
      if (transfer) {
        target = await getManagedSchedule(tx, toScheduleId, res.locals);
        if (target.courseId !== row.courseId) throw new AcademicHttpError(400, 'Lớp đích không thuộc khóa học này.');
        if (currentIds.includes(target.id)) throw new AcademicHttpError(400, 'Lớp đích phải khác lớp hiện tại.');
        if (!activeClassStatus(target.status)) throw new AcademicHttpError(409, 'Lớp đích đã kết thúc hoặc bị hủy.');
        if (await isClassFull(tx, target)) {
          throw new AcademicHttpError(409, 'Lớp đích đã đủ sĩ số.', { code: 'CLASS_FULL' });
        }
        const peers = await tx.schedule.findMany({
          where: {
            id: { in: enrollments.filter((item) => item.id !== enrolled.id).flatMap(parseScheduleIds) },
            status: { notIn: ['CANCELLED', 'COMPLETED'] },
          },
          include: timetableInclude,
        });
        const targetClass = target;
        const conflict = peers.find((peer) => timetableSchedulesOverlap(targetClass, peer, today));
        if (conflict) {
          throw new AcademicHttpError(409, 'Lịch học viên bị trùng với lớp ' + (conflict.code || conflict.name) + '.',
            { code: 'SCHEDULE_CONFLICT' });
        }
        let history: unknown[] = [];
        try {
          const parsed = JSON.parse(enrolled.history);
          if (Array.isArray(parsed)) history = parsed;
        } catch { /* Lịch sử cũ hỏng định dạng. */ }
        history.unshift({
          time: new Date().toLocaleString('vi-VN', { timeZone: SCHEDULE_TIMEZONE }),
          action: 'Chuyển sang lớp ' + (target.code || target.name) + ' theo yêu cầu vướng lịch',
        });
        await tx.enrollment.update({
          where: { id: enrolled.id },
          data: { registeredScheduleId: target.id, registeredScheduleIds: JSON.stringify([target.id]), history: JSON.stringify(history.slice(0, 30)) },
        });
        const current = currentIds.length
          ? await tx.schedule.findFirst({ where: { id: { in: currentIds }, courseId: row.courseId }, select: { id: true } })
          : null;
        transferLog = await tx.classTransferLog.create({
          data: {
            enrollmentId: enrolled.id, userId: row.userId, courseId: row.courseId,
            fromScheduleId: current?.id ?? null, toScheduleId: target.id,
            reason: staffNote, transferredBy: res.locals.userId, effectiveDate,
          },
        });
      }

      const changed = await tx.scheduleConflictRequest.updateMany({
        where: { id, status: 'OPEN' },
        data: {
          status: transfer ? 'RESOLVED_TRANSFERRED' : 'RESOLVED_KEEP', staffNote,
          targetScheduleId: target?.id ?? null, effectiveDate: transfer ? effectiveDate : null,
          resolvedById: res.locals.userId, resolvedAt: new Date(),
        },
      });
      if (!changed.count) throw new AcademicHttpError(409, 'Yêu cầu này đã được xử lý.', { code: 'ALREADY_RESOLVED' });

      // Lớp đích còn nháp thì chưa tiết lộ lịch cho học viên.
      const message = !target
        ? course.title + ' · Trung tâm giữ nguyên lớp hiện tại. ' + staffNote
        : course.title + ' · Bạn được chuyển sang lớp ' + (target.code || target.name) +
          (target.isPublished ? ' (' + target.days + ' · ' + target.time + ')' : ' (lịch sẽ gửi khi công bố)') +
          ', hiệu lực từ ' + formatDisplayDateVn(effectiveDate) + '. ' + staffNote;
      await createScheduleNotification(tx, [student], transfer ? 'CLASS_TRANSFERRED' : 'SCHEDULE_CONFLICT_RESOLVED',
        transfer ? 'Đã chuyển lớp học phần' : 'Phản hồi yêu cầu đổi lịch', message);
      const updated = await tx.scheduleConflictRequest.findUniqueOrThrow({ where: { id }, include: conflictInclude });
      return { updated, transferLog, student, message, courseId: row.courseId, courseTitle: course.title };
    }, true);

    invalidateAdminStatsCache();
    notificationsCache.clear();
    academicStudentsCache.clear();
    publicCoursesCache.clear();
    await recordActivityLog({
      actorId: res.locals.userId,
      action: transfer ? 'SCHEDULE_CONFLICT_TRANSFERRED' : 'SCHEDULE_CONFLICT_KEPT',
      entityType: 'ScheduleConflictRequest',
      entityId: id,
      metadata: { userId: result.student.id, courseId: result.courseId, toScheduleId: result.transferLog?.toScheduleId ?? null },
      ipAddress: req.ip,
    });

    // Email gửi sau giao dịch: lỗi email không hoàn tác quyết định.
    let emailSummary = emptyScheduleEmailSummary();
    try {
      const html = buildAcademicEmailHtml(transfer ? 'Đã chuyển lớp học phần' : 'Phản hồi yêu cầu đổi lịch',
        [escapeHtml(result.message)], 'Xem Thời khóa biểu của tôi', getLmsSiteOrigin() + '/dashboard/schedule',
        { badge: transfer ? 'CHUYỂN LỚP' : 'PHẢN HỒI LỊCH HỌC' });
      emailSummary = await sendScheduleEmails([result.student],
        (transfer ? '[Chuyển lớp] ' : '[Phản hồi lịch học] ') + result.courseTitle + ' · yêu cầu ' + id.slice(0, 8), html,
        transfer ? 'CLASS_TRANSFERRED' : 'SCHEDULE_CONFLICT_RESOLVED', result.courseId, true);
    } catch (error) {
      console.error('Schedule conflict email error:', error);
      emailSummary.reason = 'Không gửi được email. Thông báo đã lưu trên hệ thống.';
    }

    const [request] = await conflictViews(prisma, [result.updated], res.locals);
    res.json({ success: true, request, ...(transfer ? { transferLog: result.transferLog } : {}), emailSummary });
  } catch (error) {
    academicError(res, error);
  }
});

app.put('/api/enrollments/schedule', authenticateToken, (_req, res) => {
  res.status(403).json({
    error: 'Lịch học do trung tâm sắp xếp. Vui lòng liên hệ trung tâm nếu cần đổi ca học.',
  });
});

// --- PAGES API ---
app.get('/api/pages/:slug', async (req, res) => {
  try {
    const slug = String(req.params.slug);
    const cached = publicPagesCache.get(slug);
    if (cached.hit) {
      res.setHeader('Cache-Control', PUBLIC_CDN_CACHE_CONTROL);
      if (!cached.value.found) {
        return res.status(404).json({ error: 'Page not found' });
      }
      return res.json(cached.value.page);
    }
    // We cast to any because TS might not know about the new model until compilation
    const page = await (prisma as any).page.findUnique({ where: { slug } });
    if (!page) {
      publicPagesCache.set(slug, { found: false });
      res.setHeader('Cache-Control', PUBLIC_CDN_CACHE_CONTROL);
      return res.status(404).json({ error: 'Page not found' });
    }
    publicPagesCache.set(slug, { found: true, page });
    res.setHeader('Cache-Control', PUBLIC_CDN_CACHE_CONTROL);
    res.json(page);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/admin/pages/:slug', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const slug = String(req.params.slug);
    const { title, content } = req.body;
    
    const updated = await (prisma as any).page.upsert({
      where: { slug },
      update: { title, content },
      create: { slug, title, content }
    });
    publicPagesCache.delete(slug);
    res.json({ success: true, page: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});
// --- SETTINGS API ---
const PUBLIC_SETTING_KEYS = new Set([
  'home_title',
  'home_desc',
  'home_video_link',
  'home_features_title',
  'home_features_desc',
  'home_features_list',
  'home_services_title',
  'home_services_desc',
  'home_services_list',
  'home_stats_orders',
  'home_stats_revenue',
  'home_stats_users',
  'home_stats_growth',
  'footer_desc',
  'footer_copyright',
  'maintenance_mode',
  'affiliate_enabled',
  'affiliate_milestone_count',
  'affiliate_milestone_reward',
  'ui_logo',
  'ui_favicon',
  'bank_name',
  'bank_account_number',
  'bank_account_name',
  'bank_branch',
  'bank_status',
  'momo_number',
  'momo_name',
  'momo_status',
  'contact_hotline',
  'contact_email',
  'contact_facebook',
  'contact_zalo',
  'contact_tiktok',
  'contact_map_iframe',
  'contact_address',
  'contact_working_hours',
  'login_title1',
  'login_title2',
  'login_subtitle',
  'login_features_list',
  'event_concept',
  'event_effects_intensity',
  'event_banner_enabled',
  'event_banner_text',
  'event_banner_cta_label',
  'event_banner_cta_href',
  'event_primary_color',
  'event_secondary_color',
  'event_button_color',
  'event_particle_color',
  'event_apply_global_colors',
]);

const SENSITIVE_KEY_PATTERN = /(key|secret|token|pass|password|chat_id|api_url|webhook|private|smtp)/i;

app.get('/api/settings', async (req, res) => {
  try {
    const cached = publicSettingsCache.get('public');
    if (cached.hit) {
      res.setHeader('Cache-Control', PUBLIC_CDN_CACHE_CONTROL);
      return res.json(cached.value);
    }
    const settings = await (prisma as any).setting.findMany();
    const settingsObj = settings.reduce((acc: any, curr: any) => {
      if (PUBLIC_SETTING_KEYS.has(curr.key) && !SENSITIVE_KEY_PATTERN.test(curr.key)) {
        acc[curr.key] = curr.value;
      }
      return acc;
    }, {});
    publicSettingsCache.set('public', settingsObj);
    res.setHeader('Cache-Control', PUBLIC_CDN_CACHE_CONTROL);
    res.json(settingsObj);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/admin/settings', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const settings = await (prisma as any).setting.findMany();
    const settingsObj = settings.reduce((acc: any, curr: any) => {
      if (SEPAY_SECRET_SETTING_KEYS.has(curr.key)) return acc;
      acc[curr.key] = curr.value;
      return acc;
    }, {});
    res.json(settingsObj);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/admin/settings', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const settings = req.body;
    const allowedEventConcepts = new Set([
      'default',
      'auto',
      'christmas',
      'christmas_frost',
      'tet',
      'new_year',
      'reunification',
      'national_day',
      'black_friday',
      'autumn',
    ]);
    const allowedEventIntensities = new Set(['off', 'subtle', 'festive']);
    for (const [key, rawValue] of Object.entries(settings || {})) {
      if (SEPAY_SECRET_SETTING_KEYS.has(key)) continue;
      let value = String(rawValue ?? '');
      if (key === 'event_concept') {
        value = allowedEventConcepts.has(value) ? value : 'auto';
      } else if (key === 'event_effects_intensity') {
        value = allowedEventIntensities.has(value) ? value : 'subtle';
      } else if (key === 'event_banner_enabled') {
        value = value === 'false' ? 'false' : 'true';
      } else if (key === 'event_banner_cta_href') {
        const trimmed = value.trim();
        value =
          trimmed === '' ||
          trimmed.startsWith('/') ||
          /^https?:\/\//i.test(trimmed)
            ? trimmed
            : '/academy';
      } else if (
        key === 'event_primary_color' ||
        key === 'event_secondary_color' ||
        key === 'event_button_color' ||
        key === 'event_particle_color'
      ) {
        const trimmed = value.trim();
        value = /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : '';
      } else if (key === 'event_apply_global_colors') {
        value = value === 'false' ? 'false' : 'true';
      }
      await (prisma as any).setting.upsert({
        where: { key },
        update: { value },
        create: { key, value }
      });
    }
    publicSettingsCache.clear();
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// --- ADMIN STATS ---
app.get('/api/admin/stats', authenticateToken, requireAdmin, async (_req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const stats = await adminStatsCache.getOrLoad(String(today.getTime()), async () => {
      const nonAdminRole = { role: { not: 'ADMIN' } };
      const notAdminFilter = { user: nonAdminRole };
      const todayFilter = { createdAt: { gte: today }, ...notAdminFilter };

      const vnToday = scheduleClock.format(new Date()).slice(0, 10);
      const [totalUsers, totalOrders, todayRevenue, classEnrollments, liveClasses,
        openScheduleConflictsCount, needsReviewOrdersCount, paid] = await Promise.all([
        prisma.user.count(),
        prisma.enrollment.count({ where: notAdminFilter }),
        prisma.enrollment.aggregate({ where: todayFilter, _sum: { totalAmount: true } }),
        prisma.enrollment.findMany({
          where: { accessStatus: 'ACTIVE', course: { deliveryMode: { in: ['LIVE', 'BLENDED'] } } },
          select: { courseId: true, registeredScheduleId: true, registeredScheduleIds: true },
        }),
        prisma.schedule.findMany({
          where: { status: { not: 'CANCELLED' } },
          select: { id: true, courseId: true, status: true, isPublished: true, meetLink: true, endDate: true },
        }),
        prisma.scheduleConflictRequest.count({ where: { status: 'OPEN' } }).catch(() => 0),
        prisma.courseOrder.count({ where: { status: 'NEEDS_REVIEW' } }),
        prisma.payment.aggregate({ where: { status: 'SUCCEEDED' }, _sum: { amountVnd: true } }),
      ]);
      const classCourse = new Map(liveClasses.map((schedule) => [schedule.id, schedule.courseId]));
      const waitingClassCount = classEnrollments.filter((row) =>
        !parseScheduleIds(row).some((id) => classCourse.get(id) === row.courseId)).length;
      const upcomingMissingLinkCount = liveClasses.filter((schedule) => schedule.isPublished &&
        activeClassStatus(schedule.status) && !schedule.meetLink.trim() &&
        (!schedule.endDate || schedule.endDate >= vnToday)).length;

      return {
        totalUsers, totalOrders, todayIncome: todayRevenue._sum.totalAmount ?? 0,
        waitingClassCount, openScheduleConflictsCount, upcomingMissingLinkCount, needsReviewOrdersCount,
        revenueVnd: Math.max(0, Math.round(paid._sum.amountVnd ?? 0)),
      };
    });

    res.vary('Authorization');
    res.set('Cache-Control', 'private, max-age=15');
    res.json(stats);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Blog CMS Endpoints
app.get('/api/posts', async (req, res) => {
  try {
    const limit = parseLimit(req.query.limit, 50, 100);
    const posts = await publicPostsCache.getOrLoad(String(limit), () => prisma.post.findMany({
      where: { status: 'Công khai' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    }));
    res.setHeader('Cache-Control', PUBLIC_CDN_CACHE_CONTROL);
    res.json(posts);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/posts/:id', async (req, res) => {
  try {
    const id = String(req.params.id);
    const post = await (prisma as any).post.findUnique({ where: { id } });
    // Bản nháp không công khai; admin xem qua /api/admin/posts.
    if (!post || post.status !== 'Công khai') return res.status(404).json({ error: 'Not found' });
    
    // Increment views
    const updated = await (prisma as any).post.update({
      where: { id },
      data: { views: post.views + 1 }
    });
    
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/admin/posts', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const posts = await (prisma as any).post.findMany({
      orderBy: { createdAt: 'desc' }
    });
    res.json(posts);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/admin/posts', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { title, category, content, thumbnail } = req.body;
    const post = await (prisma as any).post.create({
      data: {
        title,
        category,
        content,
        thumbnail,
        status: 'Bản nháp'
      }
    });
    publicPostsCache.clear();
    res.json(post);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/admin/posts/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const { title, category, content, thumbnail, status } = req.body;
    const post = await (prisma as any).post.update({
      where: { id },
      data: { title, category, content, thumbnail, status }
    });
    publicPostsCache.clear();
    res.json(post);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/admin/posts/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    await (prisma as any).post.delete({ where: { id } });
    publicPostsCache.clear();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Admin Notifications API
const ENROLLMENT_NOTIFICATION_TYPE = 'COURSE_ENROLLMENT';

app.get('/api/notifications', optionalAuthenticateToken, async (req, res) => {
  try {
    const userId: string | undefined = res.locals.userId;
    const limit = parseLimit(req.query.limit, 50, 100);
    const pagination = parsePagination({ page: req.query.page, pageSize: String(limit) });
    const hasPage = getQueryString(req.query.page) !== '';
    res.set('Cache-Control', 'private, no-store');
    if (pagination.skip > 2_147_483_647) {
      return res.status(400).json({ error: 'Trang thông báo vượt phạm vi hỗ trợ.' });
    }

    const scope = userId ? `user:${encodeURIComponent(userId)}` : 'public';
    const key = hasPage ? `${scope}:${limit}:page:${pagination.page}` : `${scope}:${limit}`;
    const notifications = await notificationsCache.getOrLoad(key, async () => {
      const publicNotifications = { type: { not: ENROLLMENT_NOTIFICATION_TYPE }, recipients: { none: {} } };
      const where = userId
        ? { OR: [publicNotifications, { recipients: { some: { userId } } }] }
        : publicNotifications;
      const [items, total] = await Promise.all([
        prisma.notification.findMany({
          where,
          include: userId
            ? {
                recipients: { where: { userId }, select: { readAt: true } },
                reads: { where: { userId }, select: { readAt: true } },
              }
            : undefined,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: pagination.skip,
          take: limit,
        }),
        hasPage ? prisma.notification.count({ where }) : 0,
      ]);

      const shaped = items.map((row: any) => {
        const { recipients, reads, ...base } = row;
        if (!userId) return base;
        const readAt = reads?.[0]?.readAt ?? recipients?.[0]?.readAt ?? null;
        return { ...base, readAt, isRead: Boolean(readAt) };
      });

      return hasPage ? pageResponse(shaped, pagination, total) : shaped;
    });
    res.json(notifications);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// --- TRẠNG THÁI ĐÃ ĐỌC / CHƯA ĐỌC THÔNG BÁO (BƯỚC 4) ---
function visibleNotificationsWhere(userId: string): Prisma.NotificationWhereInput {
  const publicNotifications: Prisma.NotificationWhereInput = {
    type: { not: ENROLLMENT_NOTIFICATION_TYPE },
    recipients: { none: {} },
  };
  return { OR: [publicNotifications, { recipients: { some: { userId } } }] };
}

async function countUnreadNotifications(userId: string): Promise<number> {
  return prisma.notification.count({
    where: {
      AND: [
        visibleNotificationsWhere(userId),
        { reads: { none: { userId } } },
        { NOT: { recipients: { some: { userId, readAt: { not: null } } } } },
      ],
    },
  });
}

app.get('/api/my/notifications', authenticateToken, async (req, res) => {
  try {
    const userId = res.locals.userId as string;
    const limit = parseLimit(req.query.limit, 50, 100);
    const where = visibleNotificationsWhere(userId);
    const [rows, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        include: {
          recipients: { where: { userId }, select: { readAt: true } },
          reads: { where: { userId }, select: { readAt: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit,
      }),
      prisma.notification.count({ where }),
      countUnreadNotifications(userId),
    ]);
    const items = rows.map(({ recipients, reads, ...base }) => {
      const readAt = reads[0]?.readAt ?? recipients[0]?.readAt ?? null;
      return { ...base, readAt, isRead: Boolean(readAt) };
    });
    res.set('Cache-Control', 'private, no-store');
    res.json({ items, unreadCount, total });
  } catch (err) {
    console.error('GET /api/my/notifications error:', err);
    res.status(500).json({ error: 'Không tải được thông báo.' });
  }
});

app.post('/api/my/notifications/:id/read', authenticateToken, async (req, res) => {
  try {
    const userId = res.locals.userId as string;
    const notificationId = String(req.params.id);
    const found = await prisma.notification.findFirst({
      where: { AND: [{ id: notificationId }, visibleNotificationsWhere(userId)] },
      select: { id: true },
    });
    if (!found) return res.status(404).json({ error: 'Không tìm thấy thông báo.' });

    const readAt = new Date();
    await prisma.$transaction([
      prisma.notificationRead.upsert({
        where: { notificationId_userId: { notificationId, userId } },
        create: { notificationId, userId, readAt },
        update: { readAt },
      }),
      prisma.userNotification.updateMany({
        where: { notificationId, userId, readAt: null },
        data: { readAt },
      }),
    ]);
    notificationsCache.clear();
    const unreadCount = await countUnreadNotifications(userId);
    res.json({ success: true, notificationId, readAt, unreadCount });
  } catch (err) {
    console.error('POST /api/my/notifications/:id/read error:', err);
    res.status(500).json({ error: 'Không đánh dấu được thông báo đã đọc.' });
  }
});

app.post('/api/my/notifications/read-all', authenticateToken, async (_req, res) => {
  try {
    const userId = res.locals.userId as string;
    const unread = await prisma.notification.findMany({
      where: {
        AND: [
          visibleNotificationsWhere(userId),
          { reads: { none: { userId } } },
          { NOT: { recipients: { some: { userId, readAt: { not: null } } } } },
        ],
      },
      select: { id: true },
    });
    const readAt = new Date();
    if (unread.length > 0) {
      await prisma.$transaction([
        ...unread.map((n) =>
          prisma.notificationRead.upsert({
            where: { notificationId_userId: { notificationId: n.id, userId } },
            create: { notificationId: n.id, userId, readAt },
            update: { readAt },
          })
        ),
        prisma.userNotification.updateMany({
          where: { userId, readAt: null },
          data: { readAt },
        }),
      ]);
    }
    notificationsCache.clear();
    res.json({ success: true, markedCount: unread.length, unreadCount: 0 });
  } catch (err) {
    console.error('POST /api/my/notifications/read-all error:', err);
    res.status(500).json({ error: 'Không thể đánh dấu tất cả thông báo đã đọc.' });
  }
});

app.post('/api/admin/notifications', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { title, content, type } = req.body;
    const notification = await (prisma as any).notification.create({
      data: {
        title,
        content,
        type: type || 'ADMIN' // Default for backward compatibility
      }
    });
    notificationsCache.clear();
    res.json(notification);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/admin/notifications/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    await (prisma as any).notification.delete({ where: { id } });
    notificationsCache.clear();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// --- VOUCHER APIs ---

function evaluateVoucher(
  voucher: Prisma.VoucherGetPayload<object> | null, orderTotal: number, applicableType?: string, itemId?: string,
): { error: string } | { discountAmount: number } {
  if (!voucher || !voucher.isActive) return { error: 'Mã giảm giá không tồn tại hoặc đã bị khóa.' };
  if (voucher.validFrom > new Date()) return { error: 'Mã giảm giá chưa đến thời gian sử dụng.' };
  if (voucher.validTo < new Date()) return { error: 'Mã giảm giá đã hết hạn.' };
  if (voucher.usageLimit && voucher.usedCount >= voucher.usageLimit) return { error: 'Mã giảm giá đã hết lượt.' };
  if (voucher.minOrderValue && orderTotal < voucher.minOrderValue) return { error: `Đơn hàng tối thiểu để áp dụng mã này là ${voucher.minOrderValue}đ.` };
  
  if (voucher.applicableTo.startsWith('SPECIFIC:')) {
    const allowedIds = voucher.applicableTo.replace('SPECIFIC:', '').split(',');
    if (!itemId || !allowedIds.includes(itemId)) {
      return { error: 'Mã giảm giá này không áp dụng cho sản phẩm/dịch vụ này.' };
    }
  } else if (voucher.applicableTo !== 'ALL' && applicableType && voucher.applicableTo !== applicableType) {
    return { error: 'Mã giảm giá này không áp dụng cho loại sản phẩm này.' };
  }

  let discountAmount = 0;
  if (voucher.discountType === 'PERCENT') {
    discountAmount = (orderTotal * voucher.discountValue) / 100;
    if (voucher.maxDiscount && discountAmount > voucher.maxDiscount) {
      discountAmount = voucher.maxDiscount;
    }
  } else {
    discountAmount = voucher.discountValue;
  }
  
  if (discountAmount > orderTotal) discountAmount = orderTotal; // Don't discount more than total

  return { discountAmount };
}

app.post('/api/vouchers/apply', authenticateToken, async (req, res) => {
  try {
    const { code, orderTotal, applicableType, itemId } = req.body; // applicableType e.g., 'COURSES'
    const voucher = await prisma.voucher.findUnique({ where: { code } });
    const checked = evaluateVoucher(voucher, orderTotal, applicableType, itemId);
    if ('error' in checked) return res.status(400).json({ error: checked.error });
    const { discountAmount } = checked;

    res.json({ success: true, discountAmount, voucher });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi kiểm tra mã giảm giá' });
  }
});

app.get('/api/admin/vouchers', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const vouchers = await prisma.voucher.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(vouchers);
  } catch (err) {
    res.status(500).json({ error: 'Database error' });
  }
});

app.post('/api/admin/vouchers', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const data = req.body;
    data.validFrom = new Date(data.validFrom);
    data.validTo = new Date(data.validTo);
    const v = await prisma.voucher.create({ data });
    res.json(v);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error creating voucher' });
  }
});

app.put('/api/admin/vouchers/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const data = req.body;
    if (data.validFrom) data.validFrom = new Date(data.validFrom);
    if (data.validTo) data.validTo = new Date(data.validTo);
    const v = await prisma.voucher.update({
      where: { id: String(req.params.id) },
      data
    });
    res.json(v);
  } catch (err) {
    res.status(500).json({ error: 'Error updating voucher' });
  }
});

app.delete('/api/admin/vouchers/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    await prisma.voucher.delete({ where: { id: String(req.params.id) } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Error deleting voucher' });
  }
});

app.put('/api/enrollments/progress', authenticateToken, async (req: Request, res: Response) => {
  try {
    const callerId = res.locals.userId as string;
    const { courseId, completedIndexes, userId = callerId } = req.body || {};
    const denied = { error: 'Tiến độ học tập do giảng viên phụ trách xác nhận. Học viên không thể tự cập nhật tiến độ.' };
    const caller = await prisma.user.findUnique({ where: { id: callerId }, select: { role: true } });
    if (caller?.role !== 'ADMIN' && caller?.role !== 'INSTRUCTOR') return res.status(403).json(denied);
    if (caller.role === 'INSTRUCTOR') {
      const scope = await instructorScope(callerId);
      const target = typeof courseId === 'string' && typeof userId === 'string'
        ? await prisma.enrollment.findUnique({ where: { courseId_userId: { courseId, userId } } })
        : null;
      if (!(target ? scope.sees(target) : scope.owned.has(courseId))) return res.status(403).json(denied);
    }
    if (typeof courseId !== 'string' || typeof userId !== 'string' || !Array.isArray(completedIndexes)) {
      return res.status(400).json({ error: 'Thông tin ghi danh hoặc danh sách nội dung không hợp lệ.' });
    }
    const existingEnroll = await prisma.enrollment.findUnique({
      where: { courseId_userId: { courseId, userId } },
      select: { accessStatus: true },
    });
    if (!existingEnroll || existingEnroll.accessStatus !== 'ACTIVE') {
      return res.status(409).json({ error: 'Ghi danh đã bị thu hồi hoặc không tồn tại.' });
    }

    const updated = await prisma.enrollment.update({
      where: { courseId_userId: { courseId, userId } },
      data: {
        completedCurriculumIndexes: JSON.stringify(completedIndexes)
      }
    });
    academicStudentsCache.clear();
    res.json({ success: true, enrollment: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});


app.post('/api/courses/:id/enroll', authenticateToken, (_req, res) => {
  res.status(403).json(orderRequired);
});

const newsletterLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Quá nhiều yêu cầu đăng ký. Vui lòng thử lại sau 15 phút.' },
});

app.post('/api/newsletter/subscribe', newsletterLimiter, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const emailPattern = /^[a-z0-9_+%'-]+(?:\.[a-z0-9_+%'-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
  if (email.length > 254 || email.indexOf('@') > 64 || !emailPattern.test(email)) {
    return res.status(400).json({ error: 'Vui lòng nhập địa chỉ Gmail hợp lệ.' });
  }

  const subject = 'Đăng ký nhận lịch khai giảng';
  try {
    // SupportTicket is the contact-message store in both Prisma schemas.
    const existing = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "SupportTicket"
      WHERE subject = ${subject} AND LOWER(email) = ${email}
      LIMIT 1
    `;
    let alreadySubscribed = existing.length > 0;
    if (!alreadySubscribed) {
      // A stable primary key prevents duplicate writes from concurrent requests.
      const id = 'newsletter-' + crypto.createHash('sha256').update(email).digest('hex');
      try {
        await prisma.supportTicket.create({
          data: {
            id,
            name: 'Học viên quan tâm',
            email,
            subject,
            message: 'Đăng ký nhận thông báo lịch khai giảng mới qua Gmail.',
          },
        });
      } catch (err) {
        if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') throw err;
        alreadySubscribed = true;
      }
    }

    if (alreadySubscribed) {
      return res.status(200).json({
        success: true,
        alreadySubscribed: true,
        message: 'Email này đã đăng ký nhận lịch khai giảng trước đó.',
      });
    }

    if (isSmtpConfigured()) {
      try {
        await transporter.sendMail({
          from: { name: 'TQ ACADEMY', address: smtpEmail },
          to: email,
          subject: '[TQ ACADEMY] Xác nhận đăng ký nhận lịch khai giảng',
          html: buildTqAcademyEmailHtml({
            badge: 'LỊCH KHAI GIẢNG',
            title: 'Đăng ký nhận lịch khai giảng thành công',
            preheader: 'Bạn sẽ nhận được thông báo lịch khai giảng mới từ TQ Academy.',
            paragraphs: ['TQ Academy đã ghi nhận đăng ký của bạn. Chúng tôi sẽ gửi thông báo khi có lịch khai giảng mới.'],
          }),
        });
      } catch {
        console.error('Không thể gửi email xác nhận đăng ký lịch khai giảng.');
      }
    }

    return res.status(201).json({
      success: true,
      alreadySubscribed: false,
      message: 'Đã đăng ký nhận thông báo lịch khai giảng mới qua Gmail!',
    });
  } catch (err) {
    console.error('POST /api/newsletter/subscribe error:', err);
    return res.status(500).json({ error: 'Không thể đăng ký nhận lịch khai giảng.' });
  }
});

app.post('/api/contact', async (req, res) => {
  try {
    const { name, email, phone, subject, message } = req.body;
    if (!name || !email || !message) {
      return res.status(400).json({ error: 'Vui lòng điền đầy đủ thông tin bắt buộc' });
    }

    
    // Send Telegram Notification
    sendTelegramNotification(`<b>[YÊU CẦU HỖ TRỢ]</b>\n👤 Tên: ${name}\n📧 Email: ${email}\n📞 Phone: ${phone || 'N/A'}\n📝 Chủ đề: ${subject || 'Khác'}\n💬 Nội dung:\n${message}\n🕒 Thời gian: ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`);

    await prisma.supportTicket.create({
      data: { name, email, phone, subject: subject || 'Khác', message }
    });


    const safeSubject = String(subject || 'Khác').trim() || 'Khác';
    const siteOrigin = getPublicSiteOrigin();
    const adminNotifyRecipient =
      process.env.CONTACT_NOTIFY_EMAIL?.trim() ||
      process.env.SMTP_EMAIL?.trim() ||
      smtpEmail;

    // 1. Gửi email thông báo nội bộ cho Admin
    const mailOptions = {
      from: `"TQ ACADEMY Thông Báo" <${smtpEmail}>`,
      to: adminNotifyRecipient,
      subject: `[TQ ACADEMY] Liên hệ mới: ${safeSubject} — Từ ${name}`,
      html: buildTqAcademyEmailHtml({
        badge: 'LIÊN HỆ MỚI',
        title: `Liên hệ mới: ${safeSubject}`,
        preheader: `Yêu cầu hỗ trợ mới từ ${name} (${email})`,
        paragraphs: [
          `Họ và tên: <strong>${escapeHtml(name)}</strong>`,
          `Email: <strong>${escapeHtml(email)}</strong>`,
          `Số điện thoại: <strong>${escapeHtml(phone || 'Không cung cấp')}</strong>`,
          `Chủ đề: <strong>${escapeHtml(safeSubject)}</strong>`,
        ],
        calloutTitle: 'Nội dung yêu cầu',
        calloutHtml: escapeHtml(message).replace(/\r?\n/g, '<br/>'),
        ctaLabel: 'Mở hộp thư Hỗ trợ Admin',
        ctaUrl: `${getLmsSiteOrigin()}/dashboard/admin/supports`,
        footerNote:
          'Email thông báo nội bộ từ biểu mẫu Liên hệ TQ Academy (no-reply@tqacademy.click).',
      })
    };
    await transporter.sendMail(mailOptions);

    // 2. Gửi email tự động xác nhận cho người liên hệ
    const autoReplyOptions = {
      from: `"TQ ACADEMY Hỗ Trợ" <${smtpEmail}>`,
      to: email,
      subject: `[TQ ACADEMY] Xác nhận đã tiếp nhận yêu cầu hỗ trợ`,
      html: buildTqAcademyEmailHtml({
        badge: 'XÁC NHẬN HỖ TRỢ',
        title: 'Yêu cầu của bạn đã được ghi nhận',
        preheader: `TQ Academy đã tiếp nhận yêu cầu về chủ đề "${safeSubject}".`,
        greeting: `Xin chào <strong>${escapeHtml(name)}</strong>,`,
        paragraphs: [
          `Cảm ơn bạn đã liên hệ với <strong>Trung tâm Đào tạo Thực chiến TQ ACADEMY</strong>. Yêu cầu của bạn về chủ đề <strong>${escapeHtml(safeSubject)}</strong> đã được hệ thống ghi nhận và chuyển tới bộ phận hỗ trợ học vụ.`,
          'Đội ngũ hỗ trợ của TQ Academy sẽ xem xét thông tin và phản hồi lại bạn trong vòng <strong>12–24 giờ làm việc</strong>.',
        ],
        calloutTitle: 'Nội dung bạn đã gửi',
        calloutHtml: escapeHtml(message).replace(/\r?\n/g, '<br/>'),
        ctaLabel: 'Truy cập Cổng Học viên TQ Academy',
        ctaUrl: siteOrigin,
      })
    };
    await transporter.sendMail(autoReplyOptions);

    res.json({ success: true, message: 'Gửi thành công' });
  } catch (err) {
    console.error('Contact error:', err);
    res.status(500).json({ error: 'Lỗi khi gửi email' });
  }
});


// --- ADMIN SUPPORT TICKETS API ---
app.get('/api/admin/support-tickets', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const tickets = await prisma.supportTicket.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(tickets);
  } catch (err) {
    res.status(500).json({ error: 'Database error' });
  }
});

app.put('/api/admin/support-tickets/:id/reply', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const { replyMessage } = req.body;

    const cleanReply = String(replyMessage || '').trim();
    if (!cleanReply) {
      return res.status(400).json({ error: 'Vui lòng nhập nội dung phản hồi' });
    }

    const ticket = await prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) return res.status(404).json({ error: 'Không tìm thấy yêu cầu hỗ trợ' });

    const siteOrigin = getPublicSiteOrigin();
    // Send email to customer
    const replyMailOptions = {
      from: `"TQ ACADEMY Hỗ Trợ" <${smtpEmail}>`,
      to: ticket.email,
      subject: `[TQ ACADEMY] Phản hồi yêu cầu: ${ticket.subject}`,
      html: buildTqAcademyEmailHtml({
        badge: 'PHẢN HỒI HỖ TRỢ',
        title: `Phản hồi yêu cầu: ${ticket.subject}`,
        preheader: `Ban Đào tạo TQ Academy đã phản hồi yêu cầu "${ticket.subject}".`,
        greeting: `Xin chào <strong>${escapeHtml(ticket.name)}</strong>,`,
        paragraphs: [
          'Cảm ơn bạn đã liên hệ với <strong>TQ ACADEMY</strong>. Bộ phận hỗ trợ học vụ xin phản hồi yêu cầu của bạn như sau:',
          ...formatTextParagraphs(cleanReply),
          'Nếu bạn có thêm câu hỏi hoặc cần hỗ trợ tiếp, vui lòng truy cập Cổng học viên hoặc gửi yêu cầu tại trang Liên hệ.',
        ],
        calloutTitle: 'Yêu cầu ban đầu của bạn',
        calloutHtml: escapeHtml(ticket.message).replace(/\r?\n/g, '<br/>'),
        ctaLabel: 'Mở trang Khóa học & Lịch học',
        ctaUrl: `${siteOrigin}/academy`,
      })
    };
    await transporter.sendMail(replyMailOptions);

    // Update DB status
    const updatedTicket = await prisma.supportTicket.update({
      where: { id },
      data: { status: 'resolved', replyMessage: cleanReply }
    });

    res.json(updatedTicket);
  } catch (err) {
    console.error('Reply error:', err);
    res.status(500).json({ error: 'Lỗi khi gửi email phản hồi' });
  }
});

app.delete('/api/admin/support-tickets/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    await prisma.supportTicket.delete({ where: { id: String(req.params.id) } });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Database error' });
  }
});


import cron from 'node-cron';

app.post('/api/admin/send-email', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { email, to, subject, message, badge, ctaLabel, ctaUrl } = req.body;
    const recipient = String(email || to || '').trim();
    const cleanSubject = String(subject || '').trim();
    const cleanMessage = String(message || '').trim();
    if (!recipient || !cleanSubject || !cleanMessage) {
      return res.status(400).json({ error: 'Missing fields' });
    }

    const cleanBadge =
      typeof badge === 'string' && badge.trim()
        ? badge.trim().slice(0, 60)
        : 'THÔNG BÁO HỌC VỤ';
    const siteOrigin = getPublicSiteOrigin();
    const cleanCtaLabel =
      typeof ctaLabel === 'string' && ctaLabel.trim()
        ? ctaLabel.trim().slice(0, 80)
        : 'Truy cập Cổng Học viên TQ Academy';
    const cleanCtaUrl =
      typeof ctaUrl === 'string' && /^https?:\/\//i.test(ctaUrl.trim())
        ? ctaUrl.trim()
        : siteOrigin;

    const mailOptions = {
      from: `"TQ ACADEMY" <${smtpEmail}>`,
      to: recipient,
      subject: cleanSubject,
      html: buildTqAcademyEmailHtml({
        badge: cleanBadge,
        title: cleanSubject,
        preheader: cleanSubject,
        paragraphs: formatTextParagraphs(cleanMessage),
        ctaLabel: cleanCtaLabel,
        ctaUrl: cleanCtaUrl,
      })
    };

    const result = await transporter.sendMail(mailOptions);
    res.json({
      success: true,
      id:
        (result as { id?: string; messageId?: string } | null)?.id ||
        (result as { id?: string; messageId?: string } | null)?.messageId,
    });
  } catch (err) {
    console.error('Send email error:', err);
    res.status(500).json({ error: 'Failed to send email' });
  }
});


app.post('/api/chat', chatLimiter, async (req: Request, res: Response): Promise<any> => {
  try {
    const { message, history } = req.body;
    
    // Authenticate user manually from Bearer or Cookie tq_session
    const token = extractSessionToken(req);
    let user: any = null;
    if (token) {
      try {
        // Token chờ xác thực email / 2FA không phải phiên đăng nhập.
        const decoded = jwt.verify(token, JWT_SECRET);
        if (isSessionTokenClaims(decoded)) {
          user = await prisma.user.findUnique({ where: { id: decoded.id } });
        }
      } catch (err) {}
    }

    if (!user) {
      return res.json({ reply: 'Vui lòng đăng nhập vào tài khoản của bạn trên website để sử dụng tính năng Chat nhé!' });
    }

    // Check ChatSession
    let session = await (prisma as any).chatSession.findUnique({ where: { userId: user.id } });
    if (!session) {
      session = await (prisma as any).chatSession.create({
        data: { userId: user.id, status: 'AI_MODE' }
      });
    }

    // Save User message
    const savedUserMsg = await (prisma as any).chatMessage.create({
      data: { sessionId: session.id, senderRole: 'USER', content: message }
    });

    const io = (global as any).io;
    // Emit to admin if live chat
    if (session.status === 'LIVE_CHAT') {
      if (io) {
        io.to('admin_room').emit('new_chat_message', {
          sessionId: session.id,
          senderRole: 'USER',
          content: message,
          userName: user.name,
          createdAt: savedUserMsg.createdAt
        });
      }
      sendTelegramNotification(`<b>[💬 TIN NHẮN MỚI (LIVE CHAT)]</b>\n👤 Khách hàng: ${user.name}\n💬 Nội dung: ${message}`);
      return res.json({ reply: null }); // Don't return an AI reply
    }

    // --- AI_MODE logic ---
    const groqSetting = await (prisma as any).setting.findUnique({ where: { key: 'groq_api_key' } });
    const apiKey = groqSetting?.value || process.env.GROQ_API_KEY;
    
    if (!apiKey) {
      return res.json({ reply: 'Hệ thống AI chưa được cấu hình API Key.' });
    }

    const groq = new Groq({ apiKey: apiKey });

    const tools = [
      {
        type: "function",
        function: {
          name: "create_support_ticket",
          description: "Gửi yêu cầu hỗ trợ (support ticket) tới admin. Gọi hàm này khi người dùng muốn báo lỗi, gửi phản hồi, yêu cầu trợ giúp.",
          parameters: {
            type: "object",
            properties: {
              subject: {
                type: "string",
                description: 'Chủ đề hỗ trợ. Chỉ được chọn 1 trong 4: "Hỗ trợ kỹ thuật", "Tư vấn khóa học", "Thanh toán & Hóa đơn", "Khác".',
              },
              message: {
                type: "string",
                description: "Nội dung chi tiết của yêu cầu hỗ trợ từ người dùng.",
              }
            },
            required: ["subject", "message"],
          },
        }
      }
    ];

    const systemInstruction = `Bạn là Oanh - Trợ lý AI của TQ Academy, nền tảng bán khóa học và học trực tuyến. Nhiệm vụ của bạn: 1. Trả lời các câu hỏi của khách hàng một cách thân thiện, RẤT NGẮN GỌN, đi thẳng vào vấn đề và tuyệt đối KHÔNG nói lan man. 2. NẾU khách hàng muốn chuyển đến trang nào đó, hãy trả lời và chèn thêm cú pháp: [REDIRECT:/duong-dan] vào cuối. Dưới đây là danh sách đường dẫn (ưu tiên chèn theo bảng này): \n${AI_URL_CONTEXT}\n 3. CHỈ GỌI TOOL 'create_support_ticket' KHI VÀ CHỈ KHI khách hàng ĐÒI GẶP ADMIN, HOẶC YÊU CẦU 'GỬI ĐƠN HỖ TRỢ', HOẶC CÓ LỖI GHI DANH/LỖI THANH TOÁN HỌC PHÍ MÀ BẠN KHÔNG THỂ GIẢI QUYẾT. Khi gọi tool này, BẠN HÃY TỰ ĐỘNG SUY LUẬN CHỦ ĐỀ VÀ NỘI DUNG TỪ TIN NHẮN CỦA KHÁCH. ĐỐI VỚI PHẦN NỘI DUNG (MESSAGE), HÃY TÓM TẮT LẠI YÊU CẦU BẰNG TIẾNG VIỆT CHUẨN MỰC VÀ TỰ ĐỘNG SỬA CÁC LỖI CHÍNH TẢ CỦA KHÁCH NẾU CÓ (ví dụ khách gõ "gặp admn" thì sửa thành "gặp admin"). TUYỆT ĐỐI KHÔNG HỎI LẠI KHÁCH HÀNG KIỂU "Chủ đề hỗ trợ là gì?". Tuyệt đối KHÔNG tự ý gọi tool tạo đơn hỗ trợ nếu khách chỉ đang hỏi thông thường hoặc nhờ dẫn link. 4. TUYỆT ĐỐI KHÔNG TRẢ LỜI CÁC CÂU HỎI NGOÀI LUỒNG (ví dụ: 1+1 bằng mấy, em ăn cơm chưa, đau bụng quá, v.v...). Hãy lịch sự từ chối và yêu cầu khách hàng chỉ hỏi về khóa học và việc học trên hệ thống.`;

    const messages = [
      { role: 'system', content: systemInstruction },
      ...(history || []).map((m: any) => ({
        role: m.role === 'model' ? 'assistant' : 'user',
        content: m.text
      })),
      { role: 'user', content: message }
    ];

    const response = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages: messages as any,
      tools: tools as any,
      tool_choice: "auto",
    });

    const responseMessage = response.choices[0]?.message;
    let replyText = responseMessage?.content || '';

    if (responseMessage?.tool_calls) {
      for (const toolCall of responseMessage.tool_calls) {
        if (toolCall.function.name === 'create_support_ticket') {
          const args = JSON.parse(toolCall.function.arguments);
          const subject = args.subject;
          const content = args.message;
          
          await prisma.supportTicket.create({
            data: { 
              name: user.name, 
              email: user.email, 
              phone: user.phone || '', 
              subject: subject || 'Khác', 
              message: content 
            }
          });

          sendTelegramNotification(`<b>[YÊU CẦU HỖ TRỢ TỪ AI]</b>\n👤 Tên: ${user.name}\n📧 Email: ${user.email}\n📞 Phone: ${user.phone || 'N/A'}\n📌 Chủ đề: ${subject || 'Khác'}\n📝 Nội dung:\n${content}\n🕒 Thời gian: ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`);
          
          messages.push(responseMessage as any);
          messages.push({
            tool_call_id: toolCall.id,
            role: "tool",
            name: "create_support_ticket",
            content: "Thành công",
          } as any);

          const followUp = await groq.chat.completions.create({
            model: 'llama-3.3-70b-versatile',
            messages: messages as any,
          });
          replyText = followUp.choices[0]?.message?.content || 'Đã gửi yêu cầu hỗ trợ thành công tới hệ thống admin!';
        }
      }
    }

    // Save AI response
    await (prisma as any).chatMessage.create({
      data: { sessionId: session.id, senderRole: 'AI', content: replyText }
    });

    return res.json({ reply: replyText });
  } catch (err: any) {
    console.error('Chat AI Error:', err);
    return res.json({ reply: 'Rất xin lỗi, đường truyền AI đang gặp sự cố. Vui lòng thử lại sau.' });
  }
});


// --- LIVE CHAT APIs ---
app.get('/api/chat/history', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = res.locals.userId;
    let session = await (prisma as any).chatSession.findUnique({
      where: { userId }
    });
    if (!session) {
      session = await (prisma as any).chatSession.create({
        data: { userId, status: 'AI_MODE' }
      });
      return res.json({ history: [], status: session.status });
    }
    const history = await (prisma as any).chatMessage.findMany({
      where: { sessionId: session.id },
      orderBy: { createdAt: 'asc' }
    });
    res.json({ history, status: session.status });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server' });
  }
});

app.post('/api/chat/request-live-chat', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = res.locals.userId;
    const { message } = req.body || {};
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(404).json({ error: 'User not found' });
    
    let session = await (prisma as any).chatSession.findUnique({ where: { userId } });
    if (!session) {
      session = await (prisma as any).chatSession.create({ data: { userId, status: 'PENDING_LIVE_CHAT' } });
    } else {
      session = await (prisma as any).chatSession.update({
        where: { id: session.id },
        data: { status: 'PENDING_LIVE_CHAT' }
      });
    }

    // Gửi Telegram
    let msgStr = `<b>[YÊU CẦU HỖ TRỢ TRỰC TIẾP]</b>\n👤 Khách hàng: ${user.name}\n📧 Email: ${user.email}\n🕒 Thời gian: ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`;
    if (message) {
      msgStr += `\n📝 Nội dung: ${message}`;
    }
    msgStr += `\n⚠️ Cần hỗ trợ viên ngay!`;
    sendTelegramNotification(msgStr);

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server' });
  }
});

app.post('/api/chat/end-session', authenticateToken, async (req: Request, res: Response) => {
  try {
    const userId = res.locals.userId;
    const session = await (prisma as any).chatSession.findUnique({ where: { userId } });
    if (!session || session.status === 'AI_MODE') {
      return res.json({ success: true });
    }

    const updatedSession = await (prisma as any).chatSession.update({
      where: { id: session.id },
      data: { status: 'AI_MODE', technicianId: null },
      include: { user: { select: { id: true, name: true, email: true } } }
    });

    const io = (global as any).io;
    if (io) {
      io.to('admin_room').emit('chat_session_updated', updatedSession);
      io.to(userRoom(userId)).emit('chat_status_changed_' + userId, { status: 'AI_MODE' });
    }

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server' });
  }
});

app.get('/api/admin/chat-sessions', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const sessions = await (prisma as any).chatSession.findMany({
      include: {
        user: { select: { id: true, name: true, email: true } },
        technician: { select: { id: true, name: true } }
      },
      orderBy: { updatedAt: 'desc' }
    });
    res.json(sessions);
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server' });
  }
});

app.get('/api/admin/chat-sessions/:id/messages', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const messages = await (prisma as any).chatMessage.findMany({
      where: { sessionId: req.params.id },
      orderBy: { createdAt: 'asc' }
    });
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server' });
  }
});

app.post('/api/admin/chat-sessions/:id/join', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const technicianId = res.locals.userId;
    const session = await (prisma as any).chatSession.update({
      where: { id: String(req.params.id) },
      data: { technicianId, status: 'LIVE_CHAT' },
      include: {
        user: { select: { id: true, name: true, email: true } },
        technician: { select: { id: true, name: true } }
      }
    });

    const io = (global as any).io;
    if (io) {
      io.to('admin_room').emit('chat_session_updated', session);
      io.to(userRoom(session.userId)).emit('chat_status_changed_' + session.userId, { status: 'LIVE_CHAT', technicianName: session.technician?.name });
    }

    res.json({ success: true, session });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server' });
  }
});

app.post('/api/admin/chat-sessions/:id/message', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const technicianId = res.locals.userId;
    const { content } = req.body;
    const tech = await prisma.user.findUnique({ where: { id: technicianId } });

    const msg = await (prisma as any).chatMessage.create({
      data: {
        sessionId: req.params.id,
        senderRole: 'TECHNICIAN',
        content
      }
    });

    const session = await (prisma as any).chatSession.update({
      where: { id: String(req.params.id) },
      data: { updatedAt: new Date() }
    });

    const payload = { ...msg, technicianName: tech?.name };

    const io = (global as any).io;
    if (io) {
      io.to('admin_room').emit('new_admin_message', payload);
      io.to(userRoom(session.userId)).emit('receive_message_' + session.userId, payload);
    }

    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server' });
  }
});

app.post('/api/admin/chat-sessions/:id/end', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const sessionCheck = await (prisma as any).chatSession.findUnique({ where: { id: String(req.params.id) } });
    if (!sessionCheck) {
      return res.status(404).json({ error: 'Không tìm thấy phiên chat.' });
    }

    const session = await (prisma as any).chatSession.update({
      where: { id: String(req.params.id) },
      data: { status: 'AI_MODE', technicianId: null },
      include: { user: { select: { id: true, name: true, email: true } } }
    });

    const io = (global as any).io;
    if (io) {
      io.to('admin_room').emit('chat_session_updated', session);
      io.to(userRoom(session.userId)).emit('chat_status_changed_' + session.userId, { status: 'AI_MODE' });
    }

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server' });
  }
});

if (!process.env.VERCEL) {
  initTelegramBot();
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Server running on 0.0.0.0:${PORT}`)
  });
}

// --- ENROLLMENTS APIs ---
app.post('/api/enrollments/request', authenticateToken, (_req, res) => {
  res.status(403).json(orderRequired);
});

app.get('/api/enrollments', authenticateToken, (req, res, next) => {
  if (req.query.all === 'true') return requireAdminOrInstructor(req, res, next);
  next();
}, async (req: Request, res: Response) => {
  try {
    const userId = res.locals.userId;
    const role = res.locals.userRole;
    if (req.query.all === 'true') {
      const pagination = parsePagination(req.query);
      const q = getQueryString(req.query.q);
      const courseId = getQueryString(req.query.courseId);
      const filteredUserId = getQueryString(req.query.userId);
      const sort = parseSort(req.query.sort ?? req.query.sortBy, req.query.order, ['createdAt', 'updatedAt', 'totalAmount', 'totalImportAmount'] as const, 'createdAt');
      const scope = role === 'INSTRUCTOR' ? await instructorScope(userId) : null;
      const where: Prisma.EnrollmentWhereInput = { accessStatus: 'ACTIVE' };
      if (scope) {
        const rows = await prisma.enrollment.findMany({
          where: { courseId: { in: [...scope.courseIds] }, accessStatus: 'ACTIVE' },
          select: { id: true, courseId: true, registeredScheduleId: true, registeredScheduleIds: true },
        });
        where.id = { in: rows.filter(scope.sees).map((row) => row.id) };
      }
      if (q) {
        const search = searchContains(q);
        where.OR = [
          { user: { name: search } },
          { user: { email: search } },
          { course: { title: search } },
        ];
      }
      if (courseId && courseId !== 'ALL') where.courseId = courseId;
      if (filteredUserId && filteredUserId !== 'ALL') where.userId = filteredUserId;

      const findArgs = {
        where,
        include: {
          course: { include: { schedules: true } },
          user: { select: { id: true, name: true, email: true, studentCode: true } },
          sessionCompletions: verifiedSessionCompletions,
        },
        orderBy: { [sort.field]: sort.direction },
        ...(pagination.enabled ? { skip: pagination.skip, take: pagination.take } : {}),
      } satisfies Prisma.EnrollmentFindManyArgs;
      const [all, total] = pagination.enabled
        ? await Promise.all([
            prisma.enrollment.findMany(findArgs),
            prisma.enrollment.count({ where }),
          ])
        : [await prisma.enrollment.findMany(findArgs), 0] as const;
      const mapped = all.map(({ sessionCompletions, ...e }) => {
        const completed = readEnrollmentArray(e.completedCurriculumIndexes);
        return {
          ...e,
          course: scope ? { ...e.course, schedules: e.course.schedules.filter((schedule) => scope.taught.has(schedule.id)) } : e.course,
          completedCurriculumIndexes: completed,
          legacySelfCheckedIndexes: completed,
          registeredSchedules: readEnrollmentArray(e.registeredScheduleIds),
          history: readEnrollmentArray(e.history),
          userName: e.user?.name,
          userEmail: e.user?.email,
          studentCode: e.user?.studentCode ?? null,
          courseTitle: e.course?.title,
          courseCurriculum: readEnrollmentArray(e.course.curriculum),
          ...verifiedProgress(sessionCompletions, e.course, enrollmentProgressSchedule(e, e.course.schedules)),
        };
      });
      res.json(pagination.enabled ? pageResponse(mapped, pagination, total) : mapped);
    } else {
      const userEnrolls = await prisma.enrollment.findMany({
        where: { userId, accessStatus: 'ACTIVE' },
        include: {
          course: { include: { schedules: true } },
          user: { select: { studentCode: true } },
          sessionCompletions: verifiedSessionCompletions,
        },
        orderBy: { createdAt: 'desc' }
      });
      const mappedUserEnrolls = userEnrolls.map(({ user, sessionCompletions, ...e }) => {
        const assigned = new Set(parseScheduleIds(e));
        const completed = readEnrollmentArray(e.completedCurriculumIndexes);
        return {
          ...e,
          studentCode: user.studentCode,
          course: {
            ...withoutInternalCourseFields(e.course),
            schedules: e.course.schedules.filter((schedule) => schedule.isPublished)
              .map((schedule) => studentScheduleView(schedule, assigned)),
          },
          completedCurriculumIndexes: completed,
          legacySelfCheckedIndexes: completed,
          registeredSchedules: readEnrollmentArray(e.registeredScheduleIds),
          history: readEnrollmentArray(e.history),
          ...verifiedProgress(sessionCompletions, e.course, enrollmentProgressSchedule(e, e.course.schedules)),
        };
      });
      res.json(mappedUserEnrolls);
    }
  } catch (err) {
    res.status(500).json({ error: 'Lỗi' });
  }
});

app.post('/api/admin/enrollments', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
    try {
      const { email, courseId } = req.body;
      const user = await prisma.user.findUnique({ where: { email } });
      if (!user) return res.status(404).json({ error: 'Không tìm thấy user với email này' });
      if (!canReceiveCourseGrant(user.role)) {
        return res.status(403).json({ error: 'Chỉ có thể ghi danh tài khoản học viên vào khóa học.' });
      }

      const course = await (prisma as any).course.findUnique({ where: { id: courseId } });
      if (!course) return res.status(404).json({ error: 'Không tìm thấy khóa học' });

      const existing = await (prisma as any).enrollment.findUnique({
        where: { courseId_userId: { courseId, userId: user.id } }
      });
      if (existing && existing.accessStatus !== 'REVOKED') return res.status(400).json({ error: 'Học viên này đã được thêm vào khóa học rồi' });

      const { enrollment, studentCode } = await prisma.$transaction(async (tx) => {
        const profile = await ensureStudentProfile(tx, user.id);
        let created;
        if (existing) {
          // Cấp lại khóa đã thu hồi: kích hoạt lại đúng bản ghi cũ, toàn bộ tiến độ/điểm/bài thi hiện lại nguyên vẹn.
          await reactivateEnrollment(tx, existing);
          created = await tx.enrollment.findUniqueOrThrow({
            where: { id: existing.id },
            include: { course: true, user: { select: { id: true, name: true, email: true } } },
          });
        } else {
          created = await tx.enrollment.create({
            data: {
              courseId,
              userId: user.id,
              completedCurriculumIndexes: '[]',
              totalAmount: 0
            },
            include: { course: true, user: { select: { id: true, name: true, email: true } } }
          });
        }
        await promoteGuestAfterGrant(tx, user.id);
        const refreshed = await tx.studentProfile.findUnique({ where: { userId: user.id }, select: { studentCode: true } });
        return { enrollment: created, studentCode: refreshed?.studentCode ?? profile.studentCode };
      });
      invalidateAdminStatsCache();
      academicStudentsCache.clear();
      publicCoursesCache.clear();
      
      res.json({
        ...enrollment,
        studentCode,
        userName: enrollment.user?.name,
        userEmail: enrollment.user?.email,
        courseTitle: enrollment.course?.title,
        courseCurriculum: enrollment.course?.curriculum ? JSON.parse(enrollment.course.curriculum) : [],
        completedCurriculumIndexes: readEnrollmentArray(enrollment.completedCurriculumIndexes)
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Lỗi server' });
    }
  });

  app.delete('/api/admin/enrollments/all', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
    try {
      if (req.body?.confirm !== 'CLEAR_ALL_ENROLLMENTS') {
        return res.status(400).json({ error: 'Thiếu xác nhận xóa toàn bộ ghi danh.' });
      }
      const result = await prisma.$transaction(async (tx) => {
        // Thu hồi mềm: giữ nguyên lịch sử học tập, StudentProfile và chứng từ mua hàng.
        const activeUsers = await tx.enrollment.findMany({ where: { accessStatus: 'ACTIVE' }, select: { userId: true }, distinct: ['userId'] });
        let revokedCount = 0;
        for (const { userId } of activeUsers) {
          const r = await revokeUserCourseAccess(tx, userId, 'ADMIN_CLEAR_ALL', res.locals.userId as string);
          revokedCount += r.revokedEnrollments;
        }
        const demoted = await tx.user.updateMany({
          where: { role: { notIn: ['ADMIN', 'INSTRUCTOR'] } },
          data: { role: 'GUEST', studentCode: null },
        });
        return { deletedCount: revokedCount, revokedCount, demotedStudentsCount: demoted.count };
      });
      invalidateAdminStatsCache();
      academicStudentsCache.clear();
      publicCoursesCache.clear();
      res.json({ success: true, ...result });
    } catch (err) {
      console.error('Clear all enrollments error:', err);
      res.status(500).json({ error: 'Không thể gỡ toàn bộ ghi danh lúc này.' });
    }
  });

  app.delete('/api/admin/enrollments/user/:userId', authenticateToken, requireAdmin, async (req: Request, res: Response) => {
    try {
      const userId = String(req.params.userId);
      const result = await prisma.$transaction(async (tx) => {
        const target = await tx.user.findUnique({ where: { id: userId }, select: { role: true } });
        const revoked = await revokeUserCourseAccess(tx, userId, 'ADMIN_REMOVED_ALL_ENROLLMENTS', res.locals.userId as string);
        let demotedToGuest = false;
        if (target && effectiveRole(target.role) !== 'ADMIN' && effectiveRole(target.role) !== 'INSTRUCTOR') {
          await tx.user.update({ where: { id: userId }, data: { role: 'GUEST', studentCode: null } });
          demotedToGuest = true;
        }
        return { deletedCount: revoked.revokedEnrollments, revokedCount: revoked.revokedEnrollments, demotedToGuest };
      });
      invalidateAdminStatsCache();
      academicStudentsCache.clear();
      publicCoursesCache.clear();
      res.json({ success: true, ...result });
    } catch (err) {
      console.error('Clear user enrollments error:', err);
      res.status(500).json({ error: 'Không thể gỡ ghi danh của học viên này.' });
    }
  });

  app.delete('/api/admin/enrollments/:courseId/:userId', authenticateToken, requireAdminOrInstructor, async (req: Request, res: Response) => {
  try {
    const courseId = String(req.params.courseId);
    const userId = String(req.params.userId);
    if (res.locals.userRole === 'INSTRUCTOR') {
      const ownedCourse = await prisma.course.findFirst({
        where: { id: courseId, instructorId: res.locals.userId },
        select: { id: true },
      });
      const scope = await instructorScope(res.locals.userId);
      const target = await prisma.enrollment.findUnique({ where: { courseId_userId: { courseId, userId } } });
      if (!ownedCourse || (target && parseScheduleIds(target).some((id) => scope.foreign.has(id)))) {
        return res.status(403).json({ error: 'Không có quyền xóa học viên khỏi khóa học này' });
      }
    }
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.enrollment.findUnique({
        where: { courseId_userId: { courseId, userId } },
        select: { id: true, accessStatus: true },
      });
      if (existing && existing.accessStatus === 'ACTIVE') {
        await revokeUserCourseAccess(tx, userId, 'ADMIN_REMOVED_ENROLLMENT', res.locals.userId as string, courseId);
      }
      const remainingEnrollments = await tx.enrollment.count({ where: { userId, accessStatus: 'ACTIVE' } });
      let demotedToGuest = false;
      if (remainingEnrollments === 0) {
        const target = await tx.user.findUnique({ where: { id: userId }, select: { role: true } });
        if (target && effectiveRole(target.role) !== 'ADMIN' && effectiveRole(target.role) !== 'INSTRUCTOR') {
          await tx.user.update({ where: { id: userId }, data: { role: 'GUEST', studentCode: null } });
          demotedToGuest = true;
        }
      }
      return { remainingEnrollments, demotedToGuest };
    });
    invalidateAdminStatsCache();
    academicStudentsCache.clear();
    publicCoursesCache.clear();
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi' });
  }
});

// --- ĐẶT MUA KHÓA HỌC (bảng Order, platform = 'COURSE') ---
const COURSE_ORDER_PLATFORM = 'COURSE';
const COURSE_ORDER_STATUSES = new Set(['pending', 'completed', 'cancelled']);
const ORDER_NOT_PENDING = { code: 'ORDER_NOT_PENDING', error: 'Đơn đặt mua đã được xử lý.' };
const ALREADY_ENROLLED = { code: 'ALREADY_ENROLLED', error: 'Học viên đã được ghi danh khóa học này.' };
type CourseOrderRow = Prisma.OrderGetPayload<object>;

function courseOrderData(order: { customData: string | null }): Record<string, any> {
  try {
    const data = JSON.parse(order.customData || '{}');
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

// Chỉ trả các trường được liệt kê: đơn đặt mua không bao giờ chứa link họp.
function courseOrderView(order: CourseOrderRow) {
  const data = courseOrderData(order);
  return {
    id: order.id,
    courseId: order.target,
    courseTitle: order.service,
    deliveryMode: data.deliveryMode ?? null,
    scheduleId: data.scheduleId ?? null,
    scheduleName: data.scheduleName ?? null,
    note: data.note ?? '',
    status: order.status,
    unitPrice: order.unitPrice,
    totalNum: order.totalNum,
    total: order.total,
    approvedAt: data.approvedAt ?? null,
    rejectedAt: data.rejectedAt ?? null,
    rejectReason: data.rejectReason ?? null,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

async function findPendingCourseOrder(tx: Prisma.TransactionClient, id: string) {
  const order = await tx.order.findFirst({ where: { id, platform: COURSE_ORDER_PLATFORM } });
  if (!order) throw new AcademicHttpError(404, 'Không tìm thấy đơn đặt mua.');
  if (order.status !== 'pending') throw new AcademicHttpError(409, ORDER_NOT_PENDING.error, { code: ORDER_NOT_PENDING.code });
  return order;
}

// Chuyển trạng thái chỉ khi đơn còn pending, để hủy / duyệt / từ chối đồng thời không đè nhau.
async function closeCourseOrder(
  tx: Prisma.TransactionClient, order: CourseOrderRow, status: 'completed' | 'cancelled', extra: Record<string, unknown>,
) {
  const changed = await tx.order.updateMany({
    where: { id: order.id, status: 'pending' },
    data: { status, customData: JSON.stringify({ ...courseOrderData(order), ...extra }) },
  });
  if (!changed.count) throw new AcademicHttpError(409, ORDER_NOT_PENDING.error, { code: ORDER_NOT_PENDING.code });
  return tx.order.findUniqueOrThrow({ where: { id: order.id } });
}

// Cấp quyền cho một đơn pending. Gọi trong scheduleTransaction; webhook thanh toán sau này dùng lại được.
async function approveCourseOrderInTx(tx: Prisma.TransactionClient, orderId: string, approvedBy: string) {
  const order = await findPendingCourseOrder(tx, orderId);
  const data = courseOrderData(order);
  const student = await tx.user.findUnique({ where: { id: order.userId }, select: { email: true, role: true } });
  if (!student || !isEnrollmentStudentRole(student.role)) {
    throw new AcademicHttpError(403, 'Chỉ có thể ghi danh tài khoản học viên vào khóa học.');
  }
  const course = await tx.course.findUnique({ where: { id: order.target } });
  if (!course) throw new AcademicHttpError(404, 'Khóa học của đơn này không còn tồn tại.');
  const existing = await tx.enrollment.findUnique({
    where: { courseId_userId: { courseId: course.id, userId: order.userId } },
  });
  if (existing && existing.accessStatus !== 'REVOKED') throw new AcademicHttpError(409, ALREADY_ENROLLED.error, { code: ALREADY_ENROLLED.code });

  const approvedAt = new Date();
  const approveAction = 'Duyệt đơn đặt mua ' + order.id + (data.note ? '. Ghi chú: ' + data.note : '.');
  const enrollment = existing
    ? await reactivateEnrollment(tx, existing, { totalAmount: order.totalNum })
    : await tx.enrollment.create({
      data: {
        courseId: course.id,
        userId: order.userId,
        completedCurriculumIndexes: '[]',
        registeredScheduleId: null,
        registeredScheduleIds: '[]',
        totalAmount: order.totalNum,
        history: JSON.stringify([{
          time: approvedAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }),
          action: approveAction,
        }]),
      },
    });
  await promoteGuestAfterGrant(tx, order.userId);
  const students = parseInt(course.students, 10);
  await tx.course.update({ where: { id: course.id }, data: { students: String((Number.isNaN(students) ? 0 : students) + 1) } });
  await tx.notification.create({
    data: {
      type: ENROLLMENT_NOTIFICATION_TYPE,
      title: 'Đơn đặt mua khóa học đã được duyệt',
      content: course.title + (course.deliveryMode === 'SELF_PACED'
        ? ' · Bạn đã có thể vào học.' : ' · Bạn đã có thể vào học. Trung tâm sẽ sắp xếp lớp và báo lịch cho bạn.'),
      recipients: { create: { userId: order.userId } },
    },
  });
  const approved = await closeCourseOrder(tx, order, 'completed', { approvedBy, approvedAt: approvedAt.toISOString() });
  return { order: approved, enrollment, course, email: student.email };
}

app.post('/api/course-orders', authenticateToken, requireStudentEnrollment, async (req, res) => {
  try {
    // Học viên không tự chọn ca: scheduleId từ client bị bỏ qua.
    const { courseId, note } = req.body ?? {};
    if (typeof courseId !== 'string' || !courseId.trim()) return res.status(400).json({ error: 'Vui lòng chọn khóa học.' });
    if (note !== undefined && note !== null && (typeof note !== 'string' || note.trim().length > 1000)) {
      return res.status(400).json({ error: 'Ghi chú phải là văn bản tối đa 1.000 ký tự.' });
    }
    const userId: string = res.locals.userId;

    const result = await scheduleTransaction(async (tx) => {
      const course = await tx.course.findUnique({ where: { id: courseId.trim() } });
      if (!course || course.status !== 'active') throw new AcademicHttpError(404, 'Không tìm thấy khóa học.');
      const enrolled = await tx.enrollment.findUnique({ where: { courseId_userId: { courseId: course.id, userId } } });
      if (enrolled && enrolled.accessStatus !== 'REVOKED') throw new AcademicHttpError(409, 'Bạn đã ghi danh khóa học này rồi.', { code: ALREADY_ENROLLED.code });
      const pending = await tx.order.findFirst({
        where: { userId, platform: COURSE_ORDER_PLATFORM, target: course.id, status: 'pending' },
      });
      if (pending) {
        throw new AcademicHttpError(409, 'Bạn đã có đơn đang chờ duyệt cho khóa học này.',
          { code: 'ORDER_PENDING', order: courseOrderView(pending) });
      }
      // Giá luôn lấy từ server; mọi giá client gửi đều bị bỏ qua.
      const price = effectiveCoursePrice(course);
      const order = await tx.order.create({
        data: {
          id: 'ORD-C-' + crypto.randomUUID(),
          userId,
          platform: COURSE_ORDER_PLATFORM,
          service: course.title,
          target: course.id,
          status: 'pending',
          total: price.toLocaleString('vi-VN') + ' ₫',
          totalNum: price,
          unitPrice: price,
          quantity: 1,
          customData: JSON.stringify({
            kind: 'COURSE_PURCHASE', courseId: course.id, courseTitle: course.title, deliveryMode: course.deliveryMode,
            scheduleId: null, scheduleName: null, note: academicText(note),
            approvedBy: null, approvedAt: null, rejectedBy: null, rejectedAt: null, rejectReason: null,
          }),
        },
      });
      return { order, student: await tx.user.findUnique({ where: { id: userId }, select: { name: true, email: true } }) };
    });

    sendTelegramNotification(`<b>[ĐẶT MUA KHÓA HỌC]</b>\n👤 Học viên: ${result.student?.name} (${result.student?.email})\n📘 Khóa học: ${result.order.service}\n💰 Số tiền: ${result.order.total}\n🧾 Mã đơn: ${result.order.id}`);
    res.status(201).json({ success: true, order: courseOrderView(result.order) });
  } catch (err) {
    if (err instanceof AcademicHttpError) return academicError(res, err);
    console.error('POST /api/course-orders error:', err);
    res.status(500).json({ error: 'Không thể tạo đơn đặt mua.' });
  }
});

app.get('/api/course-orders/mine', authenticateToken, async (_req, res) => {
  try {
    const orders = await prisma.order.findMany({
      where: { userId: res.locals.userId, platform: COURSE_ORDER_PLATFORM },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    // Đơn cũ chưa lưu hình thức học thì lấy theo khóa hiện tại.
    const modes = new Map((await prisma.course.findMany({
      where: { id: { in: orders.map((order) => order.target) } }, select: { id: true, deliveryMode: true },
    })).map((course) => [course.id, course.deliveryMode]));
    res.set('Cache-Control', 'private, no-store');
    res.json(orders.map((order) => {
      const view = courseOrderView(order);
      return { ...view, deliveryMode: view.deliveryMode ?? modes.get(order.target) ?? null };
    }));
  } catch (err) {
    console.error('GET /api/course-orders/mine error:', err);
    res.status(500).json({ error: 'Không thể tải đơn đặt mua.' });
  }
});

app.post('/api/course-orders/:id/cancel', authenticateToken, async (req, res) => {
  try {
    const id = String(req.params.id);
    const order = await scheduleTransaction(async (tx) => {
      // Đơn của người khác trả 404 như đơn không tồn tại.
      const owned = await tx.order.findFirst({ where: { id, userId: res.locals.userId, platform: COURSE_ORDER_PLATFORM } });
      if (!owned) throw new AcademicHttpError(404, 'Không tìm thấy đơn đặt mua.');
      return closeCourseOrder(tx, owned, 'cancelled', {});
    });
    res.json({ success: true, order: courseOrderView(order) });
  } catch (err) {
    if (err instanceof AcademicHttpError) return academicError(res, err);
    console.error('POST /api/course-orders/:id/cancel error:', err);
    res.status(500).json({ error: 'Không thể hủy đơn đặt mua.' });
  }
});

app.get('/api/admin/course-orders', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const status = getQueryString(req.query.status);
    if (status && status !== 'ALL' && !COURSE_ORDER_STATUSES.has(status)) {
      return res.status(400).json({ error: 'Trạng thái đơn không hợp lệ.' });
    }
    const pagination = parsePagination(req.query);
    const where: Prisma.OrderWhereInput = { platform: COURSE_ORDER_PLATFORM, ...(status && status !== 'ALL' ? { status } : {}) };
    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...(pagination.enabled ? { skip: pagination.skip, take: pagination.take } : {}),
      }),
      pagination.enabled ? prisma.order.count({ where }) : 0,
    ]);
    const courses = await prisma.course.findMany({
      where: { id: { in: orders.map((order) => order.target) } },
      select: {
        id: true, title: true, deliveryMode: true, status: true,
        schedules: { select: { id: true, name: true, code: true, days: true, time: true, status: true, maxStudents: true } },
      },
    });
    const items = orders.map(({ user, ...order }) => {
      const data = courseOrderData(order);
      const found = courses.find((course) => course.id === order.target);
      return {
        ...courseOrderView(order),
        approvedBy: data.approvedBy ?? null,
        rejectedBy: data.rejectedBy ?? null,
        user,
        course: found ? { id: found.id, title: found.title, deliveryMode: found.deliveryMode, status: found.status } : null,
        schedule: found?.schedules.find((schedule) => schedule.id === data.scheduleId) ?? null,
      };
    });
    res.set('Cache-Control', 'private, no-store');
    res.json(pagination.enabled ? pageResponse(items, pagination, total) : items);
  } catch (err) {
    console.error('GET /api/admin/course-orders error:', err);
    res.status(500).json({ error: 'Không thể tải đơn đặt mua.' });
  }
});

app.post('/api/admin/course-orders/:id/approve', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    // retryUnique: nếu quyền được cấp đồng thời ở nơi khác, lần thử lại trả 409 thay vì 500.
    const { order, enrollment, course, email } = await scheduleTransaction(
      (tx) => approveCourseOrderInTx(tx, id, res.locals.userId), true);
    invalidateAdminStatsCache();
    academicStudentsCache.clear();
    notificationsCache.clear();
    publicCoursesCache.clear();
    await recordActivityLog({
      actorId: res.locals.userId,
      action: 'COURSE_ORDER_APPROVED',
      entityType: 'Order',
      entityId: order.id,
      metadata: { courseId: course.id, userId: order.userId },
      ipAddress: req.ip,
    });

    if (isSmtpConfigured()) {
      try {
        await sendAcademicEmail({
          toEmail: email,
          subject: '[TQ ACADEMY] Đơn đặt mua khóa học đã được duyệt',
          html: buildAcademicEmailHtml(
            'Đơn đặt mua đã được duyệt',
            ['Bạn đã được cấp quyền học khóa <strong>' + escapeHtml(course.title) + '</strong>.'],
            'Mở khóa học của tôi',
            getLmsSiteOrigin() + '/dashboard/my-courses'
          ),
          type: ENROLLMENT_NOTIFICATION_TYPE,
          courseId: course.id,
        });
      } catch {
        console.error('Không thể hoàn tất email duyệt đơn khóa học.');
      }
    }
    res.json({ success: true, order: courseOrderView(order), enrollment });
  } catch (err) {
    if (err instanceof AcademicHttpError) return academicError(res, err);
    console.error('POST /api/admin/course-orders/:id/approve error:', err);
    res.status(500).json({ error: 'Không thể duyệt đơn đặt mua.' });
  }
});

app.post('/api/admin/course-orders/:id/reject', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const reason = req.body?.reason;
    if (reason !== undefined && reason !== null && (typeof reason !== 'string' || reason.trim().length > 500)) {
      return res.status(400).json({ error: 'Lý do từ chối phải là văn bản tối đa 500 ký tự.' });
    }
    const rejectReason = academicText(reason);
    const order = await scheduleTransaction(async (tx) => {
      const pending = await findPendingCourseOrder(tx, id);
      const rejected = await closeCourseOrder(tx, pending, 'cancelled', {
        rejectedBy: res.locals.userId, rejectedAt: new Date().toISOString(), rejectReason,
      });
      await tx.notification.create({
        data: {
          type: ENROLLMENT_NOTIFICATION_TYPE,
          title: 'Đơn đặt mua khóa học bị từ chối',
          content: pending.service + (rejectReason ? ' · Lý do: ' + rejectReason : ''),
          recipients: { create: { userId: pending.userId } },
        },
      });
      return rejected;
    });
    notificationsCache.clear();
    await recordActivityLog({
      actorId: res.locals.userId,
      action: 'COURSE_ORDER_REJECTED',
      entityType: 'Order',
      entityId: order.id,
      metadata: { rejectReason },
      ipAddress: req.ip,
    });
    res.json({ success: true, order: courseOrderView(order) });
  } catch (err) {
    if (err instanceof AcademicHttpError) return academicError(res, err);
    console.error('POST /api/admin/course-orders/:id/reject error:', err);
    res.status(500).json({ error: 'Không thể từ chối đơn đặt mua.' });
  }
});

// ============================================================================
// GIỎ HÀNG SERVER, CHECKOUT ĐƠN KHÓA HỌC & THANH TOÁN PAYOS (BƯỚC 3)
// ============================================================================

const generatePayosOrderCode = () => {
  // Số nguyên dương <= 2_147_483_647 (tương thích INTEGER 32-bit trên PostgreSQL & payOS).
  const base = Math.floor(Date.now() / 1000) % 1_000_000;
  const rand = crypto.randomInt(100, 999);
  return base * 1000 + rand;
};

async function nextUniqueOrderCode(tx: Prisma.TransactionClient): Promise<number> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = generatePayosOrderCode();
    const exists = await tx.courseOrder.findUnique({ where: { orderCode: candidate }, select: { id: true } });
    if (!exists) return candidate;
  }
  return crypto.randomInt(100_000_000, 2_000_000_000);
}

const checkoutOrderInclude = {
  items: true,
  payments: {
    select: {
      id: true,
      provider: true,
      providerTxnId: true,
      amountVnd: true,
      status: true,
      paidAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' as const },
  },
} satisfies Prisma.CourseOrderInclude;

const attachOrderPaymentMeta = <
  T extends { paymentMethod: string; orderCode: number; totalVnd: number; qrCode?: string | null; paymentLinkId?: string | null }
>(order: T, sepayCfg: SepayConfig) => ({
  ...order,
  sepayPayment: order.paymentMethod === 'SEPAY' ? getPublicSepayPaymentInfo(order, sepayCfg) : null,
});

app.get('/api/cart', authenticateToken, requireStudentEnrollment, async (_req, res) => {
  try {
    const userId = res.locals.userId as string;
    const [cartRows, enrollments] = await Promise.all([
      prisma.cartItem.findMany({
        where: { userId },
        include: { course: true },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.enrollment.findMany({ where: { userId, accessStatus: 'ACTIVE' }, select: { courseId: true } }),
    ]);
    const enrolledIds = new Set(enrollments.map((e) => e.courseId));
    const items = cartRows
      .filter((row) => row.course.status === 'active')
      .map((row) => {
        const effectivePriceVnd = Math.max(0, Math.round(effectiveCoursePrice(row.course)));
        return {
          id: row.id,
          courseId: row.courseId,
          courseTitle: row.course.title,
          thumbnail: row.course.thumbnail,
          instructor: row.course.instructor,
          deliveryMode: row.course.deliveryMode,
          originalPriceVnd: Math.max(0, Math.round(row.course.originalPrice)),
          effectivePriceVnd,
          scheduleId: null,
          scheduleName: null,
          alreadyEnrolled: enrolledIds.has(row.courseId),
          openSchedules: [],
        };
      });
    const subtotalVnd = items
      .filter((item) => !item.alreadyEnrolled)
      .reduce((sum, item) => sum + item.effectivePriceVnd, 0);
    const sepayCfg = await loadEffectiveSepayConfig();
    const sepayEnabled = isSepayConfigReady(sepayCfg);
    const payosEnabled = isPayosConfigured();
    res.json({
      items,
      subtotalVnd,
      payosEnabled,
      sepayEnabled,
      activePaymentProvider: sepayEnabled ? 'SEPAY' : payosEnabled ? 'PAYOS' : 'MANUAL',
    });
  } catch (error) {
    academicError(res, error);
  }
});

app.post('/api/cart/items', authenticateToken, requireStudentEnrollment, async (req, res) => {
  try {
    const userId = res.locals.userId as string;
    const courseId = academicText(req.body?.courseId);
    if (!courseId) return res.status(400).json({ error: 'Vui lòng chọn khóa học.' });

    const saved = await scheduleTransaction(async (tx) => {
      const course = await tx.course.findUnique({ where: { id: courseId } });
      if (!course || course.status !== 'active') throw new AcademicHttpError(404, 'Không tìm thấy khóa học.');
      const enrolled = await tx.enrollment.findUnique({ where: { courseId_userId: { courseId, userId } } });
      if (enrolled && enrolled.accessStatus !== 'REVOKED') throw new AcademicHttpError(409, 'Bạn đã ghi danh khóa học này rồi.', { code: ALREADY_ENROLLED.code });
      return tx.cartItem.upsert({
        where: { userId_courseId: { userId, courseId } },
        create: { userId, courseId, scheduleId: null },
        update: { scheduleId: null },
      });
    });
    res.status(201).json({ success: true, item: saved });
  } catch (error) {
    academicError(res, error);
  }
});

app.delete('/api/cart/items/:courseId', authenticateToken, requireStudentEnrollment, async (req, res) => {
  try {
    const userId = res.locals.userId as string;
    const courseId = String(req.params.courseId);
    await prisma.cartItem.deleteMany({ where: { userId, courseId } });
    res.json({ success: true });
  } catch (error) {
    academicError(res, error);
  }
});

// Cấp quyền nguyên tử + chống lặp cho CourseOrder (dùng chung cho Webhook payOS và Admin đối soát).
async function fulfillCourseOrderInTx(
  tx: Prisma.TransactionClient,
  input: {
    orderId: string;
    provider: string;
    providerTxnId: string;
    amountVnd: number;
    rawPayload: string;
    actorNote: string;
    retryGrant?: boolean; // Admin đối soát lại đơn NEEDS_REVIEW đã ghi nhận tiền nhưng chưa cấp quyền.
  }
) {
  const existingPayment = await tx.payment.findUnique({
    where: { provider_providerTxnId: { provider: input.provider, providerTxnId: input.providerTxnId } },
  });
  const order = await tx.courseOrder.findUnique({
    where: { id: input.orderId },
    include: { items: true },
  });
  if (!order) throw new AcademicHttpError(404, 'Không tìm thấy đơn khóa học.');

  const retrying = Boolean(input.retryGrant) && order.status === 'NEEDS_REVIEW';
  const paidBefore = retrying
    ? await tx.payment.findFirst({ where: { orderId: order.id, status: 'SUCCEEDED' } })
    : null;
  if (order.status === 'PAID' || (existingPayment && !(paidBefore && existingPayment.orderId === order.id))) {
    const current = await tx.courseOrder.findUniqueOrThrow({ where: { id: order.id }, include: checkoutOrderInclude });
    return { order: current, duplicate: true, needsReview: current.status === 'NEEDS_REVIEW' };
  }

  const paidAt = paidBefore?.paidAt ?? new Date();
  if (!paidBefore && input.amountVnd < order.totalVnd) {
    await tx.payment.create({
      data: {
        orderId: order.id,
        provider: input.provider,
        providerTxnId: input.providerTxnId,
        amountVnd: input.amountVnd,
        status: 'FAILED',
        rawPayload: input.rawPayload.slice(0, 8000),
        paidAt,
      },
    });
    const flagged = await tx.courseOrder.update({
      where: { id: order.id },
      data: { status: 'NEEDS_REVIEW' },
      include: checkoutOrderInclude,
    });
    return { order: flagged, duplicate: false, needsReview: true };
  }

  if (!paidBefore) {
    await tx.payment.create({
      data: {
        orderId: order.id,
        provider: input.provider,
        providerTxnId: input.providerTxnId,
        amountVnd: input.amountVnd,
        status: 'SUCCEEDED',
        rawPayload: input.rawPayload.slice(0, 8000),
        paidAt,
      },
    });
  }

  // Đã nhận tiền nhưng không cấp được quyền: giữ NEEDS_REVIEW để đối soát.
  const buyer = await tx.user.findUnique({ where: { id: order.userId }, select: { role: true } });
  const courseCount = await tx.course.count({ where: { id: { in: order.items.map((i) => i.courseId) } } });
  if (!buyer || !isEnrollmentStudentRole(buyer.role) || courseCount !== order.items.length) {
    const flagged = await tx.courseOrder.update({
      where: { id: order.id },
      data: { status: 'NEEDS_REVIEW', paidAt },
      include: checkoutOrderInclude,
    });
    return { order: flagged, duplicate: false, needsReview: true };
  }

  for (const item of order.items) {
    const existingEnr = await tx.enrollment.findUnique({
      where: { courseId_userId: { courseId: item.courseId, userId: order.userId } },
    });
    if (existingEnr) {
      if (existingEnr.accessStatus === 'REVOKED') {
        // Mua lại khóa đã bị thu hồi: kích hoạt lại đúng bản ghi cũ để tiến độ và điểm hiện lại.
        await reactivateEnrollment(tx, existingEnr, { totalAmount: item.unitPriceVnd });
      }
      await tx.courseOrderItem.update({ where: { id: item.id }, data: { enrollmentId: existingEnr.id } });
      continue;
    }

    const enrollment = await tx.enrollment.create({
      data: {
        courseId: item.courseId,
        userId: order.userId,
        completedCurriculumIndexes: '[]',
        registeredScheduleId: null,
        registeredScheduleIds: '[]',
        totalAmount: item.unitPriceVnd,
        history: JSON.stringify([{
          time: paidAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }),
          action: `${input.actorNote} (đơn #${order.orderCode})`,
        }]),
      },
    });
    await tx.courseOrderItem.update({ where: { id: item.id }, data: { enrollmentId: enrollment.id } });

    const course = await tx.course.findUnique({ where: { id: item.courseId }, select: { students: true } });
    if (course) {
      const n = parseInt(course.students, 10);
      await tx.course.update({
        where: { id: item.courseId },
        data: { students: String((Number.isNaN(n) ? 0 : n) + 1) },
      });
    }
  }
  await promoteGuestAfterGrant(tx, order.userId);

  if (order.voucherCode && order.discountVnd > 0) {
    const voucher = await tx.voucher.findUnique({ where: { code: order.voucherCode } });
    if (voucher) {
      const redeemed = await tx.voucherRedemption.findUnique({ where: { orderId: order.id } });
      if (!redeemed) {
        await tx.voucherRedemption.create({
          data: { voucherId: voucher.id, userId: order.userId, orderId: order.id, discountVnd: order.discountVnd },
        });
        await tx.voucher.update({ where: { id: voucher.id }, data: { usedCount: { increment: 1 } } });
      }
    }
  }

  const finalOrder = await tx.courseOrder.update({
    where: { id: order.id },
    data: { status: 'PAID', paidAt },
    include: checkoutOrderInclude,
  });

  await tx.notification.create({
    data: {
      type: ENROLLMENT_NOTIFICATION_TYPE,
      title: 'Thanh toán thành công · Đã cấp quyền học',
      content: `Đơn #${order.orderCode} (${order.items.map((i) => i.courseTitle).join(', ')}) đã kích hoạt quyền học.`
        + (order.items.some((i) => i.deliveryMode !== 'SELF_PACED') ? ' Trung tâm sẽ sắp xếp lớp và báo lịch cho bạn.' : ''),
      recipients: { create: { userId: order.userId } },
    },
  });

  return { order: finalOrder, duplicate: false, needsReview: false };
}

// Lỗi khi cấp quyền (giao dịch đã rollback): gắn cờ để học vụ đối soát, webhook gửi lại vẫn cấp được.
async function flagCourseOrderForReview(orderId: string) {
  await prisma.courseOrder.updateMany({ where: { id: orderId, status: 'PENDING' }, data: { status: 'NEEDS_REVIEW' } })
    .catch((error) => console.error('Không thể gắn cờ đối soát đơn khóa học:', error));
  invalidateAdminStatsCache();
}

app.post('/api/checkout', authenticateToken, requireStudentEnrollment, async (req, res) => {
  try {
    const userId = res.locals.userId as string;
    const rawHeaderKey = req.headers['idempotency-key'];
    const idempotencyKey = academicText(typeof rawHeaderKey === 'string' ? rawHeaderKey : req.body?.idempotencyKey) || null;
    if (idempotencyKey && idempotencyKey.length > 120) {
      return res.status(400).json({ error: 'Idempotency-Key không hợp lệ.' });
    }

    const sepayCfg = await loadEffectiveSepayConfig();
    const sepayReady = isSepayConfigReady(sepayCfg);

    if (idempotencyKey) {
      const replay = await prisma.courseOrder.findUnique({
        where: { idempotencyKey },
        include: checkoutOrderInclude,
      });
      if (replay) {
        if (replay.userId !== userId) return res.status(409).json({ error: 'Khóa chống lặp đã được sử dụng.' });
        return res.status(200).json({ success: true, replayed: true, order: attachOrderPaymentMeta(replay, sepayCfg) });
      }
    }

    const voucherCode = academicText(req.body?.voucherCode).toUpperCase() || null;
    const note = academicText(req.body?.note);
    if (note.length > 1000) return res.status(400).json({ error: 'Ghi chú tối đa 1.000 ký tự.' });
    const siteOrigin = getPublicSiteOrigin();
    const rawReturnUrl = academicText(req.body?.returnUrl);
    const rawCancelUrl = academicText(req.body?.cancelUrl);

    const created = await scheduleTransaction(async (tx) => {
      const requestedItems: { courseId: string }[] = []; // Không nhận ca học từ client.
      if (Array.isArray(req.body?.items) && req.body.items.length > 0) {
        const seen = new Set<string>();
        for (const raw of req.body.items) {
          const cid = academicText(raw?.courseId);
          if (!cid || seen.has(cid)) continue;
          seen.add(cid);
          requestedItems.push({ courseId: cid });
        }
      } else {
        const cartItems = await tx.cartItem.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
        for (const ci of cartItems) requestedItems.push({ courseId: ci.courseId });
      }
      if (requestedItems.length === 0) {
        throw new AcademicHttpError(400, 'Giỏ hàng đang trống. Vui lòng chọn ít nhất một khóa học.');
      }

      const resolvedItems: {
        courseId: string;
        scheduleId: null;
        courseTitle: string;
        scheduleName: null;
        deliveryMode: string;
        unitPriceVnd: number;
      }[] = [];

      for (const reqItem of requestedItems) {
        const course = await tx.course.findUnique({ where: { id: reqItem.courseId } });
        if (!course || course.status !== 'active') {
          throw new AcademicHttpError(404, 'Một khóa học trong giỏ không còn tồn tại hoặc đã đóng.');
        }
        const enrolled = await tx.enrollment.findUnique({ where: { courseId_userId: { courseId: course.id, userId } } });
        if (enrolled && enrolled.accessStatus !== 'REVOKED') {
          throw new AcademicHttpError(409, `Bạn đã ghi danh khóa học "${course.title}" rồi.`, { code: ALREADY_ENROLLED.code });
        }
        resolvedItems.push({
          courseId: course.id,
          scheduleId: null,
          courseTitle: course.title,
          scheduleName: null,
          deliveryMode: course.deliveryMode,
          unitPriceVnd: Math.max(0, Math.round(effectiveCoursePrice(course))),
        });
      }

      const subtotalVnd = resolvedItems.reduce((sum, item) => sum + item.unitPriceVnd, 0);
      let discountVnd = 0;
      let appliedVoucherCode: string | null = null;
      if (voucherCode) {
        const voucher = await tx.voucher.findUnique({ where: { code: voucherCode } });
        const checked = evaluateVoucher(voucher, subtotalVnd, 'COURSES', resolvedItems[0]?.courseId);
        if ('error' in checked) throw new AcademicHttpError(400, checked.error);
        discountVnd = Math.min(subtotalVnd, Math.max(0, Math.round(checked.discountAmount)));
        appliedVoucherCode = voucher!.code;
      }
      const totalVnd = Math.max(0, subtotalVnd - discountVnd);
      const orderCode = await nextUniqueOrderCode(tx);
      const requestedProvider = academicText(req.body?.paymentMethod).toUpperCase();
      const paymentMethod =
        totalVnd <= 0
          ? 'MANUAL'
          : requestedProvider === 'PAYOS' && isPayosConfigured()
            ? 'PAYOS'
            : sepayReady
              ? 'SEPAY'
              : isPayosConfigured()
                ? 'PAYOS'
                : 'MANUAL';

      const order = await tx.courseOrder.create({
        data: {
          orderCode,
          userId,
          status: 'PENDING',
          paymentMethod,
          subtotalVnd,
          discountVnd,
          totalVnd,
          voucherCode: appliedVoucherCode,
          idempotencyKey,
          note,
          items: { create: resolvedItems },
        },
        include: checkoutOrderInclude,
      });

      await tx.cartItem.deleteMany({
        where: { userId, courseId: { in: resolvedItems.map((i) => i.courseId) } },
      });

      const student = await tx.user.findUnique({ where: { id: userId }, select: { name: true, email: true } });
      return { order, student };
    });

    let order = created.order;
    if (order.paymentMethod === 'SEPAY' && order.totalVnd > 0) {
      const transferContent = buildSepayTransferContent(order.orderCode, sepayCfg);
      const qrUrl = buildSepayQrUrl(
        {
          amountVnd: order.totalVnd,
          orderCode: order.orderCode,
          description: transferContent,
        },
        sepayCfg
      );
      order = await prisma.courseOrder.update({
        where: { id: order.id },
        data: { checkoutUrl: null, qrCode: qrUrl, paymentLinkId: transferContent },
        include: checkoutOrderInclude,
      });
    } else if (order.paymentMethod === 'PAYOS' && order.totalVnd > 0) {
      const defaultReturn = new URL('/checkout/result', siteOrigin);
      defaultReturn.searchParams.set('orderId', order.id);
      const defaultCancel = new URL('/checkout/result', siteOrigin);
      defaultCancel.searchParams.set('orderId', order.id);
      defaultCancel.searchParams.set('cancelled', '1');
      const returnUrl = normalizeHttpUrl(rawReturnUrl) || defaultReturn.toString();
      const cancelUrl = normalizeHttpUrl(rawCancelUrl) || defaultCancel.toString();
      try {
        const link = await createPayosPaymentLink({
          orderCode: order.orderCode,
          amount: order.totalVnd,
          description: `TQ${order.orderCode}`,
          returnUrl,
          cancelUrl,
          buyerName: created.student?.name,
          buyerEmail: created.student?.email,
          items: order.items.map((item) => ({ name: item.courseTitle.slice(0, 80), quantity: 1, price: item.unitPriceVnd })),
        });
        order = await prisma.courseOrder.update({
          where: { id: order.id },
          data: { checkoutUrl: link.checkoutUrl, qrCode: link.qrCode, paymentLinkId: link.paymentLinkId },
          include: checkoutOrderInclude,
        });
      } catch (payErr: any) {
        console.error('payOS createPaymentLink failed:', payErr?.message || payErr);
        order = await prisma.courseOrder.update({
          where: { id: order.id },
          data: { paymentMethod: 'MANUAL' },
          include: checkoutOrderInclude,
        });
        return res.status(502).json({
          error: 'Không tạo được liên kết thanh toán payOS. Đơn đã được lưu để thử lại hoặc hỗ trợ duyệt.',
          order: attachOrderPaymentMeta(order, sepayCfg),
        });
      }
    }

    res.status(201).json({ success: true, order: attachOrderPaymentMeta(order, sepayCfg) });
  } catch (error) {
    academicError(res, error);
  }
});

app.get('/api/checkout/orders/mine', authenticateToken, async (_req, res) => {
  try {
    const [orders, sepayCfg] = await Promise.all([
      prisma.courseOrder.findMany({
        where: { userId: res.locals.userId },
        include: checkoutOrderInclude,
        orderBy: { createdAt: 'desc' },
      }),
      loadEffectiveSepayConfig(),
    ]);
    res.json(orders.map((order) => attachOrderPaymentMeta(order, sepayCfg)));
  } catch (error) {
    academicError(res, error);
  }
});

app.get('/api/checkout/orders/:id', authenticateToken, async (req, res) => {
  try {
    const id = String(req.params.id);
    const [dbUser, order, sepayCfg] = await Promise.all([
      prisma.user.findUnique({ where: { id: res.locals.userId }, select: { role: true } }),
      prisma.courseOrder.findUnique({ where: { id }, include: checkoutOrderInclude }),
      loadEffectiveSepayConfig(),
    ]);
    if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    if (order.userId !== res.locals.userId && dbUser?.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Bạn không có quyền xem đơn hàng này.' });
    }
    res.json(attachOrderPaymentMeta(order, sepayCfg));
  } catch (error) {
    academicError(res, error);
  }
});

app.post('/api/checkout/orders/:id/cancel', authenticateToken, async (req, res) => {
  try {
    const id = String(req.params.id);
    const dbUser = await prisma.user.findUnique({ where: { id: res.locals.userId }, select: { role: true } });
    const order = await prisma.courseOrder.findUnique({ where: { id } });
    if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    if (order.userId !== res.locals.userId && dbUser?.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Bạn không có quyền hủy đơn hàng này.' });
    }
    if (order.status !== 'PENDING') {
      return res.status(409).json({ error: 'Chỉ có thể hủy đơn đang chờ thanh toán.', code: 'ORDER_NOT_PENDING' });
    }
    const updated = await prisma.courseOrder.update({
      where: { id },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
      include: checkoutOrderInclude,
    });
    res.json({ success: true, order: updated });
  } catch (error) {
    academicError(res, error);
  }
});

// Webhook SePay: xác thực header `Authorization: Apikey <KEY>`, chống lặp theo (SEPAY, providerTxnId), cấp quyền nguyên tử.
app.post('/api/webhooks/sepay', async (req, res) => {
  try {
    const sepayCfg = await loadEffectiveSepayConfig();
    if (!isSepayConfigReady(sepayCfg)) {
      return res.status(503).json({ success: false, error: 'Thanh toán SePay chưa được cấu hình.' });
    }
    if (!verifySepayWebhookAuth(req.headers.authorization, sepayCfg.webhookApiKey)) {
      return res.status(401).json({ success: false, error: 'API Key webhook SePay không hợp lệ.', code: 'INVALID_API_KEY' });
    }
    const parsed = parseSepayWebhookPayload(req.body, sepayCfg);
    if (parsed.ignored || !parsed.orderCode) {
      return res.json({ success: true, received: true, ignored: true, reason: parsed.reason || 'IGNORED' });
    }

    const existingOrder = await prisma.courseOrder.findUnique({
      where: { orderCode: parsed.orderCode },
      select: { id: true },
    });
    if (!existingOrder) {
      return res.json({ success: true, received: true, ignored: true, reason: 'ORDER_NOT_FOUND' });
    }

    const result = await scheduleTransaction((tx) =>
      fulfillCourseOrderInTx(tx, {
        orderId: existingOrder.id,
        provider: 'SEPAY',
        providerTxnId: parsed.providerTxnId,
        amountVnd: parsed.amountVnd,
        rawPayload: JSON.stringify(req.body ?? {}),
        actorNote: 'Thanh toán tự động qua SePay',
      }), true).catch(async (error) => {
        await flagCourseOrderForReview(existingOrder.id);
        throw error;
      });

    invalidateAdminStatsCache();
    academicStudentsCache.clear();
    notificationsCache.clear();
    res.json({
      success: true,
      received: true,
      duplicate: result.duplicate,
      status: result.order.status,
      orderId: result.order.id,
    });
  } catch (error) {
    academicError(res, error);
  }
});

// Webhook payOS: xác minh chữ ký HMAC-SHA256, chống lặp theo (provider, providerTxnId), cấp quyền nguyên tử.
app.post('/api/webhooks/payos', async (req, res) => {
  try {
    if (!isPayosConfigured()) {
      return res.status(503).json({ error: 'Thanh toán payOS chưa được cấu hình.' });
    }
    const data = req.body?.data;
    const signature = req.body?.signature;
    if (!verifyPayosSignature(data, signature)) {
      return res.status(401).json({ error: 'Chữ ký webhook payOS không hợp lệ.', code: 'INVALID_SIGNATURE' });
    }
    const code = String((data as Record<string, unknown>).code ?? '');
    if (code !== '00') {
      return res.json({ received: true, ignored: true, code });
    }
    const orderCode = Number((data as Record<string, unknown>).orderCode);
    const amountVnd = Math.round(Number((data as Record<string, unknown>).amount ?? 0));
    const providerTxnId = String(
      (data as Record<string, unknown>).reference ||
      (data as Record<string, unknown>).paymentLinkId ||
      `PAYOS-${orderCode}`
    );
    if (!Number.isInteger(orderCode) || orderCode <= 0) {
      return res.json({ received: true, ignored: true });
    }
    const existingOrder = await prisma.courseOrder.findUnique({ where: { orderCode }, select: { id: true } });
    if (!existingOrder) {
      return res.json({ received: true, ignored: true, reason: 'ORDER_NOT_FOUND' });
    }

    const result = await scheduleTransaction((tx) =>
      fulfillCourseOrderInTx(tx, {
        orderId: existingOrder.id,
        provider: 'PAYOS',
        providerTxnId,
        amountVnd,
        rawPayload: JSON.stringify(req.body ?? {}),
        actorNote: 'Thanh toán tự động qua payOS',
      }), true).catch(async (error) => {
        await flagCourseOrderForReview(existingOrder.id);
        throw error;
      });

    invalidateAdminStatsCache();
    academicStudentsCache.clear();
    notificationsCache.clear();
    res.json({
      received: true,
      duplicate: result.duplicate,
      status: result.order.status,
      orderId: result.order.id,
    });
  } catch (error) {
    academicError(res, error);
  }
});

app.get('/api/admin/payments/sepay-status', authenticateToken, requireAdmin, async (_req, res) => {
  const sepayCfg = await loadEffectiveSepayConfig();
  res.json(getAdminSepayStatus(sepayCfg));
});

app.put('/api/admin/payments/sepay-config', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const bankCode = academicText(req.body?.bankCode).slice(0, 40);
    const accountNumber = academicText(req.body?.accountNumber).replace(/\s+/g, '').slice(0, 32);
    const accountName = academicText(req.body?.accountName).slice(0, 100);
    const orderPrefix = normalizeSepayPrefix(req.body?.orderPrefix || 'TQ');
    const rawTemplate = academicText(req.body?.qrTemplate).toLowerCase();
    const allowedTemplates = new Set(['', 'compact', 'qronly', 'standee']);
    const qrTemplate = allowedTemplates.has(rawTemplate) ? rawTemplate : 'compact';

    if (bankCode && !/^[A-Za-z0-9._\-\s]{2,40}$/.test(bankCode)) {
      return res.status(400).json({ error: 'Mã / tên ngân hàng không hợp lệ.' });
    }
    if (accountNumber && !/^[A-Za-z0-9]{4,32}$/.test(accountNumber)) {
      return res.status(400).json({ error: 'Số tài khoản ngân hàng chỉ gồm chữ hoặc số (4–32 ký tự).' });
    }

    const updates: Array<[string, string]> = [
      [SEPAY_SETTING_KEYS.bankCode, bankCode],
      [SEPAY_SETTING_KEYS.accountNumber, accountNumber],
      [SEPAY_SETTING_KEYS.accountName, accountName],
      [SEPAY_SETTING_KEYS.orderPrefix, orderPrefix],
      [SEPAY_SETTING_KEYS.qrTemplate, qrTemplate],
    ];

    const newWebhookKey = typeof req.body?.webhookApiKey === 'string' ? req.body.webhookApiKey.trim() : '';
    if (req.body?.clearWebhookApiKey === true) {
      updates.push([SEPAY_SETTING_KEYS.webhookApiKey, '']);
    } else if (newWebhookKey) {
      if (newWebhookKey.length < 8 || newWebhookKey.length > 256) {
        return res.status(400).json({ error: 'Webhook API Key SePay cần từ 8 đến 256 ký tự.' });
      }
      updates.push([SEPAY_SETTING_KEYS.webhookApiKey, newWebhookKey]);
    }

    const newApiToken = typeof req.body?.apiToken === 'string' ? req.body.apiToken.trim() : '';
    if (req.body?.clearApiToken === true) {
      updates.push([SEPAY_SETTING_KEYS.apiToken, '']);
    } else if (newApiToken) {
      if (newApiToken.length < 8 || newApiToken.length > 512) {
        return res.status(400).json({ error: 'SePay API Token cần từ 8 đến 512 ký tự.' });
      }
      updates.push([SEPAY_SETTING_KEYS.apiToken, newApiToken]);
    }

    await scheduleTransaction(async (tx) => {
      for (const [key, value] of updates) {
        await tx.setting.upsert({
          where: { key },
          update: { value },
          create: { key, value },
        });
      }
    });

    invalidateSepayConfigCache();
    const resolved = await loadEffectiveSepayConfig();
    const status = getAdminSepayStatus(resolved);
    await recordActivityLog({
      actorId: res.locals.userId,
      action: 'SEPAY_CONFIG_UPDATED',
      entityType: 'PaymentConfig',
      entityId: 'sepay',
      metadata: {
        bankCode: status.bankCode,
        accountNumberTail: status.accountNumber ? status.accountNumber.slice(-4) : '',
        orderPrefix: status.orderPrefix,
        enabled: status.enabled,
        apiEnabled: status.apiEnabled,
      },
      ipAddress: req.ip,
    });
    res.json({ success: true, status });
  } catch (error) {
    academicError(res, error);
  }
});

app.get('/api/admin/checkout/orders', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const status = getQueryString(req.query.status);
    const where: Prisma.CourseOrderWhereInput = {};
    if (status && status !== 'ALL') where.status = status;
    const [orders, paidAgg] = await Promise.all([
      prisma.courseOrder.findMany({
        where,
        include: {
          ...checkoutOrderInclude,
          user: { select: { id: true, name: true, email: true, studentCode: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.payment.aggregate({
        where: { status: 'SUCCEEDED' },
        _sum: { amountVnd: true },
        _count: true,
      }),
    ]);
    res.json({
      items: orders,
      summary: {
        totalRevenueVnd: paidAgg._sum.amountVnd ?? 0,
        succeededPayments: paidAgg._count,
      },
    });
  } catch (error) {
    academicError(res, error);
  }
});

app.post('/api/admin/checkout/orders/:id/reconcile', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const manualConfirm = Boolean(req.body?.manualConfirm);
    const order = await prisma.courseOrder.findUnique({ where: { id }, include: checkoutOrderInclude });
    if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
    if (order.status === 'PAID') return res.json({ success: true, duplicate: true, order });
    if (order.status === 'CANCELLED') {
      return res.status(409).json({ error: 'Đơn hàng đã bị hủy, không thể đối soát cấp quyền.' });
    }

    let provider = 'MANUAL';
    let providerTxnId = `MANUAL-${order.orderCode}-${res.locals.userId}`;
    let amountVnd = order.totalVnd;
    let rawPayload = JSON.stringify({ reconciledBy: res.locals.userId, manualConfirm: true });

    if (!manualConfirm && order.paymentMethod === 'SEPAY') {
      const sepayCfg = await loadEffectiveSepayConfig();
      if (!isSepayApiConfigReady(sepayCfg)) {
        return res.status(400).json({
          error: 'Chưa cấu hình SePay API Token để đối soát tự động. Hãy nhập API Token trong Cấu hình SePay hoặc chọn đối soát thủ công.',
        });
      }
      const match = await findSepayTransactionForOrder(order.orderCode, sepayCfg);
      if (!match.found) {
        return res.status(409).json({
          error: `Chưa tìm thấy giao dịch khớp mã ${buildSepayTransferContent(order.orderCode, sepayCfg)} trên SePay.`,
        });
      }
      if (match.amountVnd < order.totalVnd) {
        return res.status(409).json({
          error: `Giao dịch trên SePay mới ghi nhận ${match.amountVnd.toLocaleString('vi-VN')}đ, chưa đủ ${order.totalVnd.toLocaleString('vi-VN')}đ.`,
        });
      }
      provider = 'SEPAY';
      providerTxnId = match.providerTxnId;
      amountVnd = match.amountVnd;
      rawPayload = JSON.stringify(match.raw);
    } else if (!manualConfirm && order.paymentMethod === 'PAYOS' && isPayosConfigured()) {
      const statusRes = await getPayosPaymentStatus(order.orderCode);
      if (statusRes.status !== 'PAID') {
        return res.status(409).json({
          error: `Giao dịch trên payOS hiện có trạng thái "${statusRes.status}", chưa thanh toán đủ.`,
          payosStatus: statusRes.status,
        });
      }
      provider = 'PAYOS';
      providerTxnId = statusRes.providerTxnId;
      amountVnd = Math.round(statusRes.amountPaid);
      rawPayload = JSON.stringify(statusRes.raw);
    } else if (!manualConfirm) {
      return res.status(400).json({ error: 'Chưa bật cổng đối soát tự động. Truyền manualConfirm=true để xác nhận đối soát thủ công.' });
    }

    const result = await scheduleTransaction((tx) =>
      fulfillCourseOrderInTx(tx, {
        orderId: order.id,
        provider,
        providerTxnId,
        amountVnd,
        rawPayload,
        actorNote:
          provider === 'SEPAY'
            ? 'Đối soát thanh toán SePay'
            : provider === 'PAYOS'
              ? 'Đối soát thanh toán payOS'
              : 'Admin xác nhận đối soát đơn hàng',
        retryGrant: true,
      }), true).catch(async (error) => {
        await flagCourseOrderForReview(order.id);
        throw error;
      });

    invalidateAdminStatsCache();
    academicStudentsCache.clear();
    notificationsCache.clear();
    await recordActivityLog({
      actorId: res.locals.userId,
      action: 'CHECKOUT_ORDER_RECONCILED',
      entityType: 'CourseOrder',
      entityId: order.id,
      metadata: { orderCode: order.orderCode, provider, amountVnd, manualConfirm, duplicate: result.duplicate },
      ipAddress: req.ip,
    });
    res.json({ success: true, duplicate: result.duplicate, order: result.order });
  } catch (error) {
    academicError(res, error);
  }
});

// Admin Referrals endpoints
app.get('/api/admin/referrals', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const rewards = await prisma.referralReward.findMany({
      include: {
        referrer: { select: { name: true, email: true } },
        referredUser: { select: { name: true, email: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(rewards);
  } catch (err) {
    res.status(500).json({ error: 'Database error' });
  }
});

app.put('/api/admin/referrals/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { status, reason } = req.body;
    const reward = await prisma.referralReward.findUnique({ where: { id: String(req.params.id) } });
    if (!reward) return res.status(404).json({ error: 'Không tìm thấy phần thưởng' });

    // Hoa hồng được chi trả ngoài hệ thống; ở đây chỉ ghi nhận trạng thái duyệt.
    await prisma.referralReward.update({
      where: { id: reward.id },
      data: { status, reason: reason || reward.reason }
    });

    invalidateAdminStatsCache();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi khi cập nhật phần thưởng' });
  }
});

// ==========================================
// ACADEMIC STUDY DOCUMENTS API (TÀI LIỆU HỌC THUẬT)
// ==========================================
const DOCUMENT_FILE_TYPES = new Set(['PDF', 'SLIDE', 'DOC', 'SHEET', 'VIDEO', 'LINK']);
const DOCUMENT_CATEGORIES = new Set([
  'Giáo trình',
  'Slide bài giảng',
  'Bài tập thực hành',
  'Tài liệu tham khảo',
  'Biểu mẫu',
]);
const DOCUMENT_TITLE_MAX_LENGTH = 200;
const DOCUMENT_DESCRIPTION_MAX_LENGTH = 2000;
const DOCUMENT_URL_MAX_LENGTH = 2048;

const normalizeDocumentFileType = (value: unknown): string | null => {
  const normalized = String(value ?? '').trim().toUpperCase();
  return DOCUMENT_FILE_TYPES.has(normalized) ? normalized : null;
};

const normalizeDocumentCategory = (value: unknown): string | null => {
  const normalized = String(value ?? '').trim().replace(/\s+/g, ' ');
  return Array.from(DOCUMENT_CATEGORIES).find(
    (category) => category.toLocaleLowerCase('vi-VN') === normalized.toLocaleLowerCase('vi-VN'),
  ) ?? null;
};

const normalizeHttpUrl = (value: unknown): string | null => {
  const normalized = String(value ?? '').trim();
  if (!/^https?:\/\//i.test(normalized) || normalized.length > DOCUMENT_URL_MAX_LENGTH) return null;

  try {
    const parsed = new URL(normalized);
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) return null;
    return parsed.toString();
  } catch {
    return null;
  }
};

// Tài liệu STUDENT gắn khóa/lớp: chỉ admin, giảng viên phụ trách hoặc học viên đúng khóa/lớp. Tài liệu chung: mọi tài khoản.
// Tài liệu gắn bài học: tài liệu riêng lớp khác không hiện (trừ người quản lý khóa).
function lessonDocumentWhere(
  access: NonNullable<Awaited<ReturnType<typeof resolveCourseLearnerAccess>>>, userId: string,
): Prisma.StudyDocumentWhereInput {
  if (access.canManage) return {};
  const classIds = [
    ...(access.enrollment ? parseScheduleIds(access.enrollment) : []),
    ...access.course.schedules.filter((schedule) => schedule.teacherId === userId).map((schedule) => schedule.id),
  ];
  return { OR: [{ scheduleId: null }, { scheduleId: { in: ['', ...classIds] } }] };
}

async function documentAccess(locals: { userRole?: string; userId?: string }) {
  const { userId } = locals;
  const dbUser = userId ? await prisma.user.findUnique({ where: { id: userId }, select: { role: true } }) : null;
  const userRole = effectiveRole(dbUser?.role);
  const courseIds = new Set<string>();
  const studentScheduleIds = new Set<string>();
  let scope: Awaited<ReturnType<typeof instructorScope>> | null = null;
  if (userId && userRole !== 'ADMIN') {
    const [enrolled, taughtScope] = await Promise.all([
      prisma.enrollment.findMany({ where: { userId, accessStatus: 'ACTIVE' }, select: { courseId: true, registeredScheduleId: true, registeredScheduleIds: true } }),
      userRole === 'INSTRUCTOR' ? instructorScope(userId) : Promise.resolve(null),
    ]);
    scope = taughtScope;
    for (const row of enrolled) {
      courseIds.add(row.courseId);
      for (const sid of parseScheduleIds(row)) studentScheduleIds.add(sid);
    }
    if (scope) {
      for (const id of scope.courseIds) courseIds.add(id);
    }
  }
  return (doc: { accessLevel: string; courseId: string | null; scheduleId?: string | null; lesson?: { courseId: string } | null }) => {
    // Tài liệu riêng của lớp luôn giới hạn theo lớp, kể cả khi để accessLevel PUBLIC.
    if (doc.accessLevel !== 'STUDENT' && !doc.scheduleId) return true;
    if (!userId || !dbUser) return false;
    if (userRole === 'ADMIN') return true;
    const courseId = doc.courseId || doc.lesson?.courseId;
    if (doc.scheduleId) {
      if (studentScheduleIds.has(doc.scheduleId)) return true;
      if (scope) {
        if (scope.taught.has(doc.scheduleId)) return true;
        if (courseId && scope.owned.has(courseId) && !scope.foreign.has(doc.scheduleId)) return true;
      }
      return false;
    }
    return !courseId || courseIds.has(courseId);
  };
}
const documentCourseInclude = {
  lesson: { select: { courseId: true } },
  schedule: { select: { id: true, name: true, code: true } },
};

app.get('/api/documents', optionalAuthenticateToken, async (req, res) => {
  try {
    const isLoggedIn = Boolean(res.locals.userId);
    const isPublicRequest = !isLoggedIn && !req.headers.authorization;
    res.vary('Authorization, Cookie');
    const pagination = parsePagination(req.query);
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const courseId = typeof req.query.courseId === 'string' ? req.query.courseId.trim() : '';
    const scheduleId = typeof req.query.scheduleId === 'string' ? req.query.scheduleId.trim() : '';
    const q = getQueryString(req.query.q);
    const status = getQueryString(req.query.status);
    const accessLevel = getQueryString(req.query.accessLevel);
    const sort = parseSort(req.query.sort ?? req.query.sortBy, req.query.order, ['createdAt', 'updatedAt', 'title', 'downloads', 'category'] as const, 'createdAt');
    const cacheKey = isPublicRequest
      ? JSON.stringify({
          enabled: pagination.enabled,
          page: pagination.page,
          pageSize: pagination.pageSize,
          category: category && category !== 'ALL' ? category : '',
          courseId: courseId && courseId !== 'ALL' ? courseId : '',
          scheduleId: scheduleId && scheduleId !== 'ALL' ? scheduleId : '',
          q,
          status: status && status !== 'ALL' ? status : '',
          accessLevel: accessLevel && accessLevel !== 'ALL' ? accessLevel : '',
          sortField: sort.field,
          sortDirection: sort.direction,
        })
      : '';

    if (isPublicRequest) {
      const cached = publicDocumentsCache.get(cacheKey);
      if (cached.hit) {
        res.setHeader('Cache-Control', PUBLIC_CDN_CACHE_CONTROL);
        return res.json(cached.value);
      }
    }

    const where: any = {};
    if (category && category !== 'ALL') where.category = category;
    if (courseId && courseId !== 'ALL') where.courseId = courseId;
    if (scheduleId && scheduleId !== 'ALL') where.scheduleId = scheduleId;
    if (status && status !== 'ALL') where.status = status;
    if (accessLevel && accessLevel !== 'ALL') where.accessLevel = accessLevel;
    if (q) {
      const search = searchContains(q);
      where.OR = [
        { title: search },
        { description: search },
        { authorName: search },
        { courseTitle: search },
      ];
    }

    const findArgs: any = {
      where,
      include: documentCourseInclude,
      orderBy: { [sort.field]: sort.direction },
      ...(pagination.enabled ? { skip: pagination.skip, take: pagination.take } : {}),
    };
    const [docs, total] = pagination.enabled
      ? await Promise.all([
          (prisma as any).studyDocument.findMany(findArgs),
          (prisma as any).studyDocument.count({ where }),
        ])
      : [await (prisma as any).studyDocument.findMany(findArgs), 0];

    const canRead = await documentAccess(res.locals);
    const items = docs.map(({ lesson, schedule, ...doc }: any) => {
        const locked = !canRead({ ...doc, lesson });
        return {
          ...doc,
          scheduleName: schedule?.name ?? null,
          scheduleCode: schedule?.code ?? null,
          locked,
          fileUrl: locked ? '' : doc.fileUrl,
        };
      });

    const payload = pagination.enabled ? pageResponse(items, pagination, total) : items;
    if (isPublicRequest) {
      publicDocumentsCache.set(cacheKey, payload);
      res.setHeader('Cache-Control', PUBLIC_CDN_CACHE_CONTROL);
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
    }
    res.json(payload);
  } catch (err) {
    console.error('GET /api/documents error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách tài liệu học thuật.' });
  }
});

app.post('/api/documents', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const { title, category, courseId, scheduleId, description, fileUrl, fileType, accessLevel } = req.body;
    const normalizedTitle = String(title ?? '').trim();
    const normalizedDescription = description == null ? '' : String(description).trim();
    const normalizedUrl = normalizeHttpUrl(fileUrl);
    const normalizedFileType = normalizeDocumentFileType(fileType ?? 'PDF');
    const normalizedCategory = normalizeDocumentCategory(category ?? 'Giáo trình');
    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập tiêu đề tài liệu.' });
    }
    if (!fileUrl || !String(fileUrl).trim()) {
      return res.status(400).json({ error: 'Vui lòng nhập đường dẫn tài liệu (PDF, Google Drive, Slide...).' });
    }

    if (normalizedTitle.length > DOCUMENT_TITLE_MAX_LENGTH) {
      return res.status(400).json({ error: `Tiêu đề không được vượt quá ${DOCUMENT_TITLE_MAX_LENGTH} ký tự.` });
    }
    if (normalizedDescription.length > DOCUMENT_DESCRIPTION_MAX_LENGTH) {
      return res.status(400).json({ error: `Mô tả không được vượt quá ${DOCUMENT_DESCRIPTION_MAX_LENGTH} ký tự.` });
    }
    if (!normalizedUrl) {
      return res.status(400).json({ error: 'Đường dẫn tài liệu phải là URL http:// hoặc https:// hợp lệ và không vượt quá 2048 ký tự.' });
    }
    if (!normalizedFileType) {
      return res.status(400).json({ error: 'Định dạng tài liệu không hợp lệ.' });
    }
    if (!normalizedCategory) {
      return res.status(400).json({ error: 'Danh mục tài liệu không hợp lệ.' });
    }
    if (accessLevel !== undefined && accessLevel !== 'PUBLIC' && accessLevel !== 'STUDENT') {
      return res.status(400).json({ error: 'Mức truy cập chỉ có thể là PUBLIC hoặc STUDENT.' });
    }

    const author = await prisma.user.findUnique({
      where: { id: res.locals.userId },
      select: { id: true, name: true, role: true },
    });

    let resolvedCourseId = courseId && String(courseId).trim() ? String(courseId).trim() : null;
    const resolvedScheduleId = scheduleId && String(scheduleId).trim() ? String(scheduleId).trim() : null;
    if (resolvedScheduleId) {
      const targetSchedule = await prisma.schedule.findUnique({
        where: { id: resolvedScheduleId },
        include: { course: { select: { id: true, title: true, instructorId: true } } },
      });
      if (!targetSchedule) {
        return res.status(400).json({ error: 'Lớp học phần không tồn tại.' });
      }
      if (resolvedCourseId && resolvedCourseId !== targetSchedule.courseId) {
        return res.status(400).json({ error: 'Lớp học phần không thuộc khóa học đã chọn.' });
      }
      if (isForeignClass(res.locals, targetSchedule)) {
        return res.status(403).json({ error: 'Bạn chỉ có thể đăng tài liệu cho lớp học mình phụ trách.' });
      }
      resolvedCourseId = targetSchedule.courseId;
    } else if (resolvedCourseId && await isForeignCourseId(res.locals, resolvedCourseId)) {
      return res.status(403).json({ error: 'Bạn chỉ có thể đăng tài liệu cho khóa học mình phụ trách.' });
    }

    let courseTitle: string | null = null;
    if (resolvedCourseId) {
      const course = await prisma.course.findUnique({
        where: { id: resolvedCourseId },
        select: { title: true },
      });
      if (course) courseTitle = course.title;
    }

    const created = await (prisma as any).studyDocument.create({
      data: {
        title: normalizedTitle,
        category: normalizedCategory,
        courseId: resolvedCourseId,
        scheduleId: resolvedScheduleId,
        courseTitle,
        description: normalizedDescription,
        fileUrl: normalizedUrl,
        fileType: normalizedFileType,
        accessLevel: accessLevel === 'STUDENT' ? 'STUDENT' : 'PUBLIC',
        authorId: author?.id || res.locals.userId,
        authorName: author?.name || (author?.role === 'ADMIN' ? 'Phòng Đào tạo' : 'Giảng viên'),
      },
    });

    publicDocumentsCache.clear();
    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/documents error:', err);
    res.status(500).json({ error: 'Không thể đăng tài liệu mới.' });
  }
});

app.put('/api/documents/:id', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const existing = await (prisma as any).studyDocument.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy tài liệu.' });

    if (res.locals.userRole !== 'ADMIN' && existing.authorId !== res.locals.userId) {
      return res.status(403).json({ error: 'Bạn chỉ có thể chỉnh sửa tài liệu do mình đăng.' });
    }

    const { title, category, courseId, scheduleId, description, fileUrl, fileType, accessLevel } = req.body;
    const normalizedTitle = title !== undefined ? String(title ?? '').trim() : existing.title;
    const normalizedDescription = description !== undefined ? String(description ?? '').trim() : existing.description;
    const normalizedUrl = fileUrl !== undefined ? normalizeHttpUrl(fileUrl) : existing.fileUrl;
    const normalizedFileType = fileType !== undefined ? normalizeDocumentFileType(fileType) : existing.fileType;
    const normalizedCategory = category !== undefined ? normalizeDocumentCategory(category) : existing.category;

    if (!normalizedTitle) {
      return res.status(400).json({ error: 'Vui lòng nhập tiêu đề tài liệu.' });
    }
    if (normalizedTitle.length > DOCUMENT_TITLE_MAX_LENGTH) {
      return res.status(400).json({ error: `Tiêu đề không được vượt quá ${DOCUMENT_TITLE_MAX_LENGTH} ký tự.` });
    }
    if (normalizedDescription && String(normalizedDescription).length > DOCUMENT_DESCRIPTION_MAX_LENGTH) {
      return res.status(400).json({ error: `Mô tả không được vượt quá ${DOCUMENT_DESCRIPTION_MAX_LENGTH} ký tự.` });
    }
    if (!normalizedUrl) {
      return res.status(400).json({ error: 'Đường dẫn tài liệu phải là URL http:// hoặc https:// hợp lệ và không vượt quá 2048 ký tự.' });
    }
    if (!normalizedFileType) {
      return res.status(400).json({ error: 'Định dạng tài liệu không hợp lệ.' });
    }
    if (!normalizedCategory) {
      return res.status(400).json({ error: 'Danh mục tài liệu không hợp lệ.' });
    }
    if (accessLevel !== undefined && accessLevel !== 'PUBLIC' && accessLevel !== 'STUDENT') {
      return res.status(400).json({ error: 'Mức truy cập chỉ có thể là PUBLIC hoặc STUDENT.' });
    }

    let nextCourseId: string | null = courseId !== undefined ? (String(courseId || '').trim() || null) : existing.courseId;
    const nextScheduleId: string | null = scheduleId !== undefined
      ? (String(scheduleId || '').trim() || null)
      : (courseId !== undefined && nextCourseId !== existing.courseId ? null : existing.scheduleId ?? null);

    if (nextScheduleId) {
      const targetSchedule = await prisma.schedule.findUnique({
        where: { id: nextScheduleId },
        include: { course: { select: { id: true, title: true, instructorId: true } } },
      });
      if (!targetSchedule) return res.status(400).json({ error: 'Lớp học phần không tồn tại.' });
      if (nextCourseId && nextCourseId !== targetSchedule.courseId) {
        return res.status(400).json({ error: 'Lớp học phần không thuộc khóa học đã chọn.' });
      }
      if (isForeignClass(res.locals, targetSchedule)) {
        return res.status(403).json({ error: 'Bạn chỉ có thể quản lý tài liệu của lớp học mình phụ trách.' });
      }
      nextCourseId = targetSchedule.courseId;
    } else if (nextCourseId && await isForeignCourseId(res.locals, nextCourseId)) {
      return res.status(403).json({ error: 'Bạn chỉ có thể quản lý tài liệu của khóa học mình phụ trách.' });
    }

    let courseTitle: string | null = existing.courseTitle;
    if (nextCourseId !== existing.courseId) {
      if (nextCourseId) {
        const course = await prisma.course.findUnique({
          where: { id: nextCourseId },
          select: { title: true },
        });
        courseTitle = course ? course.title : null;
      } else {
        courseTitle = null;
      }
    }

    const updated = await (prisma as any).studyDocument.update({
      where: { id },
      data: {
        title: normalizedTitle,
        category: normalizedCategory,
        courseId: nextCourseId,
        scheduleId: nextScheduleId,
        courseTitle,
        description: normalizedDescription,
        fileUrl: normalizedUrl,
        fileType: normalizedFileType,
        accessLevel: accessLevel !== undefined ? (accessLevel === 'STUDENT' ? 'STUDENT' : 'PUBLIC') : existing.accessLevel,
      },
    });

    publicDocumentsCache.clear();
    res.json(updated);
  } catch (err) {
    console.error('PUT /api/documents/:id error:', err);
    res.status(500).json({ error: 'Không thể cập nhật tài liệu.' });
  }
});

app.delete('/api/documents/:id', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const existing = await (prisma as any).studyDocument.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy tài liệu.' });

    if (res.locals.userRole !== 'ADMIN' && existing.authorId !== res.locals.userId) {
      return res.status(403).json({ error: 'Bạn chỉ có thể xóa tài liệu do mình đăng.' });
    }

    await (prisma as any).studyDocument.delete({ where: { id } });
    publicDocumentsCache.clear();
    res.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/documents/:id error:', err);
    res.status(500).json({ error: 'Không thể xóa tài liệu.' });
  }
});

app.post('/api/documents/:id/download', optionalAuthenticateToken, async (req, res) => {
  try {
    const id = String(req.params.id);
    const doc = await prisma.studyDocument.findUnique({ where: { id }, include: documentCourseInclude });
    if (!doc) return res.status(404).json({ error: 'Không tìm thấy tài liệu.' });
    if (!(await documentAccess(res.locals))(doc)) {
      return res.locals.userId
        ? res.status(403).json({ error: 'Tài liệu này chỉ dành cho học viên đã ghi danh khóa học.' })
        : res.status(401).json({ error: 'Vui lòng đăng nhập tài khoản học viên để mở tài liệu này.' });
    }

    const updated = await (prisma as any).studyDocument.update({
      where: { id },
      data: { downloads: { increment: 1 } },
    });
    publicDocumentsCache.clear();
    res.json({ fileUrl: updated.fileUrl, downloads: updated.downloads });
  } catch (err) {
    console.error('POST /api/documents/:id/download error:', err);
    res.status(500).json({ error: 'Không thể mở tài liệu.' });
  }
});

// ==========================================
// ACADEMIC CLASSROOM: GMAIL NOTIFICATIONS, RECORDINGS, ABSENCE & SCHEDULE ASSIGNMENT
// ==========================================
const buildAcademicEmailHtml = (
  title: string,
  bodyLines: string[],
  ctaLabel?: string,
  ctaUrl?: string,
  options?: {
    badge?: string;
    greeting?: string;
    calloutTitle?: string;
    calloutHtml?: string;
    preheader?: string;
    footerNote?: string;
  }
) =>
  buildTqAcademyEmailHtml({
    badge: options?.badge || 'THÔNG BÁO HỌC VỤ',
    title,
    preheader: options?.preheader || title,
    greeting: options?.greeting,
    paragraphs: bodyLines.filter(Boolean),
    calloutTitle: options?.calloutTitle,
    calloutHtml: options?.calloutHtml,
    ctaLabel,
    ctaUrl,
    footerNote: options?.footerNote,
  });

async function sendAcademicEmail(params: {
  toEmail: string;
  subject: string;
  html: string;
  type: string;
  courseId?: string | null;
}): Promise<'SENT' | 'FAILED' | 'SKIPPED'> {
  const { toEmail, subject, html, type, courseId } = params;
  if (!toEmail || !toEmail.includes('@')) return 'SKIPPED';

  if (!isSmtpConfigured()) {
    await (prisma as any).emailLog.create({
      data: {
        toEmail,
        subject,
        type,
        status: 'SKIPPED',
        error: 'Chưa cấu hình RESEND_API_KEY hoặc SMTP trong môi trường backend',
        courseId: courseId || null,
      },
    });
    return 'SKIPPED';
  }

  try {
    await transporter.sendMail({
      from: `"TQ ACADEMY" <${smtpEmail}>`,
      to: toEmail,
      subject,
      html,
    });
    await (prisma as any).emailLog.create({
      data: {
        toEmail,
        subject,
        type,
        status: 'SENT',
        courseId: courseId || null,
      },
    });
    return 'SENT';
  } catch (err: any) {
    console.error(`Email send failed (${type}) to ${toEmail}:`, err?.message || err);
    await (prisma as any).emailLog.create({
      data: {
        toEmail,
        subject,
        type,
        status: 'FAILED',
        error: String(err?.message || 'Lỗi gửi email từ hệ thống TQ Academy').slice(0, 300),
        courseId: courseId || null,
      },
    });
    return 'FAILED';
  }
}

async function sendBulkAcademicEmails(
  recipients: string[],
  subject: string,
  html: string,
  type: string,
  courseId?: string | null
) {
  const uniqueEmails = Array.from(new Set(recipients.map((e) => String(e || '').trim().toLowerCase()).filter((e) => e.includes('@'))));
  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const toEmail of uniqueEmails) {
    const status = await sendAcademicEmail({ toEmail, subject, html, type, courseId });
    if (status === 'SENT') sent++;
    else if (status === 'FAILED') failed++;
    else skipped++;
  }

  return {
    total: uniqueEmails.length,
    sent,
    failed,
    skipped,
    smtpConfigured: isSmtpConfigured(),
    reason: !isSmtpConfigured()
      ? 'Chưa cấu hình SMTP_EMAIL và SMTP_PASSWORD (Gmail App Password) trong backend/.env — thông báo vẫn đã lưu trên hệ thống.'
      : undefined,
  };
}

const parseScheduleIds = (enrollment: any): string[] => {
  const ids = new Set<string>();
  if (enrollment?.registeredScheduleId) ids.add(String(enrollment.registeredScheduleId));
  if (enrollment?.registeredScheduleIds) {
    try {
      const parsed = JSON.parse(enrollment.registeredScheduleIds);
      if (Array.isArray(parsed)) {
        parsed.forEach((id) => {
          if (id) ids.add(String(id));
        });
      }
    } catch {}
  }
  return Array.from(ids);
};

const WEEKDAY_VN_NAMES = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
async function runDailyScheduleReminders(daysAhead = 1) {
  const today = scheduleClock.format(new Date()).slice(0, 10);
  const targetIso = scheduleIsoDate(Date.parse(today) + daysAhead * SCHEDULE_DAY_MS);
  const targetWeek = getWeekWindow(targetIso);
  const targetWeekday = WEEKDAY_VN_NAMES[new Date(targetIso).getUTCDay()];
  const targetDisplayDate = formatDisplayDateVn(targetIso);

  const courses = await prisma.course.findMany({
    where: { status: 'active' },
    include: {
      schedules: {
        where: { isPublished: true, status: { notIn: ['CANCELLED', 'COMPLETED'] } },
        include: timetableInclude,
      },
      enrollments: { where: { accessStatus: 'ACTIVE' }, include: { user: { select: { email: true, name: true } } } },
    },
  });

  const dedupeSince = new Date(Date.now() - 18 * 60 * 60 * 1000);
  let totalSent = 0;
  let totalSkippedDuplicate = 0;
  let totalCoursesChecked = 0;
  let matchedSchedulesCount = 0;

  for (const course of courses) {
    const schedulesById = new Map(course.schedules.map((schedule) => [schedule.id, schedule]));
    const resolvedTomorrowSessions = buildTimetableSessions(course.schedules, targetWeek, new Map())
      .filter((session) => session.date === targetIso && !session.isCancelled)
      .map((session) => ({ ...session, sched: schedulesById.get(session.scheduleId)! }));

    if (resolvedTomorrowSessions.length === 0) continue;
    totalCoursesChecked++;
    matchedSchedulesCount += resolvedTomorrowSessions.length;

    for (const item of resolvedTomorrowSessions) {
      const { sched, time, room, meetLink, changeLabel, changeNote } = item;
      const targetEnrollments = course.enrollments.filter((enr) => parseScheduleIds(enr).includes(sched.id));
      const candidateEmails = Array.from(
        new Set(targetEnrollments.map((enr) => enr.user?.email).filter(Boolean) as string[])
      );
      if (candidateEmails.length === 0) continue;

      const scheduleLabel = `${sched.code ? `[${sched.code}] ` : ''}${sched.name}`;
      const effectiveInstructor = sched.instructorName || course.instructor;
      const subjectPrefix = changeLabel ? `Nhắc lịch học ngày mai (${changeLabel})` : 'Nhắc lịch học ngày mai';
      const subject = `[${subjectPrefix} · ${targetDisplayDate}] ${course.title} — ${scheduleLabel} (${time})`;

      const recentLogs = await (prisma as any).emailLog.findMany({
        where: {
          type: 'SCHEDULE_REMINDER',
          subject,
          status: 'SENT',
          createdAt: { gte: dedupeSince },
          toEmail: { in: candidateEmails },
        },
        select: { toEmail: true },
      });
      const alreadySentSet = new Set(recentLogs.map((l: any) => l.toEmail));
      const emails = candidateEmails.filter((email) => !alreadySentSet.has(email));
      totalSkippedDuplicate += candidateEmails.length - emails.length;
      if (emails.length === 0) continue;

      const siteOrigin = getPublicSiteOrigin();
      const html = buildAcademicEmailHtml(
        `Nhắc lịch học ngày mai (${targetWeekday}, ${targetDisplayDate})`,
        [
          `Bạn có buổi học vào <strong>ngày mai (${targetWeekday}, ${targetDisplayDate})</strong> ở học phần <strong>${escapeHtml(course.title)}</strong>${changeLabel ? ` (<strong>${escapeHtml(changeLabel)}</strong>)` : ''}.`,
          `Ca học: <strong>${escapeHtml(scheduleLabel)}</strong> · Khung giờ: <strong>${escapeHtml(time)}</strong>`,
          `Phòng học / Hình thức: <strong>${escapeHtml(room)}</strong> · Giảng viên: <strong>${escapeHtml(effectiveInstructor)}</strong>`,
          changeNote ? `Ghi chú thay đổi: ${escapeHtml(changeNote)}` : '',
          'Vui lòng sắp xếp thời gian tham gia đúng giờ. Nếu bạn bận đột xuất hoặc lịch học chưa phù hợp, hãy gửi đơn xin vắng mặt trên cổng học viên hoặc liên hệ trung tâm trước giờ học.',
        ],
        meetLink ? 'Mở phòng học Google Meet' : 'Xem Thời khóa biểu của tôi',
        meetLink || `${getLmsSiteOrigin()}/dashboard/schedule`,
        { badge: 'NHẮC LỊCH TRƯỚC 1 NGÀY' }
      );

      const summary = await sendBulkAcademicEmails(emails, subject, html, 'SCHEDULE_REMINDER', course.id);
      totalSent += summary.sent;
    }
  }

  return {
    daysAhead,
    targetWeekday,
    targetIso,
    targetDisplayDate,
    totalCoursesChecked,
    matchedSchedulesCount,
    totalSent,
    totalSkippedDuplicate,
  };
}

// Nhắc trước 30 phút (giờ Việt Nam, UTC+7). Cần được gọi khoảng 5 phút một lần.
export async function runUpcomingSessionReminders30m(referenceNow = new Date()) {
  const nowMs = referenceNow.getTime();
  const untilMs = nowMs + 35 * 60_000;
  const vnDateOf = (ms: number) => scheduleClock.format(new Date(ms)).slice(0, 10);
  const schedules = await prisma.schedule.findMany({
    where: { isPublished: true, status: { notIn: ['CANCELLED', 'COMPLETED'] } },
    include: timetableInclude,
  });
  const schedulesById = new Map(schedules.map((schedule) => [schedule.id, schedule]));
  // Cửa sổ có thể vắt qua nửa đêm nên lấy cả ngày của mốc cuối.
  const sessions = buildTimetableSessions(schedules, getTimetableWindow(vnDateOf(nowMs), vnDateOf(untilMs)), new Map())
    .filter((session) => {
      if (session.isCancelled || !session.startTime) return false;
      const startMs = Date.parse(`${session.date}T${session.startTime}:00+07:00`);
      return startMs > nowMs && startMs <= untilMs;
    });
  const members = await scheduleRecipientsById(prisma, sessions.map((session) => schedulesById.get(session.scheduleId)!));

  const queuedIds: string[] = [];
  let skippedDuplicate = 0;
  for (const session of sessions) {
    const schedule = schedulesById.get(session.scheduleId)!;
    const classLabel = schedule.code || schedule.name;
    const title = 'Sắp đến giờ học';
    const content = `Lớp ${classLabel} · ${schedule.course.title} bắt đầu lúc ${session.startTime} ngày ${formatDisplayDateVn(session.date)} (giờ Việt Nam). Phòng: ${session.room}.`;
    const html = buildAcademicEmailHtml(
      'Lớp học sắp bắt đầu',
      [escapeHtml(content), session.changeNote ? `Ghi chú thay đổi: ${escapeHtml(session.changeNote)}` : ''],
      session.meetLink ? 'Mở phòng học Google Meet' : 'Xem Thời khóa biểu của tôi',
      session.meetLink || `${getLmsSiteOrigin()}/dashboard/schedule`,
      { badge: 'NHẮC LỊCH TRƯỚC 30 PHÚT' }
    );
    for (const student of members.get(schedule.id) || []) {
      const queued = await scheduleTransaction(async (tx) => {
        const row = await enqueueNotificationOutbox(tx, {
          dedupeKey: `remind30m:${schedule.id}:${session.date}:${session.startTime}:${student.id}`,
          eventType: 'SESSION_REMINDER_30M',
          recipientId: student.id,
          toEmail: student.email,
          subject: `[TQ Academy] ${title} ${session.startTime}: ${schedule.course.title} — ${classLabel}`,
          title,
          content,
          htmlBody: html,
          courseId: schedule.courseId,
          maxAttempts: 1, // gửi lại sau giờ học hoặc sau khi đổi lịch sẽ thành nhắc sai
        });
        if (row.created) await createScheduleNotification(tx, [student], 'SESSION_REMINDER_30M', title, content);
        return row;
      }, true);
      if (queued.created) queuedIds.push(queued.id);
      else skippedDuplicate += 1;
    }
  }

  if (queuedIds.length) notificationsCache.clear();
  const dispatched = { sent: 0, failed: 0 };
  for (let index = 0; index < queuedIds.length; index += 100) {
    const batch = await processNotificationOutbox(100, queuedIds.slice(index, index + 100));
    dispatched.sent += batch.sent;
    dispatched.failed += batch.failed;
  }
  return { sessionsMatched: sessions.length, enqueued: queuedIds.length, skippedDuplicate, dispatched };
}

app.get('/api/cron/remind-sessions-30m', async (req, res) => {
  try {
    if (!verifyCronAuthorization(req, res)) return;
    res.json({ ok: true, ...(await runUpcomingSessionReminders30m()) });
  } catch (err) {
    console.error('GET /api/cron/remind-sessions-30m error:', err);
    res.status(500).json({ error: 'Cron reminder failed' });
  }
});

if (!process.env.VERCEL) {
  cron.schedule('*/5 * * * *', async () => {
    try {
      await runUpcomingSessionReminders30m();
    } catch (err) {
      console.error('30-minute session reminder cron error:', err);
    }
  });
}

// Cron tự động nhắc lịch học trước 1 ngày qua Gmail lúc 08:00 hàng ngày (giờ VN) khi chạy server dài hạn
if (!process.env.VERCEL) {
  cron.schedule(
    '0 8 * * *',
    async () => {
      try {
        await runDailyScheduleReminders(1);
      } catch (err) {
        console.error('Daily schedule reminder cron error:', err);
      }
    },
    { timezone: 'Asia/Ho_Chi_Minh' }
  );
}

// Endpoint cho Vercel Cron Jobs (chạy 08:00 giờ VN = 01:00 UTC hàng ngày, nhắc lịch học trước 1 ngày)
app.get('/api/cron/remind-schedules', async (req, res) => {
  try {
    // Chưa cấu hình CRON_SECRET thì đóng endpoint, không chạy gửi mail cho khách lạ.
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (!cronSecret) {
      return res.status(503).json({ error: 'Cron is not configured' });
    }
    // So sánh hai digest cùng độ dài để thời gian phản hồi không lộ token.
    const digest = (value: string) => crypto.createHash('sha256').update(value).digest();
    if (!crypto.timingSafeEqual(digest(req.headers.authorization || ''), digest(`Bearer ${cronSecret}`))) {
      return res.status(401).json({ error: 'Unauthorized cron request' });
    }
    if (req.query.mode === '30m') {
      return res.json({ ok: true, ...(await runUpcomingSessionReminders30m()) });
    }
    const result = await runDailyScheduleReminders(1);
    const include30m = req.query.include30m === 'true';
    res.json({ ok: true, ...result, ...(include30m ? { reminders30m: await runUpcomingSessionReminders30m() } : {}) });
  } catch (err) {
    console.error('GET /api/cron/remind-schedules error:', err);
    res.status(500).json({ error: 'Cron reminder failed' });
  }
});

// ============================================================================
// NOTIFICATION OUTBOX BỀN VỮNG & CRON NHẮC DEADLINE BÀI TẬP (BƯỚC 4)
// ============================================================================
function verifyCronAuthorization(req: Request, res: Response): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim() || '';
  if (!cronSecret) {
    res.status(503).json({ error: 'CRON_SECRET is not configured' });
    return false;
  }
  const digest = (value: string) => crypto.createHash('sha256').update(value).digest();
  if (!crypto.timingSafeEqual(digest(req.headers.authorization || ''), digest(`Bearer ${cronSecret}`))) {
    res.status(401).json({ error: 'Unauthorized cron request' });
    return false;
  }
  return true;
}

async function enqueueNotificationOutbox(
  tx: Prisma.TransactionClient,
  event: {
    dedupeKey: string;
    eventType: string;
    recipientId?: string | null;
    toEmail?: string | null;
    subject?: string;
    title?: string;
    content?: string;
    htmlBody?: string;
    courseId?: string | null;
    maxAttempts?: number;
  }
): Promise<{ created: boolean; id: string }> {
  const existing = await tx.notificationOutbox.findUnique({
    where: { dedupeKey: event.dedupeKey },
    select: { id: true },
  });
  if (existing) return { created: false, id: existing.id };
  const row = await tx.notificationOutbox.create({
    data: {
      dedupeKey: event.dedupeKey,
      eventType: event.eventType,
      recipientId: event.recipientId ?? null,
      toEmail: event.toEmail ?? null,
      subject: event.subject ?? '',
      title: event.title ?? '',
      content: event.content ?? '',
      htmlBody: event.htmlBody ?? '',
      courseId: event.courseId ?? null,
      maxAttempts: event.maxAttempts ?? 3,
      status: 'PENDING',
    },
    select: { id: true },
  });
  return { created: true, id: row.id };
}

async function processNotificationOutbox(limit = 30, ids?: string[]) {
  const now = new Date();
  const dueRows = await prisma.notificationOutbox.findMany({
    where: {
      status: 'PENDING',
      nextRetryAt: { lte: now },
      ...(ids ? { id: { in: ids } } : {}),
    },
    orderBy: { createdAt: 'asc' },
    take: Math.min(100, Math.max(1, limit)),
  });

  let sent = 0;
  let failed = 0;
  let retried = 0;

  for (const row of dueRows) {
    const nextAttempt = row.attempts + 1;
    let deliveryOk = true;
    let errMessage: string | null = null;

    if (row.toEmail && row.toEmail.includes('@')) {
      const html = row.htmlBody || buildTqAcademyEmailHtml({
        badge: 'Thông báo học vụ · TQ Academy',
        title: row.title || row.subject || 'Thông báo từ TQ Academy',
        paragraphs: formatTextParagraphs(row.content || row.title || ''),
        ctaLabel: 'Mở cổng học tập',
        ctaUrl: `${getLmsSiteOrigin()}/dashboard/notifications`,
      });
      const mailResult = await sendAcademicEmail({
        toEmail: row.toEmail,
        subject: row.subject || row.title || 'Thông báo từ TQ Academy',
        html,
        type: row.eventType,
        courseId: row.courseId,
      });
      if (mailResult === 'FAILED') {
        deliveryOk = false;
        errMessage = 'Gửi email thất bại, sẽ thử lại theo lịch backoff.';
      }
    }

    if (deliveryOk) {
      await prisma.notificationOutbox.update({
        where: { id: row.id },
        data: { status: 'SENT', attempts: nextAttempt, sentAt: new Date(), lastError: null },
      });
      sent += 1;
    } else {
      const exhausted = nextAttempt >= row.maxAttempts;
      const backoffMs = Math.min(60, Math.pow(2, nextAttempt)) * 60_000;
      await prisma.notificationOutbox.update({
        where: { id: row.id },
        data: {
          status: exhausted ? 'FAILED' : 'PENDING',
          attempts: nextAttempt,
          lastError: errMessage,
          nextRetryAt: new Date(Date.now() + backoffMs),
        },
      });
      if (exhausted) failed += 1;
      else retried += 1;
    }
  }

  return { scanned: dueRows.length, sent, retried, failed };
}

async function runAssignmentDeadlineReminders() {
  const now = new Date();
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const assignments = await prisma.classAssignment.findMany({
    where: {
      isPublished: true,
      dueAt: { gt: now, lte: in24h },
      schedule: { status: { notIn: ['CANCELLED', 'COMPLETED'] } },
    },
    include: {
      schedule: { include: { course: { select: { id: true, title: true } } } },
      submissions: { select: { userId: true } },
    },
  });

  let enqueued = 0;
  let skippedSubmitted = 0;
  let skippedDuplicate = 0;

  for (const asg of assignments) {
    const hoursLeft = (asg.dueAt.getTime() - now.getTime()) / (60 * 60 * 1000);
    const windowKey = hoursLeft <= 3 ? '3H' : '24H';
    const submittedUsers = new Set(asg.submissions.map((s) => s.userId));
    const enrollments = await prisma.enrollment.findMany({
      where: { courseId: asg.courseId, accessStatus: 'ACTIVE' },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    const targets = enrollments.filter((e) => parseScheduleIds(e).includes(asg.scheduleId));

    for (const enr of targets) {
      if (submittedUsers.has(enr.user.id)) {
        skippedSubmitted += 1;
        continue;
      }
      const dedupeKey = `deadline:${asg.id}:${enr.user.id}:${windowKey}`;
      const label = windowKey === '3H' ? 'còn dưới 3 giờ' : 'sắp đến hạn trong 24 giờ';
      const title = `Nhắc hạn nộp bài tập (${windowKey === '3H' ? 'Gấp' : '24h'})`;
      const content = `${asg.title} · Lớp ${asg.schedule.code || asg.schedule.name} (${asg.schedule.course.title}) ${label}.`;

      const queued = await scheduleTransaction(async (tx) => {
        const res = await enqueueNotificationOutbox(tx, {
          dedupeKey,
          eventType: 'DEADLINE_REMINDER',
          recipientId: enr.user.id,
          toEmail: enr.user.email,
          subject: `[TQ Academy] ${title}: ${asg.title}`,
          title,
          content,
          courseId: asg.courseId,
        });
        if (res.created) {
          await tx.notification.create({
            data: {
              type: 'DEADLINE_REMINDER',
              title,
              content,
              recipients: { create: { userId: enr.user.id } },
            },
          });
        }
        return res;
      });

      if (queued.created) enqueued += 1;
      else skippedDuplicate += 1;
    }
  }

  notificationsCache.clear();
  const dispatched = await processNotificationOutbox(50);
  return {
    assignmentsChecked: assignments.length,
    enqueued,
    skippedSubmitted,
    skippedDuplicate,
    dispatched,
  };
}

const handleProcessOutboxCron = async (req: Request, res: Response) => {
  try {
    if (!verifyCronAuthorization(req, res)) return;
    const result = await processNotificationOutbox(50);
    res.json({ ok: true, ...result });
  } catch (err) {
    console.error('Cron process-outbox error:', err);
    res.status(500).json({ error: 'Outbox processing failed' });
  }
};
app.get('/api/cron/process-outbox', handleProcessOutboxCron);
app.post('/api/cron/process-outbox', handleProcessOutboxCron);

const handleDeadlineReminderCron = async (req: Request, res: Response) => {
  try {
    if (!verifyCronAuthorization(req, res)) return;
    const result = await runAssignmentDeadlineReminders();
    res.json({ ok: true, ...result });
  } catch (err) {
    console.error('Cron remind-deadlines error:', err);
    res.status(500).json({ error: 'Deadline reminder failed' });
  }
};
app.get('/api/cron/remind-deadlines', handleDeadlineReminderCron);
app.post('/api/cron/remind-deadlines', handleDeadlineReminderCron);

app.get('/api/admin/outbox', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const status = getQueryString(req.query.status);
    const where: Prisma.NotificationOutboxWhereInput = status && status !== 'ALL' ? { status } : {};
    const items = await prisma.notificationOutbox.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ items });
  } catch (err) {
    academicError(res, err);
  }
});

app.post('/api/admin/outbox/process', authenticateToken, requireAdmin, async (_req, res) => {
  try {
    const result = await processNotificationOutbox(50);
    res.json({ success: true, ...result });
  } catch (err) {
    academicError(res, err);
  }
});

// ============================================================================
// THI THỬ TRẮC NGHIỆM ĐẾM GIỜ, ĐÁNH GIÁ KHÓA HỌC & HỎI ĐÁP (BƯỚC 5)
// ============================================================================

app.get('/api/admin/exams', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const courseId = getQueryString(req.query.courseId);
    const where: Prisma.ExamWhereInput = {};
    if (courseId && courseId !== 'ALL') where.courseId = courseId;
    if (res.locals.userRole === 'INSTRUCTOR') {
      const scope = await instructorScope(res.locals.userId);
      where.courseId = courseId && courseId !== 'ALL'
        ? (scope.courseIds.has(courseId) ? courseId : '__none__')
        : { in: [...scope.courseIds] };
    }
    const exams = await prisma.exam.findMany({
      where,
      include: {
        course: { select: { id: true, title: true } },
        _count: { select: { questions: true, attempts: true, variants: true, versions: true, accommodations: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(exams);
  } catch (err) {
    academicError(res, err);
  }
});

registerLms3AssessmentRoutes(app, lms3Deps);
setLegacyCompletion((enrollment) => computeCourseCompletionForCertificate(enrollment));
registerLms3AnalyticsAndCompletionRoutes(app, lms3Deps);
registerLms3AiRoutes(app, lms3Deps);
registerLms32LearningRoomRoutes(app, lms3Deps);
registerLms32LessonBuilderRoutes(app, lms3Deps);
registerLms32TeachingCockpitRoutes(app, lms3Deps);
registerLms33QuestionBankRoutes(app, lms3Deps);
registerLms33ExamStudioRoutes(app, lms3Deps);
registerLms33ExamRoomRoutes(app, lms3Deps);
registerLms33PracticeRoutes(app, lms3Deps);
registerLms33CompetencyRoutes(app, lms3Deps);

app.post('/api/admin/exams/:id/questions', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const examId = String(req.params.id);
    const exam = await prisma.exam.findUnique({ where: { id: examId } });
    if (!exam) return res.status(404).json({ error: 'Không tìm thấy đề thi.' });
    await assertCourseManageAccess(exam.courseId, res.locals);
    if (exam.snapshotJson) return res.status(409).json({ error: 'Đề đã đóng băng, không thể thêm câu hỏi.', code: 'EXAM_FROZEN' });

    const prompt = academicText(req.body?.prompt);
    const explanation = academicText(req.body?.explanation) || null;
    const points = Number(req.body?.points ?? 1);
    const rawOptions = Array.isArray(req.body?.options) ? req.body.options : [];
    if (!prompt || prompt.length > 2000) return res.status(400).json({ error: 'Vui lòng nhập nội dung câu hỏi.' });
    if (!Number.isFinite(points) || points <= 0 || points > 100) return res.status(400).json({ error: 'Điểm câu hỏi không hợp lệ.' });

    const options = rawOptions
      .map((opt: any, idx: number) => ({
        content: academicText(opt?.content),
        isCorrect: Boolean(opt?.isCorrect),
        orderNo: idx + 1,
      }))
      .filter((opt: { content: string }) => opt.content.length > 0);
    if (options.length < 2) return res.status(400).json({ error: 'Câu hỏi trắc nghiệm cần ít nhất 2 lựa chọn.' });
    if (options.filter((o: { isCorrect: boolean }) => o.isCorrect).length !== 1) {
      return res.status(400).json({ error: 'Câu hỏi trắc nghiệm phải có đúng 1 đáp án đúng.' });
    }

    const created = await scheduleTransaction(async (tx) => {
      const last = await tx.examQuestion.findFirst({
        where: { examId },
        orderBy: { orderNo: 'desc' },
        select: { orderNo: true },
      });
      const orderNo = (last?.orderNo ?? 0) + 1;
      const question = await tx.question.create({
        data: {
          bankKey: `Q-${crypto.randomUUID()}`,
          type: 'SINGLE_CHOICE',
          prompt,
          explanation,
          status: 'PUBLISHED',
          options: { create: options },
        },
        include: { options: { orderBy: { orderNo: 'asc' } } },
      });
      const link = await tx.examQuestion.create({
        data: { examId, questionId: question.id, orderNo, points },
      });
      return { link, question };
    });
    res.status(201).json({ success: true, ...created });
  } catch (err) {
    academicError(res, err);
  }
});

app.get('/api/my/exams', authenticateToken, requireLmsAccess, async (_req, res) => {
  try {
    const userId = res.locals.userId as string;
    const enrollments = await prisma.enrollment.findMany({
      where: { userId, accessStatus: 'ACTIVE' },
      select: { courseId: true, registeredScheduleId: true, registeredScheduleIds: true },
    });
    const courseIds = enrollments.map((e) => e.courseId);
    if (!courseIds.length) return res.json([]);
    const enrolledScheduleIds = new Set<string>();
    for (const enr of enrollments) {
      for (const sid of parseScheduleIds(enr)) enrolledScheduleIds.add(sid);
    }

    const exams = await prisma.exam.findMany({
      where: { courseId: { in: courseIds }, status: 'PUBLISHED' },
      include: {
        course: { select: { id: true, title: true } },
        questions: { select: { points: true } },
        attempts: { where: { userId }, orderBy: { attemptNo: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const visibleExams = exams.filter((exam) => !exam.scheduleId || enrolledScheduleIds.has(exam.scheduleId));
    const items = visibleExams.map((exam) => {
      const totalPoints = exam.questions.reduce((sum, q) => sum + q.points, 0);
      const activeAttempt = exam.attempts.find((a) => a.status === 'IN_PROGRESS') || null;
      const releasedAttempts = exam.attempts.filter((a) => isAttemptReleased(a, exam));
      const bestScore = releasedAttempts.length ? Math.max(...releasedAttempts.map((a) => a.score ?? 0)) : null;
      return {
        id: exam.id,
        courseId: exam.courseId,
        courseTitle: exam.course.title,
        title: exam.title,
        description: exam.description,
        purpose: exam.purpose,
        scheduleId: exam.scheduleId,
        releasePolicy: exam.releasePolicy,
        availableFrom: exam.availableFrom,
        availableUntil: exam.availableUntil,
        durationMinutes: exam.durationMinutes,
        maxAttempts: exam.maxAttempts,
        passingScore: exam.passingScore,
        questionCount: exam.questions.length,
        totalPoints,
        attemptsUsed: exam.attempts.length,
        activeAttemptId: activeAttempt?.id ?? null,
        latestSubmittedAttemptId: exam.attempts.find((a) => a.submittedAt || a.status !== 'IN_PROGRESS')?.id ?? null,
        bestScore,
        passed: releasedAttempts.some((a) => a.passed === true),
        attempts: exam.attempts.map((a) => {
          const released = isAttemptReleased(a, exam);
          return {
            id: a.id,
            attemptNo: a.attemptNo,
            status: a.status,
            gradingStatus: a.gradingStatus,
            released,
            score: released ? a.score : null,
            passed: released ? a.passed : null,
            startedAt: a.startedAt,
            submittedAt: a.submittedAt,
          };
        }),
      };
    });
    res.json(items);
  } catch (err) {
    academicError(res, err);
  }
});

async function shapeExamAttemptForStudent(attemptId: string) {
  const attempt = await prisma.examAttempt.findUniqueOrThrow({
    where: { id: attemptId },
    include: {
      exam: {
        include: {
          course: { select: { id: true, title: true } },
          questions: {
            orderBy: { orderNo: 'asc' },
            include: { question: { include: { options: { orderBy: { orderNo: 'asc' } } } } },
          },
        },
      },
      answers: true,
    },
  });
  const reveal = attempt.status === 'SUBMITTED';
  const answerByQ = new Map(attempt.answers.map((a) => [a.questionId, a]));
  const expiresAt = new Date(attempt.startedAt.getTime() + attempt.exam.durationMinutes * 60_000);
  const totalPoints = attempt.exam.questions.reduce((s, q) => s + q.points, 0);
  return {
    id: attempt.id,
    examId: attempt.examId,
    attemptNo: attempt.attemptNo,
    status: attempt.status,
    startedAt: attempt.startedAt,
    expiresAt,
    submittedAt: attempt.submittedAt,
    score: attempt.score,
    totalPoints,
    passingScore: attempt.exam.passingScore,
    passed: attempt.passed,
    exam: {
      id: attempt.exam.id,
      title: attempt.exam.title,
      description: attempt.exam.description,
      courseId: attempt.exam.courseId,
      courseTitle: attempt.exam.course.title,
      durationMinutes: attempt.exam.durationMinutes,
    },
    questions: attempt.exam.questions.map((eq) => {
      const ans = answerByQ.get(eq.questionId) || null;
      return {
        questionId: eq.questionId,
        orderNo: eq.orderNo,
        points: eq.points,
        type: eq.question.type,
        prompt: eq.question.prompt,
        explanation: reveal ? eq.question.explanation : null,
        selectedOptionId: ans?.selectedOptionId ?? null,
        textAnswer: ans?.textAnswer ?? null,
        isCorrect: reveal ? (ans?.isCorrect ?? false) : null,
        earnedScore: reveal ? (ans?.score ?? 0) : null,
        options: eq.question.options.map((opt) => ({
          id: opt.id,
          orderNo: opt.orderNo,
          content: opt.content,
          ...(reveal ? { isCorrect: opt.isCorrect } : {}),
        })),
      };
    }),
  };
}

// --- ĐÁNH GIÁ KHÓA HỌC (COURSE REVIEW) ---
async function recalculateCourseRating(tx: Prisma.TransactionClient, courseId: string) {
  const agg = await tx.courseReview.aggregate({
    where: { courseId, status: 'APPROVED' },
    _avg: { rating: true },
    _count: true,
  });
  const avg = agg._count > 0 && agg._avg.rating ? Number(agg._avg.rating.toFixed(1)) : 5.0;
  await tx.course.update({ where: { id: courseId }, data: { rating: avg } });
  return { averageRating: avg, reviewCount: agg._count };
}

app.get('/api/public/reviews', async (req, res) => {
  try {
    const rawLimit = Number.parseInt(String(req.query.limit || '6'), 10);
    const take = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 12) : 6;
    const reviews = await prisma.courseReview.findMany({
      where: {
        status: 'APPROVED',
        comment: { not: '' },
        course: { status: 'active' },
      },
      include: {
        user: { select: { name: true } },
        course: { select: { id: true, title: true } },
      },
      orderBy: [{ rating: 'desc' }, { createdAt: 'desc' }],
      take,
    });
    res.setHeader('Cache-Control', PUBLIC_CDN_CACHE_CONTROL);
    res.json({
      items: reviews.map((r) => ({
        id: r.id,
        courseId: r.course.id,
        courseTitle: r.course.title,
        authorName: r.user.name,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
      })),
    });
  } catch (err) {
    academicError(res, err);
  }
});

app.get('/api/courses/:id/reviews', async (req, res) => {
  try {
    const courseId = String(req.params.id);
    const [reviews, agg] = await Promise.all([
      prisma.courseReview.findMany({
        where: { courseId, status: 'APPROVED' },
        include: { user: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.courseReview.aggregate({
        where: { courseId, status: 'APPROVED' },
        _avg: { rating: true },
        _count: true,
      }),
    ]);
    res.json({
      items: reviews.map((r) => ({
        id: r.id,
        courseId: r.courseId,
        userId: r.userId,
        authorName: r.user.name,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
      })),
      averageRating: agg._count > 0 && agg._avg.rating ? Number(agg._avg.rating.toFixed(1)) : null,
      reviewCount: agg._count,
    });
  } catch (err) {
    academicError(res, err);
  }
});

app.post('/api/courses/:id/reviews', authenticateToken, async (req, res) => {
  try {
    const courseId = String(req.params.id);
    const userId = res.locals.userId as string;
    const rating = Number(req.body?.rating);
    const comment = academicText(req.body?.comment);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Số sao đánh giá phải là số nguyên từ 1 đến 5.' });
    }
    if (comment.length > 1000) return res.status(400).json({ error: 'Nhận xét tối đa 1.000 ký tự.' });

    const result = await scheduleTransaction(async (tx) => {
      const enrolled = await tx.enrollment.findUnique({ where: { courseId_userId: { courseId, userId } } });
      if (!enrolled || enrolled.accessStatus !== 'ACTIVE') throw new AcademicHttpError(403, 'Chỉ học viên đã ghi danh khóa học mới có thể đánh giá.');
      const review = await tx.courseReview.upsert({
        where: { courseId_userId: { courseId, userId } },
        create: { courseId, userId, rating, comment, status: 'APPROVED' },
        update: { rating, comment },
      });
      const stats = await recalculateCourseRating(tx, courseId);
      return { review, stats };
    });
    publicCoursesCache.clear();
    res.status(201).json({ success: true, ...result });
  } catch (err) {
    academicError(res, err);
  }
});

app.patch('/api/admin/reviews/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const status = req.body?.status === 'HIDDEN' ? 'HIDDEN' : req.body?.status === 'APPROVED' ? 'APPROVED' : '';
    if (!status) return res.status(400).json({ error: 'Trạng thái phải là APPROVED hoặc HIDDEN.' });
    const result = await scheduleTransaction(async (tx) => {
      const existing = await tx.courseReview.findUnique({ where: { id } });
      if (!existing) throw new AcademicHttpError(404, 'Không tìm thấy đánh giá.');
      const review = await tx.courseReview.update({ where: { id }, data: { status } });
      const stats = await recalculateCourseRating(tx, existing.courseId);
      return { review, stats };
    });
    publicCoursesCache.clear();
    await recordActivityLog({
      actorId: res.locals.userId,
      action: 'REVIEW_MODERATED',
      entityType: 'CourseReview',
      entityId: id,
      metadata: { status },
      ipAddress: req.ip,
    });
    res.json({ success: true, ...result });
  } catch (err) {
    academicError(res, err);
  }
});

// --- HỎI ĐÁP HỌC TẬP THEO KHÓA / BÀI HỌC (DISCUSSION) ---
app.get('/api/discussions', authenticateToken, async (req, res) => {
  try {
    const userId = res.locals.userId as string;
    const courseId = getQueryString(req.query.courseId);
    const lessonId = getQueryString(req.query.lessonId);
    const dbUser = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    const role = effectiveRole(dbUser?.role);

    let allowedCourseIds: string[] | null = null;
    if (courseId && courseId !== 'ALL') {
      const access = await resolveCourseLearnerAccess(courseId, userId);
      if (!access || !access.canLearn) {
        return res.status(403).json({ error: 'Bạn không có quyền xem hỏi đáp của khóa học này.' });
      }
      allowedCourseIds = [courseId];
    } else if (role !== 'ADMIN') {
      const [enrs, scope] = await Promise.all([
        prisma.enrollment.findMany({ where: { userId, accessStatus: 'ACTIVE' }, select: { courseId: true } }),
        role === 'INSTRUCTOR' ? instructorScope(userId) : Promise.resolve(null),
      ]);
      const set = new Set<string>(enrs.map((e) => e.courseId));
      if (scope) for (const id of scope.courseIds) set.add(id);
      allowedCourseIds = [...set];
      if (!allowedCourseIds.length) return res.json([]);
    }

    const where: Prisma.DiscussionWhereInput = {};
    if (allowedCourseIds) where.courseId = { in: allowedCourseIds };
    if (lessonId && lessonId !== 'ALL') where.lessonId = lessonId;

    const list = await prisma.discussion.findMany({
      where,
      include: {
        course: { select: { id: true, title: true } },
        lesson: { select: { id: true, title: true, orderNo: true } },
        author: { select: { id: true, name: true, role: true } },
        posts: {
          include: { author: { select: { id: true, name: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json(list);
  } catch (err) {
    academicError(res, err);
  }
});

app.post('/api/discussions', authenticateToken, async (req, res) => {
  try {
    const userId = res.locals.userId as string;
    const courseId = academicText(req.body?.courseId);
    const lessonId = academicText(req.body?.lessonId) || null;
    const title = academicText(req.body?.title);
    const content = academicText(req.body?.content);
    if (!courseId || !title || !content) {
      return res.status(400).json({ error: 'Vui lòng chọn khóa học, nhập tiêu đề và nội dung câu hỏi.' });
    }
    if (title.length > 250 || content.length > 3000) {
      return res.status(400).json({ error: 'Tiêu đề tối đa 250 ký tự, nội dung tối đa 3.000 ký tự.' });
    }
    const access = await resolveCourseLearnerAccess(courseId, userId);
    if (!access || !access.canLearn) {
      return res.status(403).json({ error: 'Bạn cần ghi danh hoặc phụ trách khóa học để đặt câu hỏi.' });
    }
    if (lessonId) {
      const lesson = await prisma.lesson.findFirst({ where: { id: lessonId, courseId }, select: { id: true } });
      if (!lesson) return res.status(400).json({ error: 'Bài học không thuộc khóa học đã chọn.' });
    }
    const created = await prisma.discussion.create({
      data: { courseId, lessonId, authorId: userId, title, content },
      include: {
        course: { select: { id: true, title: true } },
        lesson: { select: { id: true, title: true, orderNo: true } },
        author: { select: { id: true, name: true, role: true } },
        posts: true,
      },
    });
    res.status(201).json({ success: true, discussion: created });
  } catch (err) {
    academicError(res, err);
  }
});

app.post('/api/discussions/:id/posts', authenticateToken, async (req, res) => {
  try {
    const discussionId = String(req.params.id);
    const userId = res.locals.userId as string;
    const content = academicText(req.body?.content);
    if (!content || content.length > 3000) {
      return res.status(400).json({ error: 'Nội dung trả lời không được rỗng và tối đa 3.000 ký tự.' });
    }
    const discussion = await prisma.discussion.findUnique({ where: { id: discussionId } });
    if (!discussion) return res.status(404).json({ error: 'Không tìm thấy chủ đề hỏi đáp.' });
    const access = await resolveCourseLearnerAccess(discussion.courseId, userId);
    if (!access || !access.canLearn) {
      return res.status(403).json({ error: 'Bạn không có quyền trả lời chủ đề này.' });
    }
    const dbUser = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, name: true } });
    const isInstructorReply = dbUser?.role === 'ADMIN' || dbUser?.role === 'INSTRUCTOR';

    const post = await scheduleTransaction(async (tx) => {
      const created = await tx.discussionPost.create({
        data: { discussionId, authorId: userId, content, isInstructorReply },
        include: { author: { select: { id: true, name: true, role: true } } },
      });
      if (discussion.authorId !== userId) {
        await tx.notification.create({
          data: {
            type: 'DISCUSSION_REPLY',
            title: isInstructorReply ? 'Giảng viên đã trả lời câu hỏi của bạn' : 'Có phản hồi mới trong hỏi đáp',
            content: `${discussion.title} · ${dbUser?.name || 'Thành viên'}: ${content.slice(0, 120)}`,
            recipients: { create: { userId: discussion.authorId } },
          },
        });
      }
      return created;
    });
    notificationsCache.clear();
    res.status(201).json({ success: true, post });
  } catch (err) {
    academicError(res, err);
  }
});

app.patch('/api/discussions/:id/resolve', authenticateToken, async (req, res) => {
  try {
    const id = String(req.params.id);
    const userId = res.locals.userId as string;
    const discussion = await prisma.discussion.findUnique({ where: { id } });
    if (!discussion) return res.status(404).json({ error: 'Không tìm thấy chủ đề hỏi đáp.' });
    const access = await resolveCourseLearnerAccess(discussion.courseId, userId);
    if (!access || (!access.canManage && discussion.authorId !== userId)) {
      return res.status(403).json({ error: 'Chỉ người hỏi hoặc giảng viên/admin phụ trách mới đánh dấu đã giải quyết.' });
    }
    const isResolved = typeof req.body?.isResolved === 'boolean' ? req.body.isResolved : !discussion.isResolved;
    const updated = await prisma.discussion.update({ where: { id }, data: { isResolved } });
    res.json({ success: true, discussion: updated });
  } catch (err) {
    academicError(res, err);
  }
});

// ============================================================================
// DANH MỤC KHÓA HỌC, QUẢN TRỊ DOANH THU, KIỂM DUYỆT ĐÁNH GIÁ & NHẬT KÝ (BƯỚC 6)
// ============================================================================

app.get('/api/categories', async (_req, res) => {
  try {
    const categories = await prisma.courseCategory.findMany({
      where: { isActive: true },
      orderBy: [{ orderNo: 'asc' }, { name: 'asc' }],
      include: {
        _count: { select: { courses: { where: { status: 'active' } } } },
      },
    });
    res.json({
      items: categories.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        orderNo: c.orderNo,
        activeCourseCount: c._count.courses,
      })),
    });
  } catch (err) {
    academicError(res, err);
  }
});

app.get('/api/admin/categories', authenticateToken, requireAdmin, async (_req, res) => {
  try {
    const categories = await prisma.courseCategory.findMany({
      orderBy: [{ orderNo: 'asc' }, { createdAt: 'desc' }],
      include: { _count: { select: { courses: true } } },
    });
    res.json({
      items: categories.map((c) => ({
        ...c,
        courseCount: c._count.courses,
      })),
    });
  } catch (err) {
    academicError(res, err);
  }
});

app.post('/api/admin/categories', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const name = academicText(req.body?.name);
    if (!name || name.length > 120) {
      return res.status(400).json({ error: 'Tên danh mục không được rỗng và tối đa 120 ký tự.' });
    }
    const slug = slugifyVietnamese(academicText(req.body?.slug) || name);
    if (!slug) return res.status(400).json({ error: 'Slug danh mục không hợp lệ.' });
    const description = academicText(req.body?.description) || null;
    const orderNo = Number.isInteger(Number(req.body?.orderNo)) ? Number(req.body.orderNo) : 0;
    const isActive = req.body?.isActive !== false;

    const existing = await prisma.courseCategory.findUnique({ where: { slug }, select: { id: true } });
    if (existing) return res.status(409).json({ error: 'Slug danh mục đã tồn tại.', code: 'DUPLICATE_SLUG' });

    const created = await prisma.courseCategory.create({
      data: { name, slug, description, orderNo, isActive },
    });
    publicCoursesCache.clear();
    await recordActivityLog({
      actorId: res.locals.userId,
      action: 'CATEGORY_CREATED',
      entityType: 'CourseCategory',
      entityId: created.id,
      metadata: { name, slug },
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, category: created });
  } catch (err) {
    academicError(res, err);
  }
});

app.put('/api/admin/categories/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.courseCategory.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy danh mục.' });

    const name = req.body?.name !== undefined ? academicText(req.body.name) : existing.name;
    if (!name || name.length > 120) {
      return res.status(400).json({ error: 'Tên danh mục không được rỗng và tối đa 120 ký tự.' });
    }
    const slug = req.body?.slug !== undefined ? slugifyVietnamese(academicText(req.body.slug) || name) : existing.slug;
    if (!slug) return res.status(400).json({ error: 'Slug danh mục không hợp lệ.' });
    if (slug !== existing.slug) {
      const clash = await prisma.courseCategory.findUnique({ where: { slug }, select: { id: true } });
      if (clash && clash.id !== id) return res.status(409).json({ error: 'Slug danh mục đã tồn tại.', code: 'DUPLICATE_SLUG' });
    }
    const description = req.body?.description !== undefined ? (academicText(req.body.description) || null) : existing.description;
    const orderNo = req.body?.orderNo !== undefined && Number.isInteger(Number(req.body.orderNo)) ? Number(req.body.orderNo) : existing.orderNo;
    const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : existing.isActive;

    const updated = await prisma.courseCategory.update({
      where: { id },
      data: { name, slug, description, orderNo, isActive },
    });
    publicCoursesCache.clear();
    await recordActivityLog({
      actorId: res.locals.userId,
      action: 'CATEGORY_UPDATED',
      entityType: 'CourseCategory',
      entityId: id,
      metadata: { name, slug, isActive },
      ipAddress: req.ip,
    });
    res.json({ success: true, category: updated });
  } catch (err) {
    academicError(res, err);
  }
});

app.delete('/api/admin/categories/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.courseCategory.findUnique({ where: { id }, select: { id: true, name: true } });
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy danh mục.' });
    await prisma.courseCategory.delete({ where: { id } });
    publicCoursesCache.clear();
    await recordActivityLog({
      actorId: res.locals.userId,
      action: 'CATEGORY_DELETED',
      entityType: 'CourseCategory',
      entityId: id,
      metadata: { name: existing.name },
      ipAddress: req.ip,
    });
    res.json({ success: true });
  } catch (err) {
    academicError(res, err);
  }
});

app.get('/api/admin/reviews', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const status = getQueryString(req.query.status);
    const courseId = getQueryString(req.query.courseId);
    const where: Prisma.CourseReviewWhereInput = {};
    if (status && status !== 'ALL') where.status = status;
    if (courseId && courseId !== 'ALL') where.courseId = courseId;

    const reviews = await prisma.courseReview.findMany({
      where,
      include: {
        course: { select: { id: true, title: true } },
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json({
      items: reviews.map((r) => ({
        id: r.id,
        courseId: r.courseId,
        courseTitle: r.course.title,
        userId: r.userId,
        authorName: r.user.name,
        authorEmail: r.user.email,
        rating: r.rating,
        comment: r.comment,
        status: r.status,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      })),
    });
  } catch (err) {
    academicError(res, err);
  }
});

app.get('/api/admin/analytics/revenue', authenticateToken, requireAdmin, async (_req, res) => {
  try {
    const [orders, payments, outboxCounts] = await Promise.all([
      prisma.courseOrder.findMany({
        include: { items: { select: { courseId: true, courseTitle: true, unitPriceVnd: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.payment.findMany({
        where: { status: 'SUCCEEDED' },
        select: { amountVnd: true, paidAt: true, createdAt: true, provider: true },
      }),
      prisma.notificationOutbox.groupBy({
        by: ['status'],
        _count: true,
      }),
    ]);

    const statusCounts: Record<string, number> = {};
    const courseMap = new Map<string, { courseId: string; courseTitle: string; ordersCount: number; revenueVnd: number }>();
    let totalOrderPaidVnd = 0;
    let totalDiscountVnd = 0;

    for (const o of orders) {
      statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
      if (o.status === 'PAID') {
        totalOrderPaidVnd += o.totalVnd;
        totalDiscountVnd += o.discountVnd;
        for (const item of o.items) {
          const prev = courseMap.get(item.courseId) || {
            courseId: item.courseId,
            courseTitle: item.courseTitle,
            ordersCount: 0,
            revenueVnd: 0,
          };
          prev.ordersCount += 1;
          prev.revenueVnd += item.unitPriceVnd;
          courseMap.set(item.courseId, prev);
        }
      }
    }

    const totalPaymentRevenueVnd = payments.reduce((sum, p) => sum + p.amountVnd, 0);
    const dailyMap = new Map<string, number>();
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    for (const p of payments) {
      const dt = p.paidAt || p.createdAt;
      if (dt < cutoff) continue;
      const day = dt.toISOString().slice(0, 10);
      dailyMap.set(day, (dailyMap.get(day) || 0) + p.amountVnd);
    }

    res.json({
      summary: {
        totalRevenueVnd: totalPaymentRevenueVnd || totalOrderPaidVnd,
        totalDiscountVnd,
        succeededPayments: payments.length,
        totalOrders: orders.length,
        statusCounts,
        outboxCounts: Object.fromEntries(outboxCounts.map((row) => [row.status, row._count])),
      },
      topCourses: [...courseMap.values()].sort((a, b) => b.revenueVnd - a.revenueVnd).slice(0, 10),
      dailyRevenue: [...dailyMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, revenueVnd]) => ({ date, revenueVnd })),
    });
  } catch (err) {
    academicError(res, err);
  }
});

app.get('/api/admin/activity-logs', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const action = getQueryString(req.query.action);
    const entityType = getQueryString(req.query.entityType);
    const where: Prisma.ActivityLogWhereInput = {};
    if (action && action !== 'ALL') where.action = action;
    if (entityType && entityType !== 'ALL') where.entityType = entityType;

    const logs = await prisma.activityLog.findMany({
      where,
      include: { actor: { select: { id: true, name: true, email: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({
      items: logs.map((l) => {
        let parsedMeta: unknown = null;
        if (l.metadata) {
          try { parsedMeta = JSON.parse(l.metadata); } catch { parsedMeta = l.metadata; }
        }
        return {
          id: l.id,
          action: l.action,
          entityType: l.entityType,
          entityId: l.entityId,
          metadata: parsedMeta,
          ipAddress: l.ipAddress,
          createdAt: l.createdAt,
          actor: l.actor,
        };
      }),
    });
  } catch (err) {
    academicError(res, err);
  }
});

// --- CHỨNG NHẬN HOÀN THÀNH KHÓA HỌC & XÁC THỰC CÔNG KHAI ---
async function generateUniqueCertificateCode(): Promise<string> {
  const year = new Date().getFullYear();
  for (let attempt = 0; attempt < 8; attempt++) {
    const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
    const code = `TQ-${year}-${suffix}`;
    const exists = await prisma.courseCertificate.findUnique({ where: { code }, select: { id: true } });
    if (!exists) return code;
  }
  return `TQ-${year}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

async function computeCourseCompletionForCertificate(enrollment: {
  id: string;
  courseId: string;
  userId: string;
  completedCurriculumIndexes?: string | null;
}) {
  const publishedLessons = await prisma.lesson.findMany({
    where: { courseId: enrollment.courseId, status: 'PUBLISHED' },
    select: { id: true },
  });
  if (publishedLessons.length > 0) {
    const lessonIds = publishedLessons.map((l) => l.id);
    const completedCount = await prisma.lessonProgress.count({
      where: {
        enrollmentId: enrollment.id,
        lessonId: { in: lessonIds },
        status: 'COMPLETED',
      },
    });
    const percent = Math.round((completedCount / publishedLessons.length) * 100);
    return {
      totalCount: publishedLessons.length,
      completedCount,
      percent,
      eligible: completedCount >= publishedLessons.length,
    };
  }
  const [courseInfo, verifiedSessions] = await Promise.all([
    prisma.course.findUnique({ where: { id: enrollment.courseId }, select: { lessons: true } }),
    prisma.sessionCompletion.count({ where: { courseId: enrollment.courseId, userId: enrollment.userId } }),
  ]);
  const targetSessions = Math.max(0, Number(courseInfo?.lessons) || 0);
  if (targetSessions > 0) {
    const pct = Math.min(100, Math.round((verifiedSessions / targetSessions) * 100));
    return {
      totalCount: targetSessions,
      completedCount: verifiedSessions,
      percent: pct,
      eligible: verifiedSessions >= targetSessions,
    };
  }
  return {
    totalCount: 0,
    completedCount: verifiedSessions,
    percent: 0,
    eligible: false,
  };
}

function serializeCertificate(cert: {
  id: string;
  code: string;
  courseId: string;
  userId: string;
  studentName: string;
  courseTitle: string;
  instructorName: string;
  status: string;
  issuedAt: Date;
  revokedAt: Date | null;
}) {
  return {
    id: cert.id,
    code: cert.code,
    courseId: cert.courseId,
    userId: cert.userId,
    studentName: cert.studentName,
    courseTitle: cert.courseTitle,
    instructorName: cert.instructorName,
    status: cert.status,
    issuedAt: cert.issuedAt,
    revokedAt: cert.revokedAt,
    verifyUrl: `${getPublicSiteOrigin()}/verify/${encodeURIComponent(cert.code)}`,
  };
}

app.get('/api/my/certificates', authenticateToken, requireLmsAccess, async (_req, res) => {
  try {
    const userId = String(res.locals.userId || '');
    const [certs, enrollments] = await Promise.all([
      prisma.courseCertificate.findMany({
        where: { userId },
        orderBy: { issuedAt: 'desc' },
      }),
      prisma.enrollment.findMany({
        where: { userId, accessStatus: 'ACTIVE' },
        include: {
          course: { select: { id: true, title: true, instructor: true, deliveryMode: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const certByCourse = new Map(certs.map((c) => [c.courseId, c]));
    const courseStatuses = await Promise.all(
      enrollments.map(async (enr) => {
        const evaluation = await evaluateCourseCompletion(prisma, { courseId: enr.courseId, userId: enr.userId, legacy: computeCourseCompletionForCertificate });
        const completion = evaluation?.configured
          ? {
            totalCount: evaluation.metrics.totalLessons, completedCount: evaluation.metrics.completedLessons,
            percent: Math.round(evaluation.metrics.lessonPercent ?? 0), eligible: evaluation.eligible,
            configured: true, missingReasons: evaluation.missingReasons,
          }
          : { ...(evaluation?.legacy ?? await computeCourseCompletionForCertificate(enr)), configured: false, missingReasons: evaluation?.missingReasons ?? [] };
        const existing = certByCourse.get(enr.courseId);
        return {
          courseId: enr.courseId,
          courseTitle: enr.course.title,
          instructorName: enr.course.instructor || 'TQ Academy',
          deliveryMode: enr.course.deliveryMode,
          ...completion,
          certificateCode: existing?.code ?? null,
          certificateStatus: existing?.status ?? null,
        };
      })
    );

    res.json({
      items: certs.map(serializeCertificate),
      courses: courseStatuses,
    });
  } catch (err) {
    academicError(res, err);
  }
});

app.post('/api/my/certificates/issue', authenticateToken, requireLmsAccess, async (req, res) => {
  try {
    const userId = String(res.locals.userId || '');
    const courseId = academicText(req.body?.courseId);
    if (!courseId) return res.status(400).json({ error: 'Thiếu mã khóa học.' });

    const [enrollment, user, existing] = await Promise.all([
      prisma.enrollment.findUnique({
        where: { courseId_userId: { courseId, userId } },
        include: { course: { select: { id: true, title: true, instructor: true } } },
      }),
      prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } }),
      prisma.courseCertificate.findUnique({ where: { courseId_userId: { courseId, userId } } }),
    ]);

    if (!enrollment || enrollment.accessStatus !== 'ACTIVE' || !user) {
      return res.status(403).json({ error: 'Bạn chưa ghi danh khóa học này.' });
    }
    if (existing) {
      if (existing.status === 'REVOKED') {
        return res.status(403).json({ error: 'Chứng nhận khóa học này đã bị thu hồi.', code: 'CERTIFICATE_REVOKED' });
      }
      return res.json({ success: true, alreadyIssued: true, certificate: serializeCertificate(existing) });
    }

    const evaluation = await evaluateCourseCompletion(prisma, { courseId, userId, legacy: computeCourseCompletionForCertificate });
    if (evaluation && !evaluation.eligible) {
      if (evaluation.configured) {
        return res.status(400).json({
          error: `Bạn chưa đạt điều kiện hoàn thành khóa học: ${evaluation.missingReasons.join(' ')}`,
          code: 'COMPLETION_CRITERIA_NOT_MET',
          missingReasons: evaluation.missingReasons,
          completion: evaluation,
        });
      }
      const completion = evaluation.legacy!;
      return res.status(400).json({
        error: `Bạn cần hoàn thành 100% khóa học trước khi nhận chứng nhận (hiện tại: ${completion.percent}%).`,
        code: 'INCOMPLETE_COURSE',
        completion,
      });
    }

    const code = await generateUniqueCertificateCode();
    const created = await prisma.courseCertificate.create({
      data: {
        code,
        courseId: enrollment.course.id,
        userId: user.id,
        studentName: user.name,
        courseTitle: enrollment.course.title,
        instructorName: enrollment.course.instructor || 'TQ Academy',
        status: 'ISSUED',
        issuedById: user.id,
      },
    });
    res.status(201).json({ success: true, certificate: serializeCertificate(created) });
  } catch (err) {
    academicError(res, err);
  }
});

app.get('/api/admin/certificates', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const status = getQueryString(req.query.status);
    const courseId = getQueryString(req.query.courseId);
    const where: Prisma.CourseCertificateWhereInput = {};
    if (status && status !== 'ALL') where.status = status;
    if (courseId && courseId !== 'ALL') where.courseId = courseId;

    const items = await prisma.courseCertificate.findMany({
      where,
      orderBy: { issuedAt: 'desc' },
      take: 200,
    });
    res.json({ items: items.map(serializeCertificate) });
  } catch (err) {
    academicError(res, err);
  }
});

app.post('/api/admin/certificates/issue', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const adminId = String(res.locals.userId || '');
    const courseId = academicText(req.body?.courseId);
    const userId = academicText(req.body?.userId);
    if (!courseId || !userId) return res.status(400).json({ error: 'Cần nhập đủ mã khóa học và mã học viên.' });

    const [enrollment, user, existing] = await Promise.all([
      prisma.enrollment.findUnique({
        where: { courseId_userId: { courseId, userId } },
        include: { course: { select: { id: true, title: true, instructor: true } } },
      }),
      prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true } }),
      prisma.courseCertificate.findUnique({ where: { courseId_userId: { courseId, userId } } }),
    ]);
    if (!enrollment || enrollment.accessStatus !== 'ACTIVE' || !user) {
      return res.status(404).json({ error: 'Học viên chưa ghi danh khóa học này.' });
    }

    let cert = existing;
    if (cert) {
      cert = await prisma.courseCertificate.update({
        where: { id: cert.id },
        data: { status: 'ISSUED', revokedAt: null, issuedById: adminId },
      });
    } else {
      const code = await generateUniqueCertificateCode();
      cert = await prisma.courseCertificate.create({
        data: {
          code,
          courseId: enrollment.course.id,
          userId: user.id,
          studentName: user.name,
          courseTitle: enrollment.course.title,
          instructorName: enrollment.course.instructor || 'TQ Academy',
          status: 'ISSUED',
          issuedById: adminId,
        },
      });
    }

    await recordActivityLog({
      actorId: adminId,
      action: 'CERTIFICATE_ISSUED',
      entityType: 'CourseCertificate',
      entityId: cert.id,
      metadata: { code: cert.code, courseId, userId },
      ipAddress: req.ip,
    });

    res.status(existing ? 200 : 201).json({ success: true, certificate: serializeCertificate(cert) });
  } catch (err) {
    academicError(res, err);
  }
});

app.patch('/api/admin/certificates/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const adminId = String(res.locals.userId || '');
    const id = String(req.params.id);
    const status = academicText(req.body?.status).toUpperCase();
    if (status !== 'ISSUED' && status !== 'REVOKED') {
      return res.status(400).json({ error: 'Trạng thái chứng nhận chỉ chấp nhận ISSUED hoặc REVOKED.' });
    }

    const existing = await prisma.courseCertificate.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy chứng nhận.' });

    const updated = await prisma.courseCertificate.update({
      where: { id },
      data: {
        status,
        revokedAt: status === 'REVOKED' ? new Date() : null,
      },
    });

    await recordActivityLog({
      actorId: adminId,
      action: 'CERTIFICATE_STATUS_UPDATED',
      entityType: 'CourseCertificate',
      entityId: updated.id,
      metadata: { code: updated.code, status },
      ipAddress: req.ip,
    });

    res.json({ success: true, certificate: serializeCertificate(updated) });
  } catch (err) {
    academicError(res, err);
  }
});

app.get('/api/public/certificates/:code', async (req, res) => {
  try {
    const code = decodeURIComponent(String(req.params.code || '')).trim().toUpperCase();
    if (!code || code.length > 64) {
      return res.status(400).json({ valid: false, error: 'Mã chứng nhận không hợp lệ.' });
    }
    const cert = await prisma.courseCertificate.findUnique({ where: { code } });
    if (!cert) {
      return res.status(404).json({ valid: false, error: 'Không tìm thấy chứng nhận với mã này.' });
    }
    res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=120');
    res.json({
      valid: cert.status === 'ISSUED',
      certificate: {
        code: cert.code,
        studentName: cert.studentName,
        courseTitle: cert.courseTitle,
        instructorName: cert.instructorName,
        status: cert.status,
        issuedAt: cert.issuedAt,
        revokedAt: cert.revokedAt,
      },
    });
  } catch (err) {
    academicError(res, err);
  }
});

// --- 1. VIDEO RECORDING BUỔI HỌC ---
app.get('/api/recordings', authenticateToken, requireLmsAccess, async (req, res) => {
  try {
    const courseIdFilter = typeof req.query.courseId === 'string' ? req.query.courseId.trim() : '';
    const userId = res.locals.userId;
    const dbUser = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!dbUser) return res.status(401).json({ error: 'Phiên đăng nhập không còn hợp lệ.' });
    const userRole = effectiveRole(dbUser.role);

    const where: any = {};
    if (courseIdFilter && courseIdFilter !== 'ALL') {
      where.courseId = courseIdFilter;
    }

    if (userRole !== 'ADMIN' && userRole !== 'INSTRUCTOR') {
      const enrollments = await prisma.enrollment.findMany({
        where: { userId, accessStatus: 'ACTIVE' },
        select: { courseId: true, registeredScheduleId: true, registeredScheduleIds: true },
      });
      const enrolledIds = enrollments.map((e) => e.courseId);
      // Video riêng lớp chỉ học viên lớp đó xem; video không gắn lớp dùng chung cho khóa.
      // Người đã chuyển lớp vẫn xem lại được video lớp cũ đăng trước thời điểm chuyển.
      const transfers = await prisma.classTransferLog.findMany({
        where: { userId }, select: { fromScheduleId: true, createdAt: true },
      });
      where.OR = [
        { scheduleId: null },
        { scheduleId: { in: ['', ...enrollments.flatMap(parseScheduleIds)] } },
        ...transfers.flatMap((log) => log.fromScheduleId
          ? [{ scheduleId: log.fromScheduleId, createdAt: { lte: log.createdAt } }] : []),
      ];
      if (enrolledIds.length === 0) {
        return res.json([]);
      }
      if (where.courseId) {
        if (!enrolledIds.includes(where.courseId)) return res.json([]);
      } else {
        where.courseId = { in: enrolledIds };
      }
    } else if (userRole === 'INSTRUCTOR') {
      const scope = await instructorScope(userId);
      where.OR = [
        { scheduleId: null, courseId: { in: [...scope.courseIds] } },
        { scheduleId: { in: [...scope.taught] } },
        { courseId: { in: [...scope.owned] }, scheduleId: { notIn: [...scope.foreign] } },
      ];
    }

    const recordings = await (prisma as any).sessionRecording.findMany({
      where,
      orderBy: [{ sessionDate: 'desc' }, { createdAt: 'desc' }],
    });
    res.json(recordings);
  } catch (err) {
    console.error('GET /api/recordings error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách video buổi học.' });
  }
});

app.post('/api/recordings', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const { courseId, scheduleId, title, sessionDate, videoUrl, duration, summary, notifyEmail } = req.body;
    const cleanTitle = String(title || '').trim();
    const cleanDate = String(sessionDate || '').trim();
    const cleanVideoUrl = normalizeHttpUrl(videoUrl);

    if (!courseId || !String(courseId).trim()) {
      return res.status(400).json({ error: 'Vui lòng chọn lớp học.' });
    }
    if (!cleanTitle || cleanTitle.length > 200) {
      return res.status(400).json({ error: 'Tiêu đề buổi học bắt buộc và tối đa 200 ký tự.' });
    }
    if (!cleanDate) {
      return res.status(400).json({ error: 'Vui lòng chọn ngày học (YYYY-MM-DD).' });
    }
    if (!cleanVideoUrl) {
      return res.status(400).json({ error: 'Link video Recording phải là URL http:// hoặc https:// hợp lệ.' });
    }

    const course = await prisma.course.findUnique({
      where: { id: String(courseId).trim() },
      include: { enrollments: { where: { accessStatus: 'ACTIVE' }, include: { user: { select: { email: true } } } }, schedules: { select: { id: true, teacherId: true } } },
    });
    if (!course) return res.status(404).json({ error: 'Không tìm thấy khóa học.' });
    const cleanScheduleId = scheduleId ? String(scheduleId).trim() : '';
    const targetClass = course.schedules.find((s) => s.id === cleanScheduleId);
    if (targetClass ? isForeignClass(res.locals, { teacherId: targetClass.teacherId, course })
      : isForeignInstructor(res.locals, course.instructorId)) {
      return res.status(403).json({ error: 'Bạn chỉ có thể đăng video cho lớp hoặc khóa học mình phụ trách.' });
    }
    if (cleanScheduleId && !course.schedules.some((s) => s.id === cleanScheduleId)) {
      return res.status(400).json({ error: 'Ca học không thuộc khóa học đã chọn.' });
    }

    const author = await prisma.user.findUnique({
      where: { id: res.locals.userId },
      select: { id: true, name: true },
    });

    const recording = await (prisma as any).sessionRecording.create({
      data: {
        courseId: course.id,
        courseTitle: course.title,
        scheduleId: cleanScheduleId || null,
        title: cleanTitle,
        sessionDate: cleanDate,
        videoUrl: cleanVideoUrl,
        duration: duration ? String(duration).trim().slice(0, 40) : null,
        summary: summary ? String(summary).trim().slice(0, 2000) : null,
        instructorId: author?.id || res.locals.userId,
        instructorName: author?.name || course.instructor || 'Giảng viên',
      },
    });

    let emailSummary: any = null;
    if (notifyEmail !== false) {
      // Giảng viên chỉ dạy lớp (không phụ trách khóa) thì chỉ báo cho học viên lớp đó.
      const classOnly = res.locals.userRole === 'INSTRUCTOR' && course.instructorId !== res.locals.userId;
      const studentEmails = course.enrollments
        .filter((e) => !classOnly || parseScheduleIds(e).includes(cleanScheduleId))
        .map((e) => e.user?.email).filter(Boolean) as string[];
      if (studentEmails.length > 0) {
        const subject = `[Video buổi học mới] ${course.title} — ${cleanTitle}`;
        const html = buildAcademicEmailHtml(
          'Giảng viên vừa đăng lại video buổi học',
          [
            `Lớp học: <strong>${escapeHtml(course.title)}</strong>`,
            `Buổi học: <strong>${escapeHtml(cleanTitle)}</strong> (ngày ${escapeHtml(cleanDate)})`,
            `Giảng viên: <strong>${escapeHtml(recording.instructorName)}</strong>`,
            recording.summary ? `Tóm tắt: ${escapeHtml(recording.summary)}` : '',
            'Bạn có thể đăng nhập cổng học viên hoặc mở trực tiếp đường dẫn bên dưới để xem lại buổi học.',
          ],
          'Xem lại Video buổi học',
          cleanVideoUrl,
          { badge: 'HỌC LIỆU & RECORDING' }
        );
        emailSummary = await sendBulkAcademicEmails(studentEmails, subject, html, 'RECORDING_UPLOADED', course.id);
      }
    }

    res.status(201).json({ recording, emailSummary });
  } catch (err) {
    console.error('POST /api/recordings error:', err);
    res.status(500).json({ error: 'Không thể đăng video buổi học.' });
  }
});

app.put('/api/recordings/:id', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const existing = await (prisma as any).sessionRecording.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy buổi recording.' });
    if (res.locals.userRole !== 'ADMIN' && existing.instructorId !== res.locals.userId) {
      return res.status(403).json({ error: 'Bạn chỉ có thể chỉnh sửa video do mình đăng.' });
    }
    if (await isForeignTarget(res.locals, existing.courseId, existing.scheduleId)) {
      return res.status(403).json({ error: 'Bạn không còn phụ trách lớp hoặc khóa học của video này.' });
    }

    const { title, sessionDate, videoUrl, duration, summary } = req.body;
    const cleanUrl = videoUrl !== undefined ? normalizeHttpUrl(videoUrl) : existing.videoUrl;
    if (!cleanUrl) {
      return res.status(400).json({ error: 'Link video phải là URL http:// hoặc https:// hợp lệ.' });
    }

    const updated = await (prisma as any).sessionRecording.update({
      where: { id },
      data: {
        title: title !== undefined ? String(title).trim().slice(0, 200) : existing.title,
        sessionDate: sessionDate !== undefined ? String(sessionDate).trim() : existing.sessionDate,
        videoUrl: cleanUrl,
        duration: duration !== undefined ? String(duration || '').trim().slice(0, 40) : existing.duration,
        summary: summary !== undefined ? String(summary || '').trim().slice(0, 2000) : existing.summary,
      },
    });
    res.json(updated);
  } catch (err) {
    console.error('PUT /api/recordings/:id error:', err);
    res.status(500).json({ error: 'Không thể cập nhật buổi recording.' });
  }
});

app.delete('/api/recordings/:id', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const existing = await (prisma as any).sessionRecording.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy buổi recording.' });
    if (res.locals.userRole !== 'ADMIN' && existing.instructorId !== res.locals.userId) {
      return res.status(403).json({ error: 'Bạn chỉ có thể xóa video do mình đăng.' });
    }
    if (await isForeignTarget(res.locals, existing.courseId, existing.scheduleId)) {
      return res.status(403).json({ error: 'Bạn không còn phụ trách lớp hoặc khóa học của video này.' });
    }
    await (prisma as any).sessionRecording.delete({ where: { id } });
    res.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/recordings/:id error:', err);
    res.status(500).json({ error: 'Không thể xóa buổi recording.' });
  }
});

// --- 2. HỌC VIÊN XIN VẮNG MẶT & GIẢNG VIÊN XÁC NHẬN ---
app.get('/api/absence-requests', authenticateToken, requireLmsAccess, async (req, res) => {
  try {
    const userId = res.locals.userId;
    const dbUser = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!dbUser) return res.status(401).json({ error: 'Phiên đăng nhập không còn hợp lệ.' });
    const userRole = effectiveRole(dbUser.role);
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const courseIdFilter = typeof req.query.courseId === 'string' ? req.query.courseId.trim() : '';

    const where: any = {};
    if (statusFilter && ['PENDING', 'APPROVED', 'REJECTED'].includes(statusFilter)) {
      where.status = statusFilter;
    }
    if (courseIdFilter && courseIdFilter !== 'ALL') {
      where.courseId = courseIdFilter;
    }

    if (userRole === 'INSTRUCTOR') {
      const scope = await instructorScope(userId);
      where.OR = [
        { scheduleId: { in: [...scope.taught] } },
        { courseId: { in: [...scope.owned] }, scheduleId: null },
        { courseId: { in: [...scope.owned] }, scheduleId: { notIn: [...scope.foreign] } },
      ];
    } else if (userRole !== 'ADMIN') {
      where.userId = userId;
    }

    const list = await (prisma as any).absenceRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    res.json(list);
  } catch (err) {
    console.error('GET /api/absence-requests error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách đơn xin vắng mặt.' });
  }
});

app.post('/api/absence-requests', authenticateToken, requireLmsAccess, async (req, res) => {
  try {
    const { courseId, scheduleId, sessionDate, reason } = req.body;
    const cleanReason = String(reason || '').trim();
    const cleanDate = String(sessionDate || '').trim();

    if (!courseId || !String(courseId).trim()) {
      return res.status(400).json({ error: 'Vui lòng chọn lớp học xin vắng.' });
    }
    if (!cleanDate) {
      return res.status(400).json({ error: 'Vui lòng chọn ngày học xin vắng.' });
    }
    if (!cleanReason || cleanReason.length > 1000) {
      return res.status(400).json({ error: 'Vui lòng nhập lý do xin vắng (tối đa 1000 ký tự).' });
    }

    const student = await prisma.user.findUnique({
      where: { id: res.locals.userId },
      select: { id: true, name: true, email: true },
    });
    if (!student) return res.status(404).json({ error: 'Không tìm thấy tài khoản học viên.' });

    const course = await prisma.course.findUnique({
      where: { id: String(courseId).trim() },
      include: { schedules: true },
    });
    if (!course) return res.status(404).json({ error: 'Không tìm thấy lớp học.' });

    const enrollment = await prisma.enrollment.findUnique({
      where: { courseId_userId: { courseId: course.id, userId: student.id } },
    });
    if (!enrollment || enrollment.accessStatus !== 'ACTIVE') return res.status(403).json({ error: 'Bạn chưa ghi danh khóa học này.' });
    // Không gửi scheduleId mà chỉ học một lớp của khóa thì gắn lớp đó để đúng giảng viên nhận đơn.
    const ownClasses = course.schedules.filter((s) => parseScheduleIds(enrollment).includes(s.id));
    const matchedSchedule = scheduleId
      ? course.schedules.find((s) => s.id === String(scheduleId).trim())
      : ownClasses.length === 1 ? ownClasses[0] : null;
    if (scheduleId && (!matchedSchedule || !parseScheduleIds(enrollment).includes(matchedSchedule.id))) {
      return res.status(403).json({ error: 'Bạn không thuộc ca học này.' });
    }

    const created = await (prisma as any).absenceRequest.create({
      data: {
        courseId: course.id,
        courseTitle: course.title,
        scheduleId: matchedSchedule?.id || null,
        scheduleName: matchedSchedule ? `${matchedSchedule.name} (${matchedSchedule.days} · ${matchedSchedule.time})` : null,
        userId: student.id,
        studentName: student.name,
        studentEmail: student.email,
        sessionDate: cleanDate,
        reason: cleanReason,
        status: 'PENDING',
      },
    });

    // Báo Gmail cho giảng viên phụ trách nếu có email
    const teacherId = matchedSchedule?.teacherId ?? course.instructorId;
    if (teacherId) {
      const instructor = await prisma.user.findUnique({
        where: { id: teacherId },
        select: { email: true },
      });
      if (instructor?.email) {
        await sendAcademicEmail({
          toEmail: instructor.email,
          subject: `[Đơn xin vắng mặt] ${student.name} — ${course.title} (${cleanDate})`,
          html: buildAcademicEmailHtml(
            'Học viên vừa gửi đơn xin vắng mặt',
            [
              `Học viên: <strong>${escapeHtml(student.name)}</strong> (${escapeHtml(student.email)})`,
              `Lớp học: <strong>${escapeHtml(course.title)}</strong>`,
              created.scheduleName ? `Ca học: <strong>${escapeHtml(created.scheduleName)}</strong>` : '',
              `Ngày nghỉ: <strong>${escapeHtml(cleanDate)}</strong>`,
              'Vui lòng đăng nhập cổng Giảng viên để xác nhận và phản hồi cho học viên.',
            ],
            'Mở Cổng Giảng viên',
            `${getLmsSiteOrigin()}/dashboard`,
            {
              badge: 'ĐƠN XIN VẮNG MẶT',
              calloutTitle: 'Lý do xin vắng',
              calloutHtml: escapeHtml(cleanReason).replace(/\r?\n/g, '<br/>'),
            }
          ),
          type: 'ABSENCE_REQUEST',
          courseId: course.id,
        });
      }
    }

    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/absence-requests error:', err);
    res.status(500).json({ error: 'Không thể gửi đơn xin vắng mặt.' });
  }
});

app.patch('/api/absence-requests/:id/review', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const id = String(req.params.id);
    const { status, instructorNote } = req.body;
    if (status !== 'APPROVED' && status !== 'REJECTED') {
      return res.status(400).json({ error: 'Trạng thái duyệt phải là APPROVED hoặc REJECTED.' });
    }

    const existing = await (prisma as any).absenceRequest.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy đơn xin vắng.' });
    if (await isForeignTarget(res.locals, existing.courseId, existing.scheduleId)) {
      return res.status(403).json({ error: 'Bạn chỉ có thể duyệt đơn của lớp mình phụ trách.' });
    }

    const reviewer = await prisma.user.findUnique({
      where: { id: res.locals.userId },
      select: { id: true, name: true },
    });

    const cleanNote = instructorNote ? String(instructorNote).trim().slice(0, 1000) : null;

    const updated = await (prisma as any).absenceRequest.update({
      where: { id },
      data: {
        status,
        instructorNote: cleanNote,
        reviewedById: reviewer?.id || res.locals.userId,
        reviewedByName: reviewer?.name || 'Giảng viên',
        reviewedAt: new Date(),
      },
    });

    const statusLabel = status === 'APPROVED' ? 'Đã xác nhận cho phép nghỉ' : 'Chưa duyệt đơn xin vắng';
    const emailStatus = await sendAcademicEmail({
      toEmail: existing.studentEmail,
      subject: `[${statusLabel}] ${existing.courseTitle} — ngày ${existing.sessionDate}`,
      html: buildAcademicEmailHtml(
        statusLabel,
        [
          `Giảng viên <strong>${escapeHtml(updated.reviewedByName || 'Giảng viên')}</strong> đã cập nhật đơn xin vắng mặt của bạn cho lớp <strong>${escapeHtml(existing.courseTitle)}</strong> ngày <strong>${escapeHtml(existing.sessionDate)}</strong>.`,
          `Kết quả: <strong>${statusLabel}</strong>`,
          'Bạn nhớ xem lại video Recording buổi học ngay khi giảng viên đăng lên trên Cổng học viên nhé.',
        ],
        'Mở Cổng Học viên TQ Academy',
        `${getLmsSiteOrigin()}/dashboard`,
        {
          badge: 'XÁC NHẬN VẮNG MẶT',
          greeting: `Chào <strong>${escapeHtml(existing.studentName)}</strong>,`,
          calloutTitle: cleanNote ? 'Lời nhắn từ giảng viên' : undefined,
          calloutHtml: cleanNote ? escapeHtml(cleanNote).replace(/\r?\n/g, '<br/>') : undefined,
        }
      ),
      type: 'ABSENCE_REVIEWED',
      courseId: existing.courseId,
    });

    res.json({
      request: updated,
      emailSummary: {
        total: 1,
        sent: emailStatus === 'SENT' ? 1 : 0,
        skipped: emailStatus === 'SKIPPED' ? 1 : 0,
        failed: emailStatus === 'FAILED' ? 1 : 0,
        smtpConfigured: isSmtpConfigured(),
      },
    });
  } catch (err) {
    console.error('PATCH /api/absence-requests/:id/review error:', err);
    res.status(500).json({ error: 'Không thể cập nhật trạng thái đơn xin vắng.' });
  }
});

// --- 3. HỌC VIÊN XEM LỊCH HỌC & GIẢNG VIÊN XẾP LỚP / CA ---
app.get('/api/academic/my-schedule', authenticateToken, requireLmsAccess, async (req, res) => {
  try {
    const userId = res.locals.userId;
    const enrollments = await prisma.enrollment.findMany({
      where: { userId, accessStatus: 'ACTIVE' },
      include: {
        course: { include: { schedules: { where: { isPublished: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const allSchedules = await prisma.schedule.findMany({
      where: { id: { in: enrollments.flatMap(parseScheduleIds) } }, include: timetableInclude,
    });
    const placements = await buildStudentPlacements(prisma, userId, enrollments, allSchedules);

    const items = enrollments.map((enr, index) => {
      const assignedIds = parseScheduleIds(enr);
      const assignedSchedules = enr.course.schedules.filter((s) => assignedIds.includes(s.id));
      return {
        placement: placements[index],
        enrollmentId: enr.id,
        courseId: enr.courseId,
        courseTitle: enr.course.title,
        instructor: enr.course.instructor,
        thumbnail: enr.course.thumbnail,
        assignedSchedules,
        allCourseSchedules: enr.course.schedules.map((schedule) => studentScheduleView(schedule, new Set(assignedIds))),
      };
    });

    res.json(items);
  } catch (err) {
    console.error('GET /api/academic/my-schedule error:', err);
    res.status(500).json({ error: 'Không thể tải lịch học của bạn.' });
  }
});

app.get('/api/academic/students', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const limit = parseLimit(req.query.limit, 200, 500);
    const instructorId = res.locals.userRole === 'INSTRUCTOR' ? String(res.locals.userId) : null;
    const payload = await academicStudentsCache.getOrLoad(`${instructorId || 'admin'}:${limit}`, async () => {
      const scope = instructorId ? await instructorScope(instructorId) : null;
      const visible = scope ? (await prisma.enrollment.findMany({
        where: { courseId: { in: [...scope.courseIds] }, accessStatus: 'ACTIVE' },
        select: { id: true, userId: true, courseId: true, registeredScheduleId: true, registeredScheduleIds: true },
      })).filter(scope.sees) : [];
      const classes = instructorId ? { where: taughtClassWhere(instructorId) } : true;
      const [rawStudents, courses, enrollments] = await Promise.all([
        prisma.user.findMany({
          where: {
            role: { notIn: ['ADMIN', 'INSTRUCTOR'] },
            ...(scope ? { id: { in: visible.map((row) => row.userId) } } : {}),
          },
          select: { id: true, name: true, email: true, role: true, studentCode: true, createdAt: true, studentProfile: { select: { studentCode: true } } },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: limit,
        }),
        prisma.course.findMany({
          where: { status: 'active', ...(scope ? { id: { in: [...scope.courseIds] } } : {}) },
          include: { schedules: classes },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.enrollment.findMany({
          where: scope ? { id: { in: visible.map((row) => row.id) } } : { accessStatus: 'ACTIVE' },
          select: {
            id: true,
            userId: true,
            courseId: true,
            registeredScheduleId: true,
            registeredScheduleIds: true,
            updatedAt: true,
            user: { select: { name: true, email: true, studentCode: true, studentProfile: { select: { studentCode: true } } } },
            course: { select: { title: true, schedules: classes } },
          },
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
          take: limit,
        }),
      ]);

      const students = rawStudents.map(({ studentProfile, ...rest }) => ({
        ...rest,
        studentCode: studentProfile?.studentCode ?? null,
      }));

      const mappedEnrollments = enrollments.map((enr) => {
        const assignedIds = parseScheduleIds(enr).filter((id) => !scope || scope.taught.has(id));
        return {
          id: enr.id,
          userId: enr.userId,
          studentName: enr.user?.name || 'Học viên',
          studentEmail: enr.user?.email || '',
          studentCode: enr.user?.studentProfile?.studentCode ?? null,
          courseId: enr.courseId,
          courseTitle: enr.course?.title || '',
          assignedScheduleIds: assignedIds,
          assignedSchedules: (enr.course?.schedules || []).filter((s) => assignedIds.includes(s.id)),
          updatedAt: enr.updatedAt,
        };
      });

      return { students: students.map((s) => ({ ...s, role: effectiveRole(s.role) })), courses, enrollments: mappedEnrollments };
    });
    res.set('Cache-Control', 'private, no-store');
    res.json(payload);
  } catch (err) {
    console.error('GET /api/academic/students error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách xếp lớp.' });
  }
});

app.post('/api/academic/assign-student', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const { userId, courseId, scheduleIds, notifyEmail } = req.body;
    if (!userId || !courseId) {
      return res.status(400).json({ error: 'Vui lòng chọn học viên và khóa học.' });
    }

    const [student, course, actor] = await Promise.all([
      prisma.user.findUnique({ where: { id: String(userId) }, select: { id: true, name: true, email: true, role: true } }),
      prisma.course.findUnique({ where: { id: String(courseId) }, include: { schedules: true } }),
      prisma.user.findUnique({ where: { id: res.locals.userId }, select: { name: true } }),
    ]);

    if (!student) return res.status(404).json({ error: 'Không tìm thấy học viên.' });
    if (!course) return res.status(404).json({ error: 'Không tìm thấy khóa học.' });
    const scope = res.locals.userRole === 'INSTRUCTOR' ? await instructorScope(res.locals.userId) : null;
    const forbidden = { error: 'Bạn chỉ có quyền xếp lịch cho lớp và học viên mình phụ trách.' };
    if (scope && !scope.courseIds.has(course.id)) return res.status(403).json(forbidden);

    const validScheduleIdSet = new Set(course.schedules.map((s) => s.id));
    const cleanScheduleIds = Array.isArray(scheduleIds)
      ? scheduleIds.map(String).filter((id) => validScheduleIdSet.has(id))
      : [];
    if (scope) {
      const current = await prisma.enrollment.findUnique({
        where: { courseId_userId: { courseId: course.id, userId: student.id } },
      });
      if (!current || current.accessStatus !== 'ACTIVE') {
        return res.status(403).json({
          code: 'ADMIN_APPROVAL_REQUIRED',
          error: 'Chỉ quản trị viên được cấp quyền học viên mới vào khóa học.',
        });
      }
      if (!scope.sees(current)) return res.status(403).json(forbidden);
      // Lớp của giảng viên khác: không được thêm, và phần học viên đã có thì giữ nguyên.
      const kept = current ? parseScheduleIds(current).filter((id) => scope.foreign.has(id)) : [];
      if (cleanScheduleIds.some((id) => scope.foreign.has(id) && !kept.includes(id))) return res.status(403).json(forbidden);
      cleanScheduleIds.push(...kept.filter((id) => !cleanScheduleIds.includes(id)));
    }

    const assignedSchedules = course.schedules.filter((s) => cleanScheduleIds.includes(s.id));
    const scheduleDesc =
      assignedSchedules.length > 0
        ? assignedSchedules.map((s) => `${s.name} (${s.days || 'Lịch học'} · ${s.time})`).join(', ')
        : 'Chưa xếp ca cụ thể';

    const result = await scheduleTransaction(async (tx) => {
      const existing = await tx.enrollment.findUnique({
        where: { courseId_userId: { courseId: course.id, userId: student.id } },
      });
      const wasRevoked = Boolean(existing && existing.accessStatus === 'REVOKED');
      if ((!existing || wasRevoked) && res.locals.userRole !== 'ADMIN') {
        return {
          status: 403,
          body: {
            code: 'ADMIN_APPROVAL_REQUIRED',
            error: 'Chỉ quản trị viên được cấp quyền học viên mới vào khóa học.',
          },
        };
      }
      if ((!existing || wasRevoked) && !canReceiveCourseGrant(student.role)) {
        return { status: 403, body: { error: 'Chỉ có thể ghi danh tài khoản học viên vào khóa học.' } };
      }
      // Chỉ kiểm sĩ số các lớp học viên chưa ở trong đó.
      const currentIds = new Set(existing ? parseScheduleIds(existing) : []);
      for (const schedule of assignedSchedules) {
        if (!currentIds.has(schedule.id) && await isClassFull(tx, schedule)) return { status: 409, body: CLASS_FULL };
      }

      let historyArr: any[] = [];
      if (existing?.history) {
        try {
          historyArr = JSON.parse(existing.history);
        } catch {}
      }
      historyArr.unshift({
        time: new Date().toLocaleString('vi-VN'),
        action: `${actor?.name || 'Giảng viên'} xếp lớp/ca: ${scheduleDesc}`,
      });

      if (!existing) {
        await ensureStudentProfile(tx, student.id);
      }
      if (wasRevoked) {
        historyArr.unshift({ time: new Date().toISOString(), action: 'REACTIVATED' });
      }

      const enrollment = existing
        ? await tx.enrollment.update({
            where: { id: existing.id },
            data: {
              registeredScheduleId: cleanScheduleIds[0] || null,
              registeredScheduleIds: JSON.stringify(cleanScheduleIds),
              history: JSON.stringify(historyArr.slice(0, 30)),
              ...(wasRevoked ? { accessStatus: 'ACTIVE', revokedAt: null, revokedReason: '' } : {}),
            },
          })
        : await tx.enrollment.create({
            data: {
              courseId: course.id,
              userId: student.id,
              completedCurriculumIndexes: '[]',
              registeredScheduleId: cleanScheduleIds[0] || null,
              registeredScheduleIds: JSON.stringify(cleanScheduleIds),
              history: JSON.stringify(historyArr),
            },
          });

      if (student.role === 'GUEST' || wasRevoked) {
        await promoteGuestAfterGrant(tx, student.id);
      }

      return { enrollment };
    }, true);
    if (!('enrollment' in result)) return res.status(result.status).json(result.body);
    const { enrollment } = result;

    invalidateAdminStatsCache();
    academicStudentsCache.clear();
    let emailSummary: any = null;
    const publishedSchedules = assignedSchedules.filter((schedule) => schedule.isPublished);
    if (notifyEmail !== false && student.email && publishedSchedules.length) {
      const publishedDescription = publishedSchedules.map((schedule) => `${schedule.name} (${schedule.days} · ${schedule.time})`).join(', ');
      const siteOrigin = getPublicSiteOrigin();
      const subject = `[Xếp lịch học] ${course.title} — ${assignedSchedules[0]?.code ? `${assignedSchedules[0].code} · ` : ''}${assignedSchedules[0]?.name || 'Cập nhật ca học'}`;
      const primary = assignedSchedules[0];
      const meetLink = primary?.meetLink || '';
      const roomLine = primary?.room ? `Phòng học / Hình thức: <strong>${escapeHtml(primary.room)}</strong>` : '';
      const html = buildAcademicEmailHtml(
        'Thông báo xếp lớp & lịch học của bạn',
        [
          `Trung tâm đã xếp lịch học cho bạn ở lớp <strong>${escapeHtml(course.title)}</strong> do giảng viên <strong>${escapeHtml(primary?.instructorName || course.instructor)}</strong> phụ trách.`,
          `Ca học của bạn: <strong>${escapeHtml(publishedDescription)}</strong>`,
          roomLine,
          meetLink ? `Link phòng học trực tuyến: <a href="${escapeHtml(meetLink)}">${escapeHtml(meetLink)}</a>` : '',
          `Vui lòng đăng nhập hệ thống để kiểm tra lịch học chi tiết. <strong>Nếu lịch học này chưa phù hợp, vui lòng liên hệ trực tiếp với trung tâm (<a href="${siteOrigin}/contact">${siteOrigin}/contact</a> hoặc phản hồi email này) để được hỗ trợ xếp lịch mới.</strong>`,
        ],
        'Kiểm tra Lịch học của tôi',
        `${getLmsSiteOrigin()}/dashboard/schedule`,
        {
          badge: 'XẾP LỊCH HỌC',
          greeting: `Chào <strong>${escapeHtml(student.name)}</strong>,`,
        }
      );
      emailSummary = await sendBulkAcademicEmails([student.email], subject, html, 'SCHEDULE_ASSIGNED', course.id);
    }

    res.json({
      enrollment, emailSummary,
      assignedSchedules: scope ? assignedSchedules.filter((schedule) => scope.taught.has(schedule.id)) : assignedSchedules,
    });
  } catch (err) {
    console.error('POST /api/academic/assign-student error:', err);
    res.status(500).json({ error: 'Không thể xếp lớp/ca cho học viên.' });
  }
});

// --- 4. GỬI THÔNG BÁO & NHẮC LỊCH QUA GMAIL + EMAIL LOGS ---
app.post('/api/academic/send-announcement', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const { title, content, courseId, sendEmail } = req.body;
    const cleanTitle = String(title || '').trim();
    const cleanContent = String(content || '').trim();

    if (!cleanTitle || !cleanContent) {
      return res.status(400).json({ error: 'Vui lòng nhập tiêu đề và nội dung thông báo.' });
    }

    const targetId = String(courseId || '').trim();
    const targetCourse = targetId && targetId !== 'ALL'
      ? await prisma.course.findUnique({
          where: { id: targetId },
          include: { enrollments: { where: { accessStatus: 'ACTIVE' }, include: { user: { select: { email: true } } } } },
        })
      : null;
    if (res.locals.userRole === 'INSTRUCTOR' && isForeignInstructor(res.locals, targetCourse?.instructorId)) {
      return res.status(403).json({ error: 'Giảng viên chỉ có thể gửi thông báo cho khóa học mình phụ trách.' });
    }
    if (targetId && targetId !== 'ALL' && !targetCourse) return res.status(404).json({ error: 'Không tìm thấy khóa học.' });

    const notification = await (prisma as any).notification.create({
      data: {
        title: cleanTitle.slice(0, 200),
        content: cleanContent.slice(0, 4000),
        type: 'ADMIN_INFO',
        // Thông báo theo khóa chỉ hiện cho học viên của khóa; kèm người gửi để khóa trống không thành công khai.
        ...(targetCourse
          ? { recipients: { create: [...new Set([res.locals.userId, ...targetCourse.enrollments.map((e) => e.userId)])].map((userId) => ({ userId })) } }
          : {}),
      },
    });
    notificationsCache.clear();

    let emailSummary = { total: 0, sent: 0, failed: 0, skipped: 0, smtpConfigured: isSmtpConfigured(), reason: undefined as string | undefined };

    if (sendEmail !== false) {
      let recipientEmails: string[] = [];
      let courseTitle = 'Toàn trung tâm';

      if (targetCourse) {
        courseTitle = targetCourse.title;
        recipientEmails = targetCourse.enrollments.map((e) => e.user?.email).filter(Boolean) as string[];
      } else {
        const users = await prisma.user.findMany({
          where: { role: { not: 'ADMIN' } },
          select: { email: true },
        });
        recipientEmails = users.map((u) => u.email).filter(Boolean);
      }

      const subject = `[Thông báo học vụ · ${courseTitle}] ${cleanTitle}`;
      const html = buildAcademicEmailHtml(
        cleanTitle,
        [
          `Phạm vi: <strong>${escapeHtml(courseTitle)}</strong>`,
          ...formatTextParagraphs(cleanContent),
        ],
        'Mở Cổng Học viên TQ Academy',
        `${getLmsSiteOrigin()}/dashboard`,
        { badge: 'THÔNG BÁO HỌC VỤ' }
      );

      emailSummary = await sendBulkAcademicEmails(
        recipientEmails,
        subject,
        html,
        'ANNOUNCEMENT',
        targetCourse?.id ?? null
      );
    }

    res.status(201).json({ notification, emailSummary });
  } catch (err) {
    console.error('POST /api/academic/send-announcement error:', err);
    res.status(500).json({ error: 'Không thể gửi thông báo.' });
  }
});

app.post('/api/academic/remind-schedule', authenticateToken, requireAdminOrInstructor, async (req, res) => {
  try {
    const { courseId, scheduleId, sessionDate, note } = req.body;
    if (!courseId) return res.status(400).json({ error: 'Vui lòng chọn khóa học.' });

    const course = await prisma.course.findUnique({
      where: { id: String(courseId) },
      include: {
        schedules: { where: { isPublished: true } },
        enrollments: { where: { accessStatus: 'ACTIVE' }, include: { user: { select: { email: true, name: true } } } },
      },
    });
    if (!course) return res.status(404).json({ error: 'Không tìm thấy khóa học.' });
    const scope = res.locals.userRole === 'INSTRUCTOR' ? await instructorScope(res.locals.userId) : null;
    const allowed = course.schedules.filter((schedule) => !scope || scope.taught.has(schedule.id));
    const targetSchedule = scheduleId ? allowed.find((schedule) => schedule.id === String(scheduleId)) : allowed[0];
    // Gửi cả khóa (không có lớp đích) chỉ dành cho giảng viên khóa khi không có lớp của người khác.
    if (scope && !targetSchedule && (!scope.owned.has(course.id) || course.schedules.some((schedule) => scope.foreign.has(schedule.id)) ||
        (scheduleId && scope.foreign.has(String(scheduleId))))) {
      return res.status(403).json({ error: 'Bạn chỉ có thể nhắc lịch cho lớp mình phụ trách.' });
    }
    if (scheduleId && !targetSchedule) return res.status(404).json({ error: 'Không tìm thấy lớp học phần đã công bố.' });
    const targetEnrollments = targetSchedule
      ? course.enrollments.filter((enrollment) => parseScheduleIds(enrollment).includes(targetSchedule.id))
      : course.enrollments;

    const emails = targetEnrollments.map((enr) => enr.user?.email).filter(Boolean) as string[];
    const subject = `[Nhắc lịch học sắp tới] ${course.title}${targetSchedule ? ` — ${targetSchedule.name}` : ''}`;
    const html = buildAcademicEmailHtml(
      'Nhắc lịch học sắp tới',
      [
        `Lớp học: <strong>${escapeHtml(course.title)}</strong>`,
        targetSchedule
          ? `Ca học: <strong>${escapeHtml(targetSchedule.name)}</strong> (${escapeHtml(targetSchedule.days || '')} · ${escapeHtml(targetSchedule.time)})`
          : '',
        sessionDate ? `Ngày học: <strong>${escapeHtml(String(sessionDate))}</strong>` : '',
        `Giảng viên: <strong>${escapeHtml(targetSchedule?.instructorName || course.instructor)}</strong>`,
        'Nếu bạn cần xin nghỉ buổi này, hãy gửi đơn xin vắng mặt trên hệ thống để giảng viên xác nhận trước giờ học.',
      ],
      targetSchedule?.meetLink ? 'Vào phòng học Google Meet' : 'Xem Lịch học trên Cổng Học viên',
      targetSchedule?.meetLink || `${getLmsSiteOrigin()}/dashboard`,
      {
        badge: 'LỊCH HỌC TRỰC TUYẾN',
        calloutTitle: note ? 'Ghi chú từ giảng viên' : undefined,
        calloutHtml: note ? escapeHtml(String(note)).replace(/\r?\n/g, '<br/>') : undefined,
      }
    );

    const emailSummary = await sendBulkAcademicEmails(emails, subject, html, 'SCHEDULE_REMINDER', course.id);
    res.json({ emailSummary });
  } catch (err) {
    console.error('POST /api/academic/remind-schedule error:', err);
    res.status(500).json({ error: 'Không thể gửi email nhắc lịch học.' });
  }
});

app.get('/api/academic/email-logs', authenticateToken, requireAdminOrInstructor, async (_req, res) => {
  try {
    const logs = await (prisma as any).emailLog.findMany({
      where: res.locals.userRole === 'INSTRUCTOR' ? { courseId: { in: await ownedCourseIds(res.locals.userId) } } : {},
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const smtpEmailMasked = smtpEmail
      ? smtpEmail.replace(/^(.{2}).*(@.*)$/, '$1***$2')
      : '';
    res.json({
      smtpConfigured: isSmtpConfigured(),
      smtpEmailMasked,
      logs,
    });
  } catch (err) {
    console.error('GET /api/academic/email-logs error:', err);
    res.status(500).json({ error: 'Không thể tải lịch sử gửi Gmail.' });
  }
});

export { httpServer, io };
export default app;
