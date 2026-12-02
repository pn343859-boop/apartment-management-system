/**
 * Authentication Service (Phase 4 Implementation)
 * Handles database-backed Admin Login, Unified User Login, JWT generation,
 * password verification, and audit logging.
 */

import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Role } from '@prisma/client';
import prisma from '../../config/prisma';
import { config } from '../../config/environment';
import { recordAuditLog } from '../../utils/auditLogger';
import { getUserLanguage, setUserLanguage } from '../../utils/userPreferences';
import { AuthUserPayload } from '../../@types/express';
import { LoginInput, ChangePasswordInput, AdminRegisterInput } from './auth.validation';

export class AuthService {
  /**
   * Helper to generate a unique Building code from apartment name
   */
  private async generateUniqueBuildingCode(tx: any, apartmentName: string): Promise<string> {
    const cleaned = apartmentName
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 3)
      .padEnd(3, 'A');

    for (let attempt = 0; attempt < 10; attempt++) {
      const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
      const candidate = `${cleaned}-${suffix}`;
      const exists = await tx.building.findUnique({
        where: { code: candidate },
        select: { id: true },
      });
      if (!exists) {
        return candidate;
      }
    }

    return `APT-${Date.now().toString(36).toUpperCase().slice(-5)}`;
  }

  /**
   * Register a new Admin account with its own isolated Apartment/Building workspace.
   * Uses an atomic transaction so admin and apartment are always created together.
   */
  async adminRegister(input: AdminRegisterInput, ipAddress?: string) {
    const email = input.email.toLowerCase().trim();
    const fullName = input.fullName.trim();
    const apartmentName = input.apartmentName.trim();
    const location = input.location.trim();

    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      const err: any = new Error('An account with this email address is already registered');
      err.statusCode = 409;
      throw err;
    }

    const passwordHash = await bcrypt.hash(input.password, 10);

    // Derive structured address/city/state cleanly from location input
    const locationParts = location
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    const city = locationParts.length >= 2 ? locationParts[locationParts.length - 1] : location;
    const state = locationParts.length >= 3 ? locationParts[locationParts.length - 1] : 'N/A';
    const resolvedCity =
      locationParts.length >= 3 ? locationParts[locationParts.length - 2] : city;

    const created = await prisma.$transaction(async (tx) => {
      const buildingCode = await this.generateUniqueBuildingCode(tx, apartmentName);

      // 1. Create Admin User (role strictly hardcoded to ADMIN)
      const adminUser = await tx.user.create({
        data: {
          email,
          passwordHash,
          name: fullName,
          role: Role.ADMIN,
          isActive: true,
          adminProfile: {
            create: {
              title: 'Property Administrator',
              notes: `Primary owner of ${apartmentName}`,
            },
          },
        },
        include: {
          adminProfile: true,
        },
      });

      // 2. Create isolated Apartment/Building owned by this Admin
      const building = await tx.building.create({
        data: {
          name: apartmentName,
          code: buildingCode,
          location,
          address: location,
          city: resolvedCity,
          state,
          pincode: '000000',
          totalFloors: 1,
          ownerId: adminUser.id,
        },
      });

      // 3. Connect Admin User directly to the newly created Apartment
      const updatedAdmin = await tx.user.update({
        where: { id: adminUser.id },
        data: { buildingId: building.id },
        include: { adminProfile: true },
      });

      return { user: updatedAdmin, building };
    });

    await recordAuditLog({
      userId: created.user.id,
      action: 'ADMIN_REGISTER',
      resource: 'User',
      resourceId: created.user.id,
      ipAddress,
      metadata: {
        email: created.user.email,
        buildingId: created.building.id,
        buildingCode: created.building.code,
        apartmentName: created.building.name,
        location: created.building.location,
      },
    });

    return {
      adminId: created.user.id,
      user: {
        id: created.user.id,
        email: created.user.email,
        name: created.user.name,
        role: created.user.role,
        buildingId: created.building.id,
        building: {
          id: created.building.id,
          name: created.building.name,
          code: created.building.code,
          location: created.building.location,
          address: created.building.address,
          city: created.building.city,
        },
        adminProfile: created.user.adminProfile,
      },
    };
  }
  /**
   * Helper to sign typed JWT tokens
   */
  private generateToken(payload: AuthUserPayload): string {
    return jwt.sign(payload, config.jwt.secret, {
      expiresIn: config.jwt.expiresIn as any,
    });
  }

  /**
   * Database-backed Admin Login
   * Strict verification: User must have ADMIN role
   */
  async adminLogin(credentials: LoginInput, ipAddress?: string) {
    const { email, password } = credentials;

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: {
        adminProfile: true,
        building: true,
        ownedBuildings: {
          orderBy: { code: 'asc' },
          take: 1,
        },
      },
    });

    if (!user || !user.isActive) {
      throw new Error('Invalid email or password');
    }

    if (user.role !== Role.ADMIN) {
      throw new Error('Access denied: You do not have administrator privileges');
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new Error('Invalid email or password');
    }

    const payload: AuthUserPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
      buildingId: user.buildingId,
      flatId: null,
    };

    const token = this.generateToken(payload);

    await recordAuditLog({
      userId: user.id,
      action: 'ADMIN_LOGIN',
      resource: 'User',
      resourceId: user.id,
      ipAddress,
      metadata: { email: user.email },
    });

    const primaryBuilding = user.building || user.ownedBuildings[0] || null;

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        role: user.role,
        buildingId: user.buildingId || primaryBuilding?.id || null,
        building: primaryBuilding,
        adminProfile: user.adminProfile,
        language: getUserLanguage(user.id),
      },
    };
  }

  /**
   * Database-backed Unified User Login
   * Automatically resolves Building, Flat, and Role for Residents, Staff, and Security
   */
  async userLogin(credentials: LoginInput, ipAddress?: string) {
    const { email, password } = credentials;

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: {
        building: true,
        residentProfile: {
          include: {
            flat: true,
          },
        },
        staffProfile: true,
        securityProfile: true,
      },
    });

    if (!user || !user.isActive) {
      throw new Error('Invalid email or password');
    }

    if (user.role === Role.ADMIN) {
      throw new Error('Administrator accounts must log in via the dedicated Admin Portal');
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new Error('Invalid email or password');
    }

    const flatId = user.residentProfile?.flatId || null;

    const payload: AuthUserPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
      buildingId: user.buildingId,
      flatId,
    };

    const token = this.generateToken(payload);

    await recordAuditLog({
      userId: user.id,
      action: 'USER_LOGIN',
      resource: 'User',
      resourceId: user.id,
      ipAddress,
      metadata: {
        email: user.email,
        role: user.role,
        buildingId: user.buildingId,
        flatId,
      },
    });

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        role: user.role,
        buildingId: user.buildingId,
        building: user.building,
        flatId,
        flat: user.residentProfile?.flat || null,
        profile:
          user.residentProfile || user.staffProfile || user.securityProfile || null,
        language: getUserLanguage(user.id),
      },
    };
  }

  /**
   * Retrieve current user profile by userId
   */
  async getCurrentUser(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        building: true,
        adminProfile: true,
        residentProfile: {
          include: {
            flat: true,
          },
        },
        staffProfile: true,
        securityProfile: true,
      },
    });

    if (!user || !user.isActive) {
      throw new Error('User not found or account is deactivated');
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      role: user.role,
      buildingId: user.buildingId,
      building: user.building,
      flatId: user.residentProfile?.flatId || null,
      flat: user.residentProfile?.flat || null,
      adminProfile: user.adminProfile,
      staffProfile: user.staffProfile,
      securityProfile: user.securityProfile,
      residentProfile: user.residentProfile,
      language: getUserLanguage(user.id),
      createdAt: user.createdAt,
    };
  }

  /**
   * Update User's preferred interface & voice language
   */
  async updateUserLanguage(userId: string, language: string) {
    const saved = setUserLanguage(userId, language);
    await recordAuditLog({
      userId,
      action: 'UPDATE_LANGUAGE',
      resource: 'User',
      resourceId: userId,
      metadata: { language: saved },
    });
    return saved;
  }

  /**
   * Password change with current password verification
   */
  async changePassword(userId: string, input: ChangePasswordInput, ipAddress?: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new Error('User not found');
    }

    const isMatch = await bcrypt.compare(input.currentPassword, user.passwordHash);
    if (!isMatch) {
      throw new Error('Current password does not match');
    }

    const newHash = await bcrypt.hash(input.newPassword, 10);
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });

    await recordAuditLog({
      userId,
      action: 'PASSWORD_CHANGE',
      resource: 'User',
      resourceId: userId,
      ipAddress,
    });

    return { success: true, message: 'Password changed successfully' };
  }
}

export const authService = new AuthService();
