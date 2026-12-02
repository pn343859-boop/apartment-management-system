/**
 * Invitations & Passkey Service (Phase 5 Implementation)
 * Handles secure invitation generation, token validation, onboarding,
 * atomic user registration, and RBAC binding.
 */

import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Role, InvitationStatus, NotificationType } from '@prisma/client';
import prisma from '../../config/prisma';
import { config } from '../../config/environment';
import { recordAuditLog } from '../../utils/auditLogger';
import { AuthUserPayload } from '../../@types/express';
import { CreateInvitationInput, AcceptInvitationInput } from './invitations.validation';
import {
  assertAdminOwnsBuilding,
  assertBuildingAccess,
  getAdminBuildingIds,
} from '../../utils/tenantScope';

export class InvitationsService {
  /**
   * Generates a unique, secure passkey token
   * Format e.g.: BLD-A-7281-E9A2
   */
  private generatePasskeyToken(buildingCode: string): string {
    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    const randomHex = crypto.randomBytes(2).toString('hex').toUpperCase();
    return `${buildingCode.toUpperCase()}-${randomDigits}-${randomHex}`;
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
   * Create an invitation passkey (Admin only, strictly scoped to admin's own building)
   */
  async createInvitation(adminId: string, input: CreateInvitationInput, ipAddress?: string) {
    if ((input.role as Role) === Role.ADMIN) {
      throw new Error('Passkeys cannot be generated for the ADMIN role');
    }

    await assertAdminOwnsBuilding(adminId, input.buildingId);

    const building = await prisma.building.findUnique({
      where: { id: input.buildingId },
    });

    if (!building) {
      throw new Error('Specified building does not exist');
    }

    if (input.role === Role.RESIDENT) {
      if (!input.flatId) {
        throw new Error('Flat ID is required when inviting a resident');
      }

      const flat = await prisma.flat.findFirst({
        where: {
          id: input.flatId,
          buildingId: input.buildingId,
        },
      });

      if (!flat) {
        throw new Error('Specified flat does not belong to this building');
      }
    }

    const token = this.generatePasskeyToken(building.code);
    const expiresInDays = input.expiresInDays || 7;
    const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

    const invitation = await prisma.invitation.create({
      data: {
        token,
        email: input.email?.toLowerCase() || null,
        role: input.role,
        buildingId: input.buildingId,
        flatId: input.flatId || null,
        createdById: adminId,
        expiresAt,
        status: InvitationStatus.PENDING,
      },
      include: {
        building: { select: { id: true, name: true, code: true } },
        flat: { select: { id: true, flatNumber: true, floor: true } },
      },
    });

    await recordAuditLog({
      userId: adminId,
      action: 'CREATE_INVITATION',
      resource: 'Invitation',
      resourceId: invitation.id,
      ipAddress,
      metadata: {
        token: invitation.token,
        role: invitation.role,
        buildingCode: building.code,
        flatId: input.flatId,
      },
    });

    return invitation;
  }

  /**
   * List invitations (Admin only, strictly scoped to admin's owned buildings)
   */
  async listInvitations(
    user: AuthUserPayload,
    buildingId?: string,
    status?: InvitationStatus
  ) {
    let buildingFilter: { buildingId: string | { in: string[] } };
    if (buildingId) {
      await assertBuildingAccess(user, buildingId);
      buildingFilter = { buildingId };
    } else {
      const ownedIds = await getAdminBuildingIds(user);
      buildingFilter = { buildingId: { in: ownedIds } };
    }

    return await prisma.invitation.findMany({
      where: {
        ...buildingFilter,
        ...(status ? { status } : {}),
      },
      include: {
        building: { select: { id: true, name: true, code: true } },
        flat: { select: { id: true, flatNumber: true, floor: true } },
        createdBy: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Verify an invitation passkey (Public onboarding validation)
   */
  async verifyInvitation(token: string) {
    const cleanToken = token.trim().toUpperCase();

    const invitation = await prisma.invitation.findUnique({
      where: { token: cleanToken },
      include: {
        building: {
          select: { id: true, name: true, code: true, address: true, city: true },
        },
        flat: {
          select: { id: true, flatNumber: true, floor: true, bhkType: true },
        },
      },
    });

    if (!invitation) {
      throw new Error('Invalid invitation passkey');
    }

    if (invitation.status === InvitationStatus.ACCEPTED) {
      throw new Error('This invitation passkey has already been used');
    }

    if (invitation.status === InvitationStatus.REVOKED) {
      throw new Error('This invitation passkey has been revoked by administration');
    }

    if (new Date() > invitation.expiresAt) {
      if (invitation.status !== InvitationStatus.EXPIRED) {
        await prisma.invitation.update({
          where: { id: invitation.id },
          data: { status: InvitationStatus.EXPIRED },
        });
      }
      throw new Error('This invitation passkey has expired');
    }

    return {
      token: invitation.token,
      role: invitation.role,
      building: invitation.building,
      flat: invitation.flat,
      expiresAt: invitation.expiresAt,
    };
  }

  /**
   * Accept invitation and create user account (Atomic Database Transaction)
   */
  async acceptInvitation(input: AcceptInvitationInput, ipAddress?: string) {
    const verified = await this.verifyInvitation(input.token);

    const email = input.email.toLowerCase().trim();
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new Error('An account with this email address already exists');
    }

    const invitation = await prisma.invitation.findUnique({
      where: { token: input.token.trim().toUpperCase() },
    });

    if (!invitation) {
      throw new Error('Invitation record not found');
    }

    if (invitation.role === Role.ADMIN) {
      throw new Error('Invalid invitation role');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);

    // Atomic transaction for account creation and invitation consumption
    const result = await prisma.$transaction(async (tx) => {
      // 1. Create User
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          name: input.name.trim(),
          phone: input.phone || null,
          role: invitation.role,
          buildingId: invitation.buildingId,
        },
      });

      // 2. Create specific Profile based on invitation Role
      if (invitation.role === Role.RESIDENT && invitation.flatId) {
        await tx.residentProfile.create({
          data: {
            userId: user.id,
            flatId: invitation.flatId,
            isPrimaryOwner: true,
          },
        });
      } else if (invitation.role === Role.STAFF) {
        await tx.staffProfile.create({
          data: {
            userId: user.id,
            designation: 'General Staff',
            monthlySalary: 18000,
          },
        });
      } else if (invitation.role === Role.SECURITY) {
        const badgeNumber = `SEC-${Date.now().toString().slice(-4)}`;
        await tx.securityProfile.create({
          data: {
            userId: user.id,
            badgeNumber,
            monthlySalary: 18000,
          },
        });
      }

      // 3. Mark Invitation as ACCEPTED
      await tx.invitation.update({
        where: { id: invitation.id },
        data: {
          status: InvitationStatus.ACCEPTED,
          usedAt: new Date(),
          email,
        },
      });

      // 4. Create in-app Welcome Notification
      await tx.notification.create({
        data: {
          userId: user.id,
          type: NotificationType.BUILDING_ANNOUNCEMENT,
          title: 'Welcome to ApartAI!',
          message: `Your account has been activated for ${verified.building.name}.`,
        },
      });

      return user;
    });

    // Generate JWT for newly registered user
    const payload: AuthUserPayload = {
      userId: result.id,
      email: result.email,
      role: result.role,
      buildingId: result.buildingId,
      flatId: invitation.flatId,
    };
    const token = this.generateToken(payload);

    await recordAuditLog({
      userId: result.id,
      action: 'ACCEPT_INVITATION',
      resource: 'User',
      resourceId: result.id,
      ipAddress,
      metadata: {
        invitationToken: invitation.token,
        role: result.role,
        buildingId: result.buildingId,
        flatId: invitation.flatId,
      },
    });

    return {
      token,
      user: {
        id: result.id,
        email: result.email,
        name: result.name,
        role: result.role,
        buildingId: result.buildingId,
        building: verified.building,
        flatId: invitation.flatId,
        flat: verified.flat,
      },
    };
  }

  /**
   * Revoke invitation (Admin only)
   */
  async revokeInvitation(adminId: string, invitationId: string, ipAddress?: string) {
    const invitation = await prisma.invitation.findUnique({
      where: { id: invitationId },
    });

    if (!invitation) {
      throw new Error('Invitation not found');
    }

    await assertAdminOwnsBuilding(adminId, invitation.buildingId);

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new Error('Only pending invitations can be revoked');
    }

    const updated = await prisma.invitation.update({
      where: { id: invitationId },
      data: { status: InvitationStatus.REVOKED },
    });

    await recordAuditLog({
      userId: adminId,
      action: 'REVOKE_INVITATION',
      resource: 'Invitation',
      resourceId: invitationId,
      ipAddress,
    });

    return updated;
  }
}

export const invitationsService = new InvitationsService();
