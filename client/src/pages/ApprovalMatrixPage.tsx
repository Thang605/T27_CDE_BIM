import { useState, useEffect } from 'react'
import { Shield, Edit2, Trash2 } from 'lucide-react'
import { projectsApi } from '../services/api'
import Footer from '../components/Footer'

export default function ApprovalMatrixPage() {
  const [approvalRules, setApprovalRules] = useState<any[]>([])
  const [editingRuleDisc, setEditingRuleDisc] = useState<string | null>(null)
  const [editType, setEditType] = useState<string>('role')
  const [projectMembers, setProjectMembers] = useState<any[]>([])
  const [userToast, setUserToast] = useState<string | null>(null)
  
  const activeProjectId = localStorage.getItem('activeProjectId')
  const activeProjectName = localStorage.getItem('activeProjectName')

  useEffect(() => {
    if (activeProjectId) {
      projectsApi.get(activeProjectId).then(data => {
        if (data.members) setProjectMembers(data.members)
      }).catch(() => {})
      projectsApi.listApprovalRules(activeProjectId).then(data => setApprovalRules(data)).catch(() => {})
    }
  }, [activeProjectId])

  const handleSaveRule = async (e: React.FormEvent<HTMLFormElement>, discipline: string) => {
    e.preventDefault();
    if (!activeProjectId) return;
    const fd = new FormData(e.currentTarget);
    const type = fd.get('type') as string;
    const data: any = { discipline };
    
    if (type === 'role') {
      data.role = fd.get('role') as string;
      data.userId = null;
    } else {
      data.userId = fd.get('userId') as string;
      data.role = 'BIM_MANAGER';
    }

    try {
      const updatedRule = await projectsApi.upsertApprovalRule(activeProjectId, data);
      setApprovalRules(prev => {
        const idx = prev.findIndex(r => r.discipline === discipline);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = updatedRule;
          return next;
        } else {
          return [...prev, updatedRule];
        }
      });
      setEditingRuleDisc(null);
      setUserToast('✅ Lưu cấu hình phê duyệt thành công');
    } catch (err: any) {
      setUserToast(`❌ ${err.message}`);
    }
    setTimeout(() => setUserToast(null), 3000);
  }

  const handleDeleteRule = async (discipline: string) => {
    if (!activeProjectId) return;
    if (!window.confirm(`Bạn có chắc chắn muốn xóa cấu hình phê duyệt của bộ môn ${discipline}? Quy trình sẽ quay về mặc định.`)) return;

    try {
      await projectsApi.deleteApprovalRule(activeProjectId, discipline);
      setApprovalRules(prev => prev.filter(r => r.discipline !== discipline));
      setUserToast('🗑️ Đã xóa cấu hình, quy trình phê duyệt quay về mặc định');
    } catch (err: any) {
      setUserToast(`❌ ${err.message}`);
    }
    setTimeout(() => setUserToast(null), 3000);
  }

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title">
          <Shield size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />
          Ma trận phê duyệt
        </h1>
      </header>

      <div className="page-content animate-fadeIn">
        {userToast && (
          <div style={{
            position: 'fixed', top: 20, right: 20, zIndex: 1000,
            padding: '12px 24px', borderRadius: 8, color: 'white',
            background: userToast.startsWith('✅') ? '#10b981' : '#ef4444',
            boxShadow: 'var(--shadow-lg)', fontWeight: 600,
          }}>
            {userToast}
          </div>
        )}

        <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 16 }}>
          Cấu hình quy trình phê duyệt cho dự án: <strong>{activeProjectName || ''}</strong>
        </div>

        {!activeProjectId ? (
          <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
            Vui lòng chọn một dự án để thiết lập ma trận phê duyệt.
          </div>
        ) : (
          <div className="card">
            <div className="card-header">
              <h3>
                <Shield size={16} style={{ marginRight: 8, verticalAlign: 'middle' }} />
                Ma trận phê duyệt (Approval Matrix - ISO 19650)
              </h3>
            </div>
            <div className="card-body">
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 20 }}>
                Thiết lập quy định phê duyệt cho từng Bộ môn (Discipline). Khi kỹ sư bấm **"Gửi duyệt"** (WIP → PENDING), chỉ những tài khoản có vai trò được chỉ định hoặc người dùng cụ thể mới có thẩm quyền **"Duyệt"** (Approved) tài liệu đó.
              </div>

              {['ARC', 'STR', 'MEP', 'CIV', 'GEN'].map(disc => {
                const rule = approvalRules.find(r => r.discipline === disc);
                const isEditing = editingRuleDisc === disc;

                const displayNameMap: Record<string, string> = {
                  ARC: 'Kiến trúc (Architecture)',
                  STR: 'Kết cấu (Structure)',
                  MEP: 'Cơ điện (MEP)',
                  CIV: 'Hạ tầng / Dân dụng (Civil)',
                  GEN: 'Tổng hợp / Khác (General)'
                };

                return (
                  <div key={disc} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 0', borderBottom: '1px solid var(--border-secondary)' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 14, fontWeight: 700 }}>{displayNameMap[disc] || disc}</div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>
                        {rule ? (
                          rule.userId ? (
                            <span>👤 Chỉ định: <strong style={{ color: 'var(--color-primary)' }}>{rule.user?.name || 'User'}</strong> ({rule.user?.email})</span>
                          ) : (
                            <span>🛡️ Vai trò: <strong style={{ color: 'var(--color-primary)' }}>{rule.role}</strong></span>
                          )
                        ) : (
                          <span>⚙️ Mặc định: <strong style={{ color: 'var(--text-secondary)' }}>BIM_MANAGER hoặc ADMIN</strong></span>
                        )}
                      </div>
                    </div>

                    {isEditing ? (
                      <form onSubmit={(e) => handleSaveRule(e, disc)} style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>Phê duyệt theo:</div>
                          <select className="form-select select-sm" name="type" defaultValue={rule?.userId ? 'user' : 'role'} onChange={(e) => setEditType(e.target.value)} style={{ padding: '4px 8px', fontSize: 13, background: 'var(--bg-primary)', border: '1px solid var(--border-primary)', color: 'var(--text-primary)', borderRadius: 'var(--radius-sm)' }}>
                            <option value="role">Vai trò</option>
                            <option value="user">Người dùng cụ thể</option>
                          </select>
                        </div>

                        {editType === 'role' ? (
                          <div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>Vai trò:</div>
                            <select className="form-select select-sm" name="role" defaultValue={rule?.role || 'BIM_MANAGER'} style={{ padding: '4px 8px', fontSize: 13, background: 'var(--bg-primary)', border: '1px solid var(--border-primary)', color: 'var(--text-primary)', borderRadius: 'var(--radius-sm)' }}>
                              <option value="BIM_MANAGER">BIM Manager</option>
                              <option value="ADMIN">System Admin</option>
                            </select>
                          </div>
                        ) : (
                          <div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>Người duyệt:</div>
                            <select className="form-select select-sm" name="userId" defaultValue={rule?.userId || ''} required style={{ padding: '4px 8px', fontSize: 13, maxWidth: 220, background: 'var(--bg-primary)', border: '1px solid var(--border-primary)', color: 'var(--text-primary)', borderRadius: 'var(--radius-sm)' }}>
                              <option value="" disabled>-- Chọn thành viên --</option>
                              {projectMembers.map(m => (
                                <option key={m.user.id} value={m.user.id}>{m.user.name} ({m.user.email})</option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div style={{ display: 'flex', gap: 6, marginTop: 16 }}>
                          <button type="submit" className="btn btn-primary btn-sm" style={{ padding: '4px 10px', fontSize: 12 }}>Lưu</button>
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingRuleDisc(null)} style={{ padding: '4px 10px', fontSize: 12 }}>Hủy</button>
                        </div>
                      </form>
                    ) : (
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button className="btn btn-secondary btn-sm" onClick={() => { setEditingRuleDisc(disc); setEditType(rule?.userId ? 'user' : 'role') }} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <Edit2 size={12} /> Cấu hình
                        </button>
                        {rule && (
                          <button className="btn btn-sm" onClick={() => handleDeleteRule(disc)} style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444', border: 'none', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Trash2 size={12} /> Xóa
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        <Footer />
      </div>
    </>
  )
}
