import type { Discipline } from '@prisma/client';

/**
 * ISO 19650 Naming Convention Engine
 * Format: {Project}-{Zone}-{Discipline}-{Level}-{Type}-{Role}-{Number}
 * Example: PRJ01-ZN01-ARC-L01-DR-A-0001
 */

export interface NamingInput {
  projectCode: string;
  zoneCode: string;
  discipline: Discipline;
  level: string;
  docType: string;
  roleCode: string;
  sequence: number;
}

// Document types allowed
export const DOC_TYPES: Record<string, string> = {
  DR: 'Drawing (2D)',
  MO: 'Model (3D)',
  RP: 'Report',
  SC: 'Schedule',
  SP: 'Specification',
  VS: 'Visualization',
  CO: 'Correspondence',
};

// Role codes
export const ROLE_CODES: Record<string, string> = {
  A: 'Architect',
  S: 'Structural Engineer',
  M: 'MEP Engineer',
  C: 'Civil Engineer',
  L: 'Landscape Architect',
  P: 'Project Manager',
};

// Discipline display names (Vietnamese)
export const DISCIPLINE_NAMES: Record<Discipline, string> = {
  ARC: 'Kiến trúc',
  STR: 'Kết cấu',
  MEP: 'Cơ điện',
  ELE: 'Điện',
  PLB: 'Cấp thoát nước',
  FPR: 'Phòng cháy',
  LDS: 'Cảnh quan',
  CIV: 'Hạ tầng',
  GEN: 'Tổng hợp',
};

export const namingService = {
  /**
   * Generate ISO 19650 compliant document name
   */
  generateName(input: NamingInput): string {
    const { projectCode, zoneCode, discipline, level, docType, roleCode, sequence } = input;
    const seqStr = String(sequence).padStart(4, '0');
    return `${projectCode}-${zoneCode}-${discipline}-${level}-${docType}-${roleCode}-${seqStr}`;
  },

  /**
   * Parse an ISO 19650 name back to components
   */
  parseName(nameCode: string): NamingInput | null {
    const parts = nameCode.split('-');
    if (parts.length !== 7) return null;

    return {
      projectCode: parts[0],
      zoneCode: parts[1],
      discipline: parts[2] as Discipline,
      level: parts[3],
      docType: parts[4],
      roleCode: parts[5],
      sequence: parseInt(parts[6], 10),
    };
  },

  /**
   * Validate naming convention
   */
  validate(nameCode: string): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    const parsed = this.parseName(nameCode);

    if (!parsed) {
      errors.push('Tên file phải có đúng 7 phần cách nhau bởi dấu "-"');
      return { valid: false, errors };
    }

    if (!/^[A-Z]{2,5}\d{2}$/.test(parsed.projectCode)) {
      errors.push('Mã dự án phải có 2-5 ký tự chữ + 2 số (VD: PRJ01)');
    }
    if (!/^[A-Z]{2}\d{2}$/.test(parsed.zoneCode)) {
      errors.push('Mã phân khu phải có 2 ký tự + 2 số (VD: ZN01)');
    }
    if (!Object.keys(DISCIPLINE_NAMES).includes(parsed.discipline)) {
      errors.push(`Bộ môn không hợp lệ. Chọn: ${Object.keys(DISCIPLINE_NAMES).join(', ')}`);
    }
    if (!/^L\d{2}$/.test(parsed.level)) {
      errors.push('Tầng phải có định dạng L + 2 số (VD: L01, L00)');
    }
    if (!DOC_TYPES[parsed.docType]) {
      errors.push(`Loại tài liệu không hợp lệ. Chọn: ${Object.keys(DOC_TYPES).join(', ')}`);
    }

    return { valid: errors.length === 0, errors };
  },

  /**
   * Increment revision: P01.01 -> P01.02, P01.99 -> P02.01
   */
  nextRevision(current: string): string {
    const match = current.match(/^P(\d{2})\.(\d{2})$/);
    if (!match) return 'P01.01';

    let major = parseInt(match[1], 10);
    let minor = parseInt(match[2], 10);

    minor++;
    if (minor > 99) {
      major++;
      minor = 1;
    }

    return `P${String(major).padStart(2, '0')}.${String(minor).padStart(2, '0')}`;
  },
};
