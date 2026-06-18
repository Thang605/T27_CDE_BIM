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

// ISO 19650-2 suitability codes — what the information container may be used for
export const SUITABILITY_CODES: Record<string, string> = {
  S0: 'WIP — Khởi tạo, chưa chia sẻ',
  S1: 'Shared — Phù hợp để phối hợp (coordination)',
  S2: 'Shared — Phù hợp để tham khảo thông tin',
  S3: 'Shared — Phù hợp để soát xét & góp ý',
  S4: 'Shared — Phù hợp để phê duyệt giai đoạn',
  S5: 'Shared — Phù hợp để CĐT chấp thuận PIM',
  A1: 'Published — Được phép thi công (giai đoạn 1)',
  A2: 'Published — Được phép thi công (giai đoạn 2)',
  A3: 'Published — Được phép thi công (giai đoạn 3)',
  A4: 'Published — Được phép thi công (giai đoạn 4)',
  A5: 'Published — Được phép thi công (giai đoạn 5)',
  A6: 'Published — Được phép thi công (giai đoạn 6)',
  CR: 'Published — Hồ sơ hoàn công (as-built)',
};

// Suitability codes allowed for each workflow state
export const SUITABILITY_BY_STATUS: Record<string, string[]> = {
  WIP: ['S0'],
  REJECTED: ['S0'],
  PENDING: ['S3'],
  APPROVED: ['S1', 'S2', 'S3', 'S4', 'S5'],
  PUBLISHED: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'CR'],
  ARCHIVED: Object.keys(SUITABILITY_CODES),
};

export function isSuitabilityValidForStatus(code: string, status: string): boolean {
  return (SUITABILITY_BY_STATUS[status] || []).includes(code);
}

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

    if (!/^[A-Z0-9_]{2,15}$/.test(parsed.projectCode)) {
      errors.push('Mã dự án phải từ 2-15 ký tự chữ, số hoặc dấu gạch dưới (VD: PRJ01, PRJ_DIENLAC)');
    }
    if (!/^[A-Z0-9_]{2,10}$/.test(parsed.zoneCode)) {
      errors.push('Mã phân khu phải từ 2-10 ký tự chữ, số hoặc dấu gạch dưới (VD: ZN01, T27)');
    }
    if (!/^[A-Z0-9_]{2,5}$/.test(parsed.discipline)) {
      errors.push('Mã bộ môn phải từ 2-5 ký tự chữ, số hoặc gạch dưới (không dấu, viết hoa)');
    }
    if (!/^[A-Z0-9_]{2,5}$/.test(parsed.level)) {
      errors.push('Mã tầng phải từ 2-5 ký tự chữ, số hoặc gạch dưới (không dấu, viết hoa)');
    }
    if (!/^[A-Z0-9_]{2,5}$/.test(parsed.docType)) {
      errors.push('Mã loại tài liệu phải từ 2-5 ký tự chữ, số hoặc gạch dưới (không dấu, viết hoa)');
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
