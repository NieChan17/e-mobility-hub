import crypto from 'crypto';
import { store } from '../../store/memoryStore';
import { Student } from '../../domain/models';

export type UserRole = 'STUDENT' | 'OPERATOR';

export interface PublicAuthUser {
  id: string;
  role: UserRole;
  fullName: string;
  email: string;
  code: string;
  phone?: string;
  studentId?: string;
}

interface StoredAuthUser extends PublicAuthUser {
  passwordHash: string;
  salt: string;
}

export interface RegisterPayload {
  role?: UserRole;
  fullName: string;
  email: string;
  code: string;
  phone?: string;
  password: string;
}

export interface AuthServiceResult<T = unknown> {
  success: boolean;
  statusCode: number;
  data?: T;
  message?: string;
}

export class AuthService {
  private users: StoredAuthUser[] = [];
  private sessions: Map<string, string> = new Map();

  constructor() {
    this.seedDefaultUsers();
  }

  private hashPassword(password: string, salt: string): string {
    return crypto.scryptSync(password, salt, 64).toString('hex');
  }

  private verifyPassword(password: string, salt: string, expectedHash: string): boolean {
    const computed = Buffer.from(this.hashPassword(password, salt), 'hex');
    const expected = Buffer.from(expectedHash, 'hex');
    if (computed.length !== expected.length) return false;
    return crypto.timingSafeEqual(computed, expected);
  }

  private toPublicUser(user: StoredAuthUser): PublicAuthUser {
    return {
      id: user.id,
      role: user.role,
      fullName: user.fullName,
      email: user.email,
      code: user.code,
      phone: user.phone,
      studentId: user.studentId,
    };
  }

  private createUserRecord(
    params: Omit<PublicAuthUser, 'id'> & { id?: string; password: string }
  ): StoredAuthUser {
    const salt = crypto.randomBytes(16).toString('hex');
    return {
      id: params.id ?? `usr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      role: params.role,
      fullName: params.fullName,
      email: params.email.trim().toLowerCase(),
      code: params.code.trim(),
      phone: params.phone?.trim(),
      studentId: params.studentId,
      salt,
      passwordHash: this.hashPassword(params.password, salt),
    };
  }

  private seedDefaultUsers(): void {
    this.users = [
      this.createUserRecord({
        id: 'usr-student-01',
        role: 'STUDENT',
        fullName: 'Lâm Chí Nguyên',
        email: 'nguyen.lam@hcmut.edu.vn',
        code: '2412332',
        phone: '0901234567',
        studentId: 'student-01',
        password: '123456',
      }),
      this.createUserRecord({
        id: 'usr-student-demo',
        role: 'STUDENT',
        fullName: 'Sinh viên Demo',
        email: 'student.demo@hcmut.edu.vn',
        code: '2412000',
        phone: '0988776655',
        studentId: 'student-demo',
        password: '123456',
      }),
      this.createUserRecord({
        id: 'usr-operator-01',
        role: 'OPERATOR',
        fullName: 'Điều phối viên ĐHQG-HCM',
        email: 'operator@vnuhcm.edu.vn',
        code: 'OP-2026',
        phone: '19006868',
        password: '123456',
      }),
    ];
  }

  private issueToken(userId: string): string {
    const token = crypto.randomBytes(24).toString('hex');
    this.sessions.set(token, userId);
    return token;
  }

  private ensureStudentRecordInStore(user: StoredAuthUser): void {
    if (user.role !== 'STUDENT' || !user.studentId) return;
    const students = store.getState().students;
    if (students.some((s) => s.id === user.studentId)) return;

    const newStudent: Student = {
      id: user.studentId,
      studentCode: user.code,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone || '0900000000',
      balance: 100000,
      hasPendingDebt: false,
    };
    students.push(newStudent);
  }

  public register(payload: RegisterPayload): AuthServiceResult<{ token: string; user: PublicAuthUser }> {
    const role: UserRole = payload.role === 'OPERATOR' ? 'OPERATOR' : 'STUDENT';
    const fullName = payload.fullName?.trim();
    const email = payload.email?.trim().toLowerCase();
    const code = payload.code?.trim();
    const password = payload.password ?? '';

    if (!fullName || !email || !code || password.length < 6) {
      return {
        success: false,
        statusCode: 400,
        message: 'Vui lòng nhập đầy đủ họ tên, email, MSSV/mã định danh và mật khẩu tối thiểu 6 ký tự',
      };
    }

    const duplicated = this.users.find(
      (u) => u.email === email || u.code.toLowerCase() === code.toLowerCase()
    );
    if (duplicated) {
      return {
        success: false,
        statusCode: 409,
        message: 'Email hoặc MSSV / Mã nhân viên đã được đăng ký',
      };
    }

    const studentId = role === 'STUDENT' ? `student-${Date.now()}` : undefined;
    const newUser = this.createUserRecord({
      role,
      fullName,
      email,
      code,
      phone: payload.phone,
      studentId,
      password,
    });

    this.users.push(newUser);
    this.ensureStudentRecordInStore(newUser);

    const token = this.issueToken(newUser.id);
    return {
      success: true,
      statusCode: 201,
      data: { token, user: this.toPublicUser(newUser) },
    };
  }

  public login(identifier: string, password: string): AuthServiceResult<{ token: string; user: PublicAuthUser }> {
    const key = identifier?.trim().toLowerCase();
    if (!key || !password) {
      return { success: false, statusCode: 400, message: 'Vui lòng nhập tài khoản và mật khẩu' };
    }

    const user = this.users.find(
      (u) => u.email === key || u.code.toLowerCase() === key
    );
    if (!user || !this.verifyPassword(password, user.salt, user.passwordHash)) {
      return { success: false, statusCode: 401, message: 'Thông tin đăng nhập hoặc mật khẩu không chính xác' };
    }

    this.ensureStudentRecordInStore(user);
    const token = this.issueToken(user.id);
    return {
      success: true,
      statusCode: 200,
      data: { token, user: this.toPublicUser(user) },
    };
  }

  public getSession(token: string): AuthServiceResult<{ user: PublicAuthUser }> {
    if (!token) {
      return { success: false, statusCode: 401, message: 'Thiếu token xác thực' };
    }
    const userId = this.sessions.get(token);
    if (!userId) {
      return { success: false, statusCode: 401, message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn' };
    }
    const user = this.users.find((u) => u.id === userId);
    if (!user) {
      return { success: false, statusCode: 401, message: 'Tài khoản không tồn tại' };
    }
    this.ensureStudentRecordInStore(user);
    return { success: true, statusCode: 200, data: { user: this.toPublicUser(user) } };
  }

  public logout(token: string): void {
    if (token) {
      this.sessions.delete(token);
    }
  }
}

export const authService = new AuthService();
