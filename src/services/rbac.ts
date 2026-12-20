import { ApplicationRecord, UserProfile, UserRole } from '../types/production';

export interface RolePermissions {
  canViewAllFactoryRecords: boolean;
  canViewOwnRecords: boolean;
  canCreateForms: boolean;
  canEditAnyRecord: boolean;
  canEditOwnDrafts: boolean;
  canDeleteRecords: boolean;
  canDeleteArchivedPdfs: boolean;
  canArchiveAnyPdf: boolean;
  canArchiveOwnPdf: boolean;
  canAccessAdminPanel: boolean;
  canUpdateAppConfig: boolean;
}

/**
 * Pure RBAC policy mirror matching PostgreSQL RLS (`0002_rls_policies.sql`) and
 * private Storage policies (`0003_storage_bucket_and_policies.sql`) for UI ergonomics.
 * Security is ALWAYS enforced server-side in Supabase RLS, triggers, Storage policies,
 * and Edge Functions.
 */
export function getRolePermissions(role: UserRole): RolePermissions {
  switch (role) {
    case 'Administrator':
      return {
        canViewAllFactoryRecords: true,
        canViewOwnRecords: true,
        canCreateForms: true,
        canEditAnyRecord: true,
        canEditOwnDrafts: true,
        canDeleteRecords: true,
        canDeleteArchivedPdfs: true,
        canArchiveAnyPdf: true,
        canArchiveOwnPdf: true,
        canAccessAdminPanel: true,
        canUpdateAppConfig: true,
      };
    case 'Supervisor':
      return {
        canViewAllFactoryRecords: true,
        canViewOwnRecords: true,
        canCreateForms: true,
        canEditAnyRecord: true,
        canEditOwnDrafts: true,
        canDeleteRecords: true,
        canDeleteArchivedPdfs: true,
        canArchiveAnyPdf: true,
        canArchiveOwnPdf: true,
        canAccessAdminPanel: false,
        canUpdateAppConfig: false,
      };
    case 'Production Operator':
      return {
        canViewAllFactoryRecords: false,
        canViewOwnRecords: true,
        canCreateForms: true,
        canEditAnyRecord: false,
        canEditOwnDrafts: true,
        canDeleteRecords: false,
        canDeleteArchivedPdfs: false,
        canArchiveAnyPdf: false,
        canArchiveOwnPdf: true,
        canAccessAdminPanel: false,
        canUpdateAppConfig: false,
      };
    case 'Read-only Reviewer':
      return {
        canViewAllFactoryRecords: true,
        canViewOwnRecords: true,
        canCreateForms: false,
        canEditAnyRecord: false,
        canEditOwnDrafts: false,
        canDeleteRecords: false,
        canDeleteArchivedPdfs: false,
        canArchiveAnyPdf: false,
        canArchiveOwnPdf: false,
        canAccessAdminPanel: false,
        canUpdateAppConfig: false,
      };
  }
}

/**
 * Determines whether the signed-in user is permitted to view a specific record and its archived PDFs.
 * - Administrators, Supervisors & Read-only Reviewers: any factory record
 * - Production Operators: ONLY records they created (strict operator-to-operator read isolation)
 */
export function canUserViewRecord(
  user: Pick<UserProfile, 'id' | 'role' | 'active'>,
  record: Pick<ApplicationRecord, 'createdByUserId'>
): boolean {
  if (!user.active) return false;
  if (
    user.role === 'Administrator' ||
    user.role === 'Supervisor' ||
    user.role === 'Read-only Reviewer'
  ) {
    return true;
  }
  if (user.role === 'Production Operator') {
    return record.createdByUserId === user.id;
  }
  return false;
}

/**
 * Determines whether the signed-in user is permitted to edit a specific record.
 * - Administrators & Supervisors: any record (draft or completed)
 * - Production Operators: ONLY their own records while status === 'draft'
 * - Read-only Reviewers: never
 */
export function canUserEditRecord(
  user: Pick<UserProfile, 'id' | 'role' | 'active'>,
  record: Pick<ApplicationRecord, 'createdByUserId' | 'status'>
): boolean {
  if (!user.active) return false;
  if (user.role === 'Administrator' || user.role === 'Supervisor') return true;
  if (user.role === 'Production Operator') {
    return record.createdByUserId === user.id && record.status === 'draft';
  }
  return false;
}

/**
 * Determines whether the signed-in user can archive a PDF version for a specific record.
 * - Administrators & Supervisors: any record
 * - Production Operators: their own records only
 * - Read-only Reviewers: never
 */
export function canUserArchivePdfForRecord(
  user: Pick<UserProfile, 'id' | 'role' | 'active'>,
  record: Pick<ApplicationRecord, 'createdByUserId'>
): boolean {
  if (!user.active) return false;
  if (user.role === 'Administrator' || user.role === 'Supervisor') return true;
  if (user.role === 'Production Operator') {
    return record.createdByUserId === user.id;
  }
  return false;
}

/**
 * Determines whether the signed-in user can delete production records or archived PDFs.
 * - Administrators & Supervisors: allowed
 * - Production Operators & Read-only Reviewers: denied
 */
export function canUserDeleteRecord(user: Pick<UserProfile, 'role' | 'active'>): boolean {
  if (!user.active) return false;
  return user.role === 'Administrator' || user.role === 'Supervisor';
}

export function canUserDeleteArchivedPdf(user: Pick<UserProfile, 'role' | 'active'>): boolean {
  return canUserDeleteRecord(user);
}
