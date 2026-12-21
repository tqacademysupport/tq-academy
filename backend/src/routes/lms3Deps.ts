import type { Express, RequestHandler, Response } from 'express';
import type { Prisma, PrismaClient } from '@prisma/client';

type Locals = { userRole?: string; userId?: string };

/**
 * Các phụ thuộc dùng chung do server.ts tiêm vào (tránh import vòng).
 * Mọi hàm đều được gọi lười (lúc có request) nên không vướng thứ tự khai báo trong server.ts.
 */
export type Lms3Deps = {
  prisma: PrismaClient;
  auth: RequestHandler;
  adminOrInstructor: RequestHandler;
  lmsAccess: RequestHandler;
  scheduleTransaction: <T>(operation: (tx: Prisma.TransactionClient) => Promise<T>, retryUnique?: boolean) => Promise<T>;
  HttpError: new (status: number, message: string, details?: Record<string, unknown>) => Error & { status: number; details: Record<string, unknown> };
  sendError: (res: Response, error: unknown) => unknown;
  requireClassAccess: (locals: Locals, schedule: any) => void;
  getManagedSchedule: (tx: Prisma.TransactionClient, id: string, locals: Locals) => Promise<any>;
  instructorScope: (userId: string, client?: Prisma.TransactionClient) => Promise<{ courseIds: Set<string>; owned: Set<string> }>;
  assertCourseManageAccess: (courseId: string, locals: Locals) => Promise<{ id: string; instructorId: string | null }>;
  resolveCourseLearnerAccess: (courseId: string, userId?: string) => Promise<{ course: any; canManage: boolean; canLearn: boolean; enrollment: any } | null>;
  parseScheduleIds: (enrollment: any) => string[];
  assignmentInclude: any;
  isGradedSubmission: (submission: { status?: string | null } | null | undefined) => boolean;
  enqueueNotificationOutbox: (tx: Prisma.TransactionClient, payload: any) => Promise<unknown>;
  clearNotificationsCache: () => void;
  query: (value: unknown) => string;
};

export type Lms3Register = (app: Express, deps: () => Lms3Deps) => void;

export const round2 = (value: number) => Math.round(value * 100) / 100;

export const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export const parseJson = <T>(raw: string | null | undefined, fallback: T): T => {
  if (!raw) return fallback;
  try {
    const value = JSON.parse(raw);
    return (value ?? fallback) as T;
  } catch {
    return fallback;
  }
};
