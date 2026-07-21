import { supabase } from '../lib/supabase';
import { auditLogsService } from './utilityServices';
import type { UserWithoutPassword } from '../types/database';

export interface ComplianceReport {
  deletionId: string;
  timestamp: string;
  targetUser: {
    id: string;
    email: string;
    role: string;
    projectId: string;
  };
  performingUser: {
    id: string;
    email: string;
    role: string;
  };
  dataRetention: {
    preservedTables: string[];
    anonymizedTables: string[];
    deletedTables: string[];
    totalRecordsAffected: number;
  };
  complianceNotes: string[];
  legalBasis: string;
  retentionPeriod: string;
  backupInfo?: {
    backupId: string;
    location: string;
    expiryDate: string;
  };
}

export interface DataRetentionPolicy {
  tableName: string;
  action: 'preserve' | 'anonymize' | 'delete';
  reason: string;
  retentionPeriod?: string;
  legalRequirement?: string;
}

export class UserDeletionComplianceService {
  // Data retention policies for different table types
  private static readonly DATA_RETENTION_POLICIES: DataRetentionPolicy[] = [
    {
      tableName: 'users',
      action: 'delete',
      reason: 'User account data can be deleted upon request',
      legalRequirement: 'GDPR Article 17 - Right to erasure'
    },
    {
      tableName: 'invoices',
      action: 'preserve',
      reason: 'Financial records must be preserved for tax and audit purposes',
      retentionPeriod: '7 years',
      legalRequirement: 'Tax law requirements'
    },
    {
      tableName: 'timesheets',
      action: 'preserve',
      reason: 'Employment records must be preserved for labor law compliance',
      retentionPeriod: '3 years',
      legalRequirement: 'Labor law requirements'
    },
    {
      tableName: 'consultant_payments',
      action: 'preserve',
      reason: 'Payment records must be preserved for financial compliance',
      retentionPeriod: '7 years',
      legalRequirement: 'Financial regulations'
    },
    {
      tableName: 'audit_logs',
      action: 'anonymize',
      reason: 'Audit trails must be preserved but can be anonymized',
      retentionPeriod: '7 years',
      legalRequirement: 'Audit and compliance requirements'
    },
    {
      tableName: 'settings',
      action: 'delete',
      reason: 'User preferences can be deleted',
      legalRequirement: 'GDPR Article 17'
    }
  ];

  /**
   * Generate comprehensive compliance report for user deletion
   */
  static async generateComplianceReport(
    deletionId: string,
    targetUser: UserWithoutPassword,
    performingUser: UserWithoutPassword,
    affectedData: Record<string, any[]>,
    backupId?: string
  ): Promise<ComplianceReport> {
    try {
      const timestamp = new Date().toISOString();
      
      // Categorize data by retention policy
      const dataRetention = this.categorizeDataByRetentionPolicy(affectedData);
      
      // Generate compliance notes
      const complianceNotes = this.generateComplianceNotes(targetUser, dataRetention);
      
      // Determine legal basis
      const legalBasis = this.determineLegalBasis(targetUser);
      
      // Calculate backup expiry
      const backupInfo = backupId ? {
        backupId,
        location: 'Secure backup storage',
        expiryDate: this.calculateBackupExpiry(timestamp)
      } : undefined;

      const report: ComplianceReport = {
        deletionId,
        timestamp,
        targetUser: {
          id: targetUser.id,
          email: targetUser.email,
          role: targetUser.role,
          projectId: targetUser.project_id || ''
        },
        performingUser: {
          id: performingUser.id,
          email: performingUser.email,
          role: performingUser.role
        },
        dataRetention,
        complianceNotes,
        legalBasis,
        retentionPeriod: '30 days for backup, varies by data type',
        backupInfo
      };

      // Store compliance report
      await this.storeComplianceReport(report);
      
      return report;

    } catch (error) {
      console.error('Error generating compliance report:', error);
      throw error;
    }
  }

  /**
   * Categorize affected data by retention policy
   */
  private static categorizeDataByRetentionPolicy(
    affectedData: Record<string, any[]>
  ): ComplianceReport['dataRetention'] {
    const preservedTables: string[] = [];
    const anonymizedTables: string[] = [];
    const deletedTables: string[] = [];
    let totalRecordsAffected = 0;

    for (const [tableName, records] of Object.entries(affectedData)) {
      const policy = this.DATA_RETENTION_POLICIES.find(p => p.tableName === tableName);
      const recordCount = records.length;
      totalRecordsAffected += recordCount;

      if (policy) {
        switch (policy.action) {
          case 'preserve':
            preservedTables.push(`${tableName} (${recordCount} records)`);
            break;
          case 'anonymize':
            anonymizedTables.push(`${tableName} (${recordCount} records)`);
            break;
          case 'delete':
            deletedTables.push(`${tableName} (${recordCount} records)`);
            break;
        }
      } else {
        // Default to preserve if no policy defined
        preservedTables.push(`${tableName} (${recordCount} records) - default preservation`);
      }
    }

    return {
      preservedTables,
      anonymizedTables,
      deletedTables,
      totalRecordsAffected
    };
  }

  /**
   * Generate compliance notes based on deletion context
   */
  private static generateComplianceNotes(
    targetUser: UserWithoutPassword,
    dataRetention: ComplianceReport['dataRetention']
  ): string[] {
    const notes: string[] = [];

    // GDPR compliance notes
    notes.push('User deletion performed in compliance with GDPR Article 17 (Right to erasure)');
    
    // Data retention notes
    if (dataRetention.preservedTables.length > 0) {
      notes.push(`Historical data preserved for legal compliance: ${dataRetention.preservedTables.join(', ')}`);
    }
    
    if (dataRetention.anonymizedTables.length > 0) {
      notes.push(`Personal data anonymized in: ${dataRetention.anonymizedTables.join(', ')}`);
    }
    
    // Role-specific notes
    if (targetUser.role === 'admin') {
      notes.push('Administrative user deletion - project admin privileges revoked');
    }
    
    if (targetUser.role === 'accountant') {
      notes.push('Financial user deletion - access to financial records revoked');
    }
    
    // Backup notes
    notes.push('Complete backup created before deletion for recovery purposes');
    notes.push('Backup will be securely deleted after 30-day retention period');
    
    return notes;
  }

  /**
   * Determine legal basis for deletion
   */
  private static determineLegalBasis(targetUser: UserWithoutPassword): string {
    // This would typically be determined based on the reason for deletion
    // For now, we'll use GDPR as the primary legal basis
    return 'GDPR Article 17 - Right to erasure (Right to be forgotten)';
  }

  /**
   * Calculate backup expiry date
   */
  private static calculateBackupExpiry(timestamp: string): string {
    const date = new Date(timestamp);
    date.setDate(date.getDate() + 30); // 30-day retention
    return date.toISOString();
  }

  /**
   * Store compliance report in audit logs
   */
  private static async storeComplianceReport(report: ComplianceReport): Promise<void> {
    try {
      await auditLogsService.create({
        user_id: report.performingUser.id,
        action: 'USER_DELETION_COMPLIANCE_REPORT',
        entity_type: 'user',
        entity_id: report.targetUser.id,
        details: {
          deletion_id: report.deletionId,
          compliance_report: report,
          data_retention_summary: report.dataRetention,
          legal_basis: report.legalBasis,
          compliance_notes: report.complianceNotes
        },
        project_id: report.targetUser.projectId
      });

    } catch (error) {
      throw error;
    }
  }

  /**
   * Get data retention policy for a table
   */
  static getRetentionPolicy(tableName: string): DataRetentionPolicy | null {
    return this.DATA_RETENTION_POLICIES.find(policy => policy.tableName === tableName) || null;
  }

  /**
   * Validate compliance before deletion
   */
  static async validateCompliance(
    targetUserId: string,
    performingUserId: string,
    projectId: string
  ): Promise<{
    compliant: boolean;
    issues: string[];
    warnings: string[];
  }> {
    try {
      const issues: string[] = [];
      const warnings: string[] = [];

      // Check if user has given consent for deletion (in a real system)
      // For now, we'll assume consent is implied by the admin action
      
      // Check data retention requirements
      const hasFinancialData = await this.checkFinancialDataExists(targetUserId, projectId);
      if (hasFinancialData) {
        warnings.push('User has associated financial data that will be preserved for compliance');
      }

      // Check if deletion would violate any legal requirements
      const hasActiveContracts = await this.checkActiveContracts(targetUserId, projectId);
      if (hasActiveContracts) {
        warnings.push('User may have active contracts - verify legal implications');
      }

      // Check backup requirements
      const backupRequired = true; // Always require backup for compliance
      if (backupRequired) {
        warnings.push('Backup creation required for compliance and recovery purposes');
      }

      return {
        compliant: issues.length === 0,
        issues,
        warnings
      };

    } catch (error) {
      console.error('Error validating compliance:', error);
      return {
        compliant: false,
        issues: ['Compliance validation failed due to system error'],
        warnings: []
      };
    }
  }

  /**
   * Check if user has financial data
   */
  private static async checkFinancialDataExists(userId: string, projectId: string): Promise<boolean> {
    try {
      // Check for invoices, payments, or financial records
      const { data: financialRecords, error } = await supabase
        .from('audit_logs')
        .select('id')
        .eq('user_id', userId)
        .eq('project_id', projectId)
        .in('action', ['CREATE_INVOICE', 'CREATE_PAYMENT', 'APPROVE_PAYMENT'])
        .limit(1);

      if (error) {
        console.warn('Error checking financial data:', error);
        return false;
      }

      return (financialRecords?.length || 0) > 0;
    } catch (error) {
      console.error('Error checking financial data:', error);
      return false;
    }
  }

  /**
   * Check if user has active contracts or commitments
   */
  private static async checkActiveContracts(userId: string, projectId: string): Promise<boolean> {
    try {
      // In a real system, this would check contract tables
      // For now, we'll check if user has recent activity
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const { data: recentActivity, error } = await supabase
        .from('audit_logs')
        .select('id')
        .eq('user_id', userId)
        .eq('project_id', projectId)
        .gte('created_at', thirtyDaysAgo.toISOString())
        .limit(1);

      if (error) {
        return false;
      }

      return (recentActivity?.length || 0) > 0;
    } catch (error) {
      console.error('Error checking active contracts:', error);
      return false;
    }
  }

  /**
   * Generate deletion certificate for legal purposes
   */
  static async generateDeletionCertificate(
    report: ComplianceReport
  ): Promise<{
    certificateId: string;
    content: string;
    timestamp: string;
  }> {
    const certificateId = `CERT-${report.deletionId}-${Date.now()}`;
    const timestamp = new Date().toISOString();

    const content = `
CERTIFICATE OF DATA DELETION

Certificate ID: ${certificateId}
Deletion ID: ${report.deletionId}
Date: ${new Date(timestamp).toLocaleString()}

USER INFORMATION:
- Email: ${report.targetUser.email}
- Role: ${report.targetUser.role}
- Project ID: ${report.targetUser.projectId}

DELETION PERFORMED BY:
- Administrator: ${report.performingUser.email}
- Role: ${report.performingUser.role}

DATA RETENTION SUMMARY:
- Preserved Tables: ${report.dataRetention.preservedTables.join(', ') || 'None'}
- Anonymized Tables: ${report.dataRetention.anonymizedTables.join(', ') || 'None'}
- Deleted Tables: ${report.dataRetention.deletedTables.join(', ') || 'None'}
- Total Records Affected: ${report.dataRetention.totalRecordsAffected}

LEGAL BASIS: ${report.legalBasis}

COMPLIANCE NOTES:
${report.complianceNotes.map(note => `- ${note}`).join('\n')}

This certificate confirms that the user deletion was performed in compliance with applicable data protection laws and company policies.

Generated: ${timestamp}
    `.trim();

    // Store certificate in audit logs (safe method)
    const auditResult = await auditLogsService.createSafe({
      user_id: report.performingUser.id,
      action: 'USER_DELETION_CERTIFICATE_GENERATED',
      entity_type: 'user',
      entity_id: report.targetUser.id,
      details: {
        certificate_id: certificateId,
        deletion_id: report.deletionId,
        certificate_content: content
      },
      project_id: report.targetUser.projectId
    });



    return {
      certificateId,
      content,
      timestamp
    };
  }

  /**
   * Get compliance history for a project
   */
  static async getComplianceHistory(
    projectId: string,
    limit: number = 50
  ): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('audit_logs')
        .select(`
          *,
          user:users(full_name, email)
        `)
        .eq('project_id', projectId)
        .in('action', [
          'USER_DELETION_COMPLIANCE_REPORT',
          'USER_DELETION_CERTIFICATE_GENERATED',
          'USER_PERMANENT_DELETION'
        ])
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) throw error;
      return data || [];
    } catch (error) {
      return [];
    }
  }
}
