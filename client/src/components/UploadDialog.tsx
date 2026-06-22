import { useState, useEffect } from 'react'
import { Upload, X, FileUp, Check, Loader, Plus, Trash2, Edit2 } from 'lucide-react'
import { documentsApi, projectsApi } from '../services/api'

const ZONES = [
  { code: 'ZN01', name: 'Phân khu A' },
  { code: 'ZN02', name: 'Phân khu B' },
  { code: 'ZN03', name: 'Hạ tầng chung' },
]

const DISCIPLINES = [
  { code: 'ARC', name: 'Kiến trúc', color: '#3b82f6' },
  { code: 'STR', name: 'Kết cấu', color: '#10b981' },
  { code: 'MEP', name: 'Cơ điện', color: '#f59e0b' },
  { code: 'ELE', name: 'Điện', color: '#8b5cf6' },
  { code: 'PLB', name: 'Cấp thoát nước', color: '#06b6d4' },
  { code: 'FPR', name: 'Phòng cháy', color: '#ef4444' },
]

const LEVELS = Array.from({ length: 20 }, (_, i) => ({
  code: `L${String(i).padStart(2, '0')}`,
  name: i === 0 ? 'Tầng hầm' : `Tầng ${i}`,
}))

const DOC_TYPES = [
  { code: 'MO', name: 'Mô hình 3D (.ifc)' },
  { code: 'DR', name: 'Bản vẽ 2D (.pdf)' },
  { code: 'RP', name: 'Báo cáo' },
  { code: 'SC', name: 'Bảng biểu' },
]

const ROLES = [
  { code: 'A', name: 'Architect' },
  { code: 'S', name: 'Structural' },
  { code: 'M', name: 'MEP' },
  { code: 'C', name: 'Civil' },
]

const DISCIPLINE_TO_ROLE: Record<string, string> = {
  'ARC': 'A',
  'STR': 'S',
  'MEP': 'M',
  'ELE': 'M',
  'PLB': 'M',
  'FPR': 'M',
  'CIV': 'C',
}

const ROLE_TO_DISCIPLINE: Record<string, string> = {
  'A': 'ARC',
  'S': 'STR',
  'M': 'MEP',
  'C': 'CIV',
}

interface Props {
  open: boolean
  onClose: () => void
  onUploaded?: () => void
}

export default function UploadDialog({ open, onClose, onUploaded }: Props) {
  const [step, setStep] = useState(1)
  const [project, setProject] = useState('')
  const [projectId, setProjectId] = useState('')
  const [zone, setZone] = useState('')
  const [discipline, setDiscipline] = useState('')
  const [level, setLevel] = useState('')
  const [docType, setDocType] = useState('')
  const [role, setRole] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadResult, setUploadResult] = useState<'success' | 'error' | null>(null)
  const [projects, setProjects] = useState<any[]>([])

  // Custom metadata lists state
  const [zonesList, setZonesList] = useState<any[]>([])
  const [disciplinesList, setDisciplinesList] = useState<any[]>([])
  const [levelsList, setLevelsList] = useState<any[]>([])
  const [docTypesList, setDocTypesList] = useState<any[]>([])
  const [rolesList, setRolesList] = useState<any[]>([])

  // Metadata Manager Modal State
  const [managerOpen, setManagerOpen] = useState(false)
  const [managerTitle, setManagerTitle] = useState('')
  const [managerType, setManagerType] = useState<'zone' | 'discipline' | 'level' | 'doctype' | 'role'>('zone')

  // Helper functions for localStorage
  const getLocalStorageList = (key: string, defaultValue: any[]) => {
    const stored = localStorage.getItem(key)
    if (stored) {
      try {
        return JSON.parse(stored)
      } catch (e) {
        console.error("Failed to parse stored metadata for " + key, e)
      }
    }
    return defaultValue
  }

  const saveLocalStorageList = (key: string, value: any[]) => {
    localStorage.setItem(key, JSON.stringify(value))
  }

  // Fetch projects from API
  useEffect(() => {
    if (!open) return
    projectsApi.list()
      .then(data => {
        setProjects(data)
        if (data.length > 0 && !projectId) {
          const activeId = localStorage.getItem('activeProjectId');
          const p = data.find((x: any) => x.id === activeId) || data[0];
          setProject(p.code)
          setProjectId(p.id)
        }
      })
      .catch(() => {
        setProjects([
          { id: 'demo', code: 'PRJ01', name: 'Khu đô thị Sunrise' },
          { id: 'demo2', code: 'PRJ02', name: 'Cao ốc văn phòng Delta' },
        ])
      })
  }, [open])

  // Load custom metadata when active project changes
  useEffect(() => {
    if (!projectId) return
    
    const zList = getLocalStorageList(`cde_custom_zones_${projectId}`, ZONES)
    const dList = getLocalStorageList(`cde_custom_disciplines_${projectId}`, DISCIPLINES)
    const lList = getLocalStorageList(`cde_custom_levels_${projectId}`, LEVELS)
    const dtList = getLocalStorageList(`cde_custom_doctypes_${projectId}`, DOC_TYPES)
    const rList = getLocalStorageList(`cde_custom_roles_${projectId}`, ROLES)

    setZonesList(zList)
    setDisciplinesList(dList)
    setLevelsList(lList)
    setDocTypesList(dtList)
    setRolesList(rList)

    // Pre-select saved values or first values if available
    const lastZone = localStorage.getItem(`cde_last_zone_${projectId}`)
    if (lastZone && zList.some((z: any) => z.code === lastZone)) {
      setZone(lastZone)
    } else if (zList.length > 0) {
      setZone(zList[0].code)
    }

    const lastDiscipline = localStorage.getItem(`cde_last_discipline_${projectId}`)
    if (lastDiscipline && dList.some((d: any) => d.code === lastDiscipline)) {
      setDiscipline(lastDiscipline)
    } else if (dList.length > 0) {
      setDiscipline(dList[0].code)
    }

    const lastLevel = localStorage.getItem(`cde_last_level_${projectId}`)
    if (lastLevel && lList.some((l: any) => l.code === lastLevel)) {
      setLevel(lastLevel)
    } else if (lList.length > 0) {
      setLevel(lList[0].code)
    }

    const lastDocType = localStorage.getItem(`cde_last_doctype_${projectId}`)
    if (lastDocType && dtList.some((d: any) => d.code === lastDocType)) {
      setDocType(lastDocType)
    } else if (dtList.length > 0) {
      setDocType(dtList[0].code)
    }

    const lastRole = localStorage.getItem(`cde_last_role_${projectId}`)
    if (lastRole && rList.some((r: any) => r.code === lastRole)) {
      setRole(lastRole)
    } else if (rList.length > 0) {
      setRole(rList[0].code)
    }
  }, [projectId])

  // Save selected values to localStorage for persistence
  useEffect(() => {
    if (!projectId) return
    if (zone) localStorage.setItem(`cde_last_zone_${projectId}`, zone)
  }, [zone, projectId])

  useEffect(() => {
    if (!projectId) return
    if (discipline) localStorage.setItem(`cde_last_discipline_${projectId}`, discipline)
  }, [discipline, projectId])

  useEffect(() => {
    if (!projectId) return
    if (level) localStorage.setItem(`cde_last_level_${projectId}`, level)
  }, [level, projectId])

  useEffect(() => {
    if (!projectId) return
    if (docType) localStorage.setItem(`cde_last_doctype_${projectId}`, docType)
  }, [docType, projectId])

  useEffect(() => {
    if (!projectId) return
    if (role) localStorage.setItem(`cde_last_role_${projectId}`, role)
  }, [role, projectId])



  const handleOpenManager = (type: 'zone' | 'discipline' | 'level' | 'doctype' | 'role', title: string) => {
    setManagerType(type)
    setManagerTitle(title)
    setManagerOpen(true)
  }

  const handleSaveMetadata = (newItems: any[]) => {
    if (!projectId) return
    if (managerType === 'zone') {
      setZonesList(newItems)
      saveLocalStorageList(`cde_custom_zones_${projectId}`, newItems)
    } else if (managerType === 'discipline') {
      setDisciplinesList(newItems)
      saveLocalStorageList(`cde_custom_disciplines_${projectId}`, newItems)
    } else if (managerType === 'level') {
      setLevelsList(newItems)
      saveLocalStorageList(`cde_custom_levels_${projectId}`, newItems)
    } else if (managerType === 'doctype') {
      setDocTypesList(newItems)
      saveLocalStorageList(`cde_custom_doctypes_${projectId}`, newItems)
    } else if (managerType === 'role') {
      setRolesList(newItems)
      saveLocalStorageList(`cde_custom_roles_${projectId}`, newItems)
    }
  }

  if (!open) return null

  // Generate ISO 19650 name
  const generatedName = project && zone && discipline && level && docType && role
    ? `${project}-${zone}-${discipline}-${level}-${docType}-${role}-0001`
    : '...'

  const canProceed = step === 1
    ? (project && zone && discipline && level && docType && role)
    : file !== null

  const handleFileSelect = (selectedFile: File) => {
    setFile(selectedFile)
    const ext = selectedFile.name.split('.').pop()?.toLowerCase()
    if (ext === 'pdf' && (docType === 'MO' || docType === 'RP' || docType === 'SC')) {
      if (docTypesList.some(t => t.code === 'DR')) {
        setDocType('DR')
      }
    } else if (ext === 'ifc' && (docType === 'DR' || docType === 'RP' || docType === 'SC')) {
      if (docTypesList.some(t => t.code === 'MO')) {
        setDocType('MO')
      }
    } else if ((ext === 'docx' || ext === 'doc') && (docType === 'MO' || docType === 'DR')) {
      if (docTypesList.some(t => t.code === 'RP')) {
        setDocType('RP')
      }
    } else if ((ext === 'xlsx' || ext === 'xls') && (docType === 'MO' || docType === 'DR')) {
      if (docTypesList.some(t => t.code === 'SC')) {
        setDocType('SC')
      }
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    if (e.dataTransfer.files.length > 0) handleFileSelect(e.dataTransfer.files[0])
  }

  const handleProjectChange = (code: string) => {
    setProject(code)
    const p = projects.find(p => p.code === code)
    if (p) setProjectId(p.id)
  }

  const handleUpload = async () => {
    if (!file) return
    setUploading(true)
    setUploadResult(null)

    try {
      // Step 1: Generate the correct name from API
      let nameCode = generatedName
      try {
        const nameResult = await documentsApi.generateName({
          projectCode: project, zoneCode: zone, discipline, level, docType, roleCode: role,
        })
        nameCode = nameResult.nameCode
      } catch {
        // Use locally generated name as fallback
      }

      // Step 2: Upload file via multipart form
      const token = localStorage.getItem('accessToken')
      const formData = new FormData()
      formData.append('file', file)
      formData.append('projectId', projectId)
      formData.append('nameCode', nameCode)
      formData.append('discipline', discipline)
      formData.append('level', level)
      formData.append('docType', docType)

      const res = await fetch('/api/documents/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      })

      if (!res.ok) {
        // Fallback to JSON-only create (no file storage)
        await documentsApi.create({
          projectId, nameCode, discipline, level, docType,
          fileName: file.name, fileSize: file.size,
          mimeType: file.name.endsWith('.ifc') ? 'application/x-step' : 'application/pdf',
        })
      }

      setUploadResult('success')
      setTimeout(() => {
        onUploaded?.()
        onClose()
        setStep(1)
        setFile(null)
        setUploadResult(null)
      }, 1500)
    } catch (err: any) {
      console.error('Upload failed:', err)
      setUploadResult('error')
    }
    setUploading(false)
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 100,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
    }} onClick={onClose}>
      <div style={{
        width: 560, maxHeight: '90vh', overflow: 'auto',
        background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)',
        borderRadius: 'var(--radius-xl)', boxShadow: 'var(--shadow-lg)',
      }} onClick={e => e.stopPropagation()} className="animate-fadeIn">
        {/* Header */}
        <div style={{ padding: '20px 28px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: 18, fontWeight: 700 }}>
            <Upload size={18} style={{ marginRight: 8, verticalAlign: 'middle' }} />
            Upload Tài liệu
          </h2>
          <button className="btn btn-ghost" onClick={onClose}><X size={18} /></button>
        </div>

        {/* Steps indicator */}
        <div style={{ padding: '16px 28px', display: 'flex', gap: 8, borderBottom: '1px solid var(--border-primary)' }}>
          {['Đặt tên ISO 19650', 'Chọn file'].map((s, i) => (
            <div key={i} style={{
              flex: 1, padding: '8px 12px', borderRadius: 'var(--radius-sm)',
              background: step === i + 1 ? 'var(--color-primary-light)' : 'var(--bg-tertiary)',
              color: step === i + 1 ? 'var(--color-primary)' : 'var(--text-muted)',
              fontSize: 13, fontWeight: 600, textAlign: 'center',
            }}>
              {i + 1}. {s}
            </div>
          ))}
        </div>

        <div style={{ padding: 28 }}>
          {step === 1 ? (
            <>
              {/* Naming Wizard */}
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 20 }}>
                Chọn thông tin từ menu thả xuống. Hệ thống sẽ tự động tạo tên file chuẩn ISO 19650.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <div style={{ gridColumn: 'span 2', padding: '10px 14px', background: 'var(--bg-tertiary)', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-sm)', fontSize: 13.5 }}>
                  <span style={{ color: 'var(--text-muted)' }}>Dự án đang mở: </span>
                  <strong style={{ color: 'var(--text-accent)' }}>
                    {projects.find(p => p.id === projectId)?.name || localStorage.getItem('activeProjectName') || '...'}
                  </strong>{' '}
                  <span style={{ fontFamily: 'monospace', color: 'var(--text-muted)' }}>({project || '...'})</span>
                </div>

                <div className="form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label className="form-label">Phân khu</label>
                    <button type="button" onClick={() => handleOpenManager('zone', 'Quản lý Phân khu')} style={{ background: 'none', border: 'none', color: 'var(--color-primary)', fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3, padding: '2px 6px' }}>⚙️ Quản lý</button>
                  </div>
                  <select className="form-select" value={zone} onChange={e => setZone(e.target.value)}>
                    <option value="">-- Chọn phân khu --</option>
                    {zonesList.map(z => <option key={z.code} value={z.code}>{z.code} - {z.name}</option>)}
                  </select>
                </div>

                <div className="form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label className="form-label">Bộ môn</label>
                    <button type="button" onClick={() => handleOpenManager('discipline', 'Quản lý Bộ môn')} style={{ background: 'none', border: 'none', color: 'var(--color-primary)', fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3, padding: '2px 6px' }}>⚙️ Quản lý</button>
                  </div>
                  <select className="form-select" value={discipline} onChange={e => {
                    const val = e.target.value
                    setDiscipline(val)
                    const mappedRole = DISCIPLINE_TO_ROLE[val]
                    if (mappedRole && rolesList.some(r => r.code === mappedRole)) {
                      setRole(mappedRole)
                    }
                  }}>
                    <option value="">-- Chọn bộ môn --</option>
                    {disciplinesList.map(d => <option key={d.code} value={d.code}>{d.code} - {d.name}</option>)}
                  </select>
                </div>

                <div className="form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label className="form-label">Tầng</label>
                    <button type="button" onClick={() => handleOpenManager('level', 'Quản lý Tầng')} style={{ background: 'none', border: 'none', color: 'var(--color-primary)', fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3, padding: '2px 6px' }}>⚙️ Quản lý</button>
                  </div>
                  <select className="form-select" value={level} onChange={e => setLevel(e.target.value)}>
                    <option value="">-- Chọn tầng --</option>
                    {levelsList.map(l => <option key={l.code} value={l.code}>{l.code} - {l.name}</option>)}
                  </select>
                </div>

                <div className="form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label className="form-label">Loại tài liệu</label>
                    <button type="button" onClick={() => handleOpenManager('doctype', 'Quản lý Loại tài liệu')} style={{ background: 'none', border: 'none', color: 'var(--color-primary)', fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3, padding: '2px 6px' }}>⚙️ Quản lý</button>
                  </div>
                  <select className="form-select" value={docType} onChange={e => setDocType(e.target.value)}>
                    <option value="">-- Chọn loại --</option>
                    {docTypesList.map(t => <option key={t.code} value={t.code}>{t.code} - {t.name}</option>)}
                  </select>
                </div>

                <div className="form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label className="form-label">Vai trò</label>
                    <button type="button" onClick={() => handleOpenManager('role', 'Quản lý Vai trò')} style={{ background: 'none', border: 'none', color: 'var(--color-primary)', fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3, padding: '2px 6px' }}>⚙️ Quản lý</button>
                  </div>
                  <select className="form-select" value={role} onChange={e => {
                    const val = e.target.value
                    setRole(val)
                    const mappedDiscipline = ROLE_TO_DISCIPLINE[val]
                    if (mappedDiscipline && disciplinesList.some(d => d.code === mappedDiscipline)) {
                      setDiscipline(mappedDiscipline)
                    }
                  }}>
                    <option value="">-- Chọn vai trò --</option>
                    {rolesList.map(r => <option key={r.code} value={r.code}>{r.code} - {r.name}</option>)}
                  </select>
                </div>
              </div>

              {/* Generated Name Preview */}
              <div style={{
                marginTop: 12, padding: 16,
                background: 'var(--bg-glass)', border: '1px solid var(--border-primary)',
                borderRadius: 'var(--radius-md)',
              }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 1 }}>
                  Tên file chuẩn ISO 19650
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, fontFamily: 'monospace', color: 'var(--text-accent)' }}>
                  {generatedName}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Upload success state */}
              {uploadResult === 'success' ? (
                <div style={{ textAlign: 'center', padding: 40 }}>
                  <div style={{
                    width: 64, height: 64, borderRadius: '50%', margin: '0 auto 16px',
                    background: 'rgba(16,185,129,0.15)', display: 'flex',
                    alignItems: 'center', justifyContent: 'center',
                  }}>
                    <Check size={32} style={{ color: '#10b981' }} />
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: '#10b981', marginBottom: 8 }}>
                    Upload thành công!
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    <strong>{generatedName}</strong> đã được lưu vào hệ thống CDE
                  </div>
                </div>
              ) : (
                <>
                  {/* File Upload */}
                  <div
                    onDragOver={e => { e.preventDefault(); setDragOver(true) }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                    style={{
                      border: `2px dashed ${dragOver ? 'var(--color-primary)' : 'var(--border-primary)'}`,
                      borderRadius: 'var(--radius-lg)',
                      padding: 40,
                      textAlign: 'center',
                      background: dragOver ? 'var(--color-primary-light)' : 'var(--bg-glass)',
                      transition: 'all var(--transition-fast)',
                      cursor: 'pointer',
                    }}
                    onClick={() => document.getElementById('file-input')?.click()}
                  >
                    <FileUp size={48} style={{ color: 'var(--text-muted)', marginBottom: 12 }} />
                    <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 4 }}>
                      {file ? file.name : 'Kéo thả file vào đây'}
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                      {file ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : 'Hoặc click để chọn tài liệu'}
                    </div>
                    <input id="file-input" type="file" style={{ display: 'none' }}
                      onChange={e => e.target.files && handleFileSelect(e.target.files[0])} />
                  </div>

                  {/* Name preview */}
                  <div style={{ marginTop: 16, padding: 12, background: 'var(--bg-glass)', borderRadius: 'var(--radius-sm)', fontSize: 13 }}>
                    <span style={{ color: 'var(--text-muted)' }}>Sẽ được lưu với tên: </span>
                    <span style={{ fontFamily: 'monospace', color: 'var(--text-accent)', fontWeight: 600 }}>{generatedName}</span>
                  </div>

                  {/* Upload error */}
                  {uploadResult === 'error' && (
                    <div style={{ marginTop: 12, padding: 12, background: 'rgba(239,68,68,0.1)', borderRadius: 'var(--radius-sm)', color: '#ef4444', fontSize: 13, fontWeight: 500 }}>
                      ❌ Lỗi upload. Vui lòng thử lại.
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {uploadResult !== 'success' && (
          <div style={{ padding: '16px 28px', borderTop: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between' }}>
            {step > 1 ? (
              <button className="btn btn-secondary" onClick={() => setStep(1)}>← Quay lại</button>
            ) : <div />}
            {step === 1 ? (
              <button className="btn btn-primary" disabled={!canProceed} onClick={() => setStep(2)}>
                Tiếp tục →
              </button>
            ) : (
              <button className="btn btn-primary" disabled={!file || uploading} onClick={handleUpload}>
                {uploading ? (
                  <><Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> Đang upload...</>
                ) : (
                  <><Upload size={16} /> Upload</>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

      {/* Metadata Manager Modal */}
      <MetadataManagerModal
        open={managerOpen}
        title={managerTitle}
        type={managerType}
        items={
          managerType === 'zone' ? zonesList :
          managerType === 'discipline' ? disciplinesList :
          managerType === 'level' ? levelsList :
          managerType === 'doctype' ? docTypesList :
          rolesList
        }
        onSave={handleSaveMetadata}
        onClose={() => setManagerOpen(false)}
      />
    </div>
  )
}

function MetadataManagerModal({
  open,
  title,
  type,
  items,
  onSave,
  onClose,
}: {
  open: boolean
  title: string
  type: 'zone' | 'discipline' | 'level' | 'doctype' | 'role'
  items: any[]
  onSave: (newItems: any[]) => void
  onClose: () => void
}) {
  const [localItems, setLocalItems] = useState<any[]>([])
  const [newCode, setNewCode] = useState('')
  const [newName, setNewName] = useState('')
  const [editIndex, setEditIndex] = useState<number | null>(null)
  const [editName, setEditName] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setLocalItems([...items])
      setNewCode('')
      setNewName('')
      setEditIndex(null)
      setEditName('')
      setError('')
    }
  }, [open, items])

  if (!open) return null

  // Predefined lists for selection validation
  const ALL_DISCIPLINES = [
    { code: 'ARC', name: 'Kiến trúc' },
    { code: 'STR', name: 'Kết cấu' },
    { code: 'MEP', name: 'Cơ điện' },
    { code: 'ELE', name: 'Điện' },
    { code: 'PLB', name: 'Cấp thoát nước' },
    { code: 'FPR', name: 'Phòng cháy' },
    { code: 'LDS', name: 'Cảnh quan' },
    { code: 'CIV', name: 'Hạ tầng' },
    { code: 'GEN', name: 'Tổng hợp' },
    { code: 'OTH', name: 'Khác' },
  ]

  const ALL_DOC_TYPES = [
    { code: 'MO', name: 'Mô hình 3D (.ifc)' },
    { code: 'DR', name: 'Bản vẽ 2D (.pdf)' },
    { code: 'RP', name: 'Báo cáo' },
    { code: 'SC', name: 'Bảng biểu' },
    { code: 'SP', name: 'Chỉ dẫn kỹ thuật' },
    { code: 'VS', name: 'Phối cảnh' },
    { code: 'CO', name: 'Thư từ trao đổi' },
  ]

  // Filter unused codes for select fields
  const getUnusedCodes = () => {
    if (type === 'discipline') {
      return ALL_DISCIPLINES.filter(d => !localItems.some(item => item.code === d.code))
    }
    if (type === 'doctype') {
      return ALL_DOC_TYPES.filter(t => !localItems.some(item => item.code === t.code))
    }
    return []
  }

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    const code = newCode.trim().toUpperCase()
    const name = newName.trim()

    if (!code || !name) {
      setError('Vui lòng điền đầy đủ Mã và Tên')
      return
    }

    // Check duplicates
    if (localItems.some(item => item.code === code)) {
      setError(`Mã "${code}" đã tồn tại`)
      return
    }

    // Validation
    if (type === 'zone') {
      if (!/^[A-Z0-9_]{2,10}$/.test(code)) {
        setError('Mã phân khu phải từ 2-10 ký tự chữ, số hoặc gạch dưới (không dấu, viết hoa)')
        return
      }
    } else if (type === 'level' || type === 'discipline' || type === 'doctype') {
      if (!/^[A-Z0-9_]{2,5}$/.test(code)) {
        setError('Mã phải từ 2-5 ký tự chữ, số hoặc gạch dưới (không dấu, viết hoa)')
        return
      }
    } else if (type === 'role') {
      if (!/^[A-Z0-9_]{1,5}$/.test(code)) {
        setError('Mã vai trò phải từ 1-5 ký tự chữ hoặc số (viết hoa)')
        return
      }
    }

    const newItems = [...localItems, { code, name }]
    setLocalItems(newItems)
    setNewCode('')
    setNewName('')
    onSave(newItems)
  }

  const handleDelete = (code: string) => {
    if (localItems.length <= 1) {
      setError('Danh sách phải có ít nhất 1 tùy chọn')
      return
    }
    const newItems = localItems.filter(item => item.code !== code)
    setLocalItems(newItems)
    onSave(newItems)
  }

  const handleStartEdit = (index: number, name: string) => {
    setEditIndex(index)
    setEditName(name)
  }

  const handleSaveEdit = (index: number) => {
    if (!editName.trim()) {
      setError('Tên không được để trống')
      return
    }
    const newItems = [...localItems]
    newItems[index] = { ...newItems[index], name: editName.trim() }
    setLocalItems(newItems)
    setEditIndex(null)
    onSave(newItems)
  }

  const unusedCodes = getUnusedCodes()

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 110,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
    }} onClick={onClose}>
      <div style={{
        width: 440, maxHeight: '80vh', overflow: 'hidden',
        background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)',
        borderRadius: 'var(--radius-xl)', boxShadow: 'var(--shadow-lg)',
        display: 'flex', flexDirection: 'column'
      }} onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{title}</h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><X size={16} /></button>
        </div>

        {/* List of items */}
        <div style={{ padding: 20, overflowY: 'auto', flex: 1 }}>
          {error && (
            <div style={{ padding: '8px 12px', background: 'rgba(220,38,38,0.08)', border: '1px solid rgba(220,38,38,0.25)', borderRadius: 'var(--radius-sm)', color: 'var(--color-danger)', fontSize: 12.5, marginBottom: 14 }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
            {localItems.map((item, index) => (
              <div key={item.code} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '10px 12px', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-primary)'
              }}>
                {editIndex === index ? (
                  <div style={{ display: 'flex', gap: 8, width: '100%' }}>
                    <div style={{ fontSize: 13, fontFamily: 'monospace', fontWeight: 700, alignSelf: 'center', minWidth: 60 }}>
                      {item.code}
                    </div>
                    <input className="form-input" style={{ flex: 1, padding: '4px 8px', fontSize: 13 }}
                      value={editName} onChange={e => setEditName(e.target.value)} autoFocus />
                    <button className="btn btn-primary btn-sm" style={{ padding: '4px 8px' }} onClick={() => handleSaveEdit(index)}>
                      <Check size={14} />
                    </button>
                    <button className="btn btn-secondary btn-sm" style={{ padding: '4px 8px' }} onClick={() => setEditIndex(null)}>
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    <div style={{ display: 'flex', gap: 10, minWidth: 0 }}>
                      <span style={{ fontSize: 13, fontFamily: 'monospace', fontWeight: 700, color: 'var(--text-accent)' }}>{item.code}</span>
                      <span style={{ fontSize: 13, color: 'var(--text-secondary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{item.name}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="btn btn-ghost btn-sm" style={{ padding: '4px' }} title="Sửa tên" onClick={() => handleStartEdit(index, item.name)}>
                        <Edit2 size={13} style={{ color: 'var(--color-primary)' }} />
                      </button>
                      <button className="btn btn-ghost btn-sm" style={{ padding: '4px' }} title="Xóa" onClick={() => handleDelete(item.code)}>
                        <Trash2 size={13} style={{ color: 'var(--color-danger)' }} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>

          {/* Add Form */}
          <form onSubmit={handleAdd} style={{ borderTop: '1px solid var(--border-primary)', paddingTop: 16 }}>
            <h4 style={{ margin: '0 0 12px 0', fontSize: 13.5, fontWeight: 600 }}>Thêm mới</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: 10, marginBottom: 12 }}>
              <div>
                <label className="form-label" style={{ fontSize: 11 }}>Mã (Code)</label>
                <input className="form-input" style={{ padding: '6px 8px', fontSize: 12.5, textTransform: 'uppercase' }}
                  placeholder={
                    type === 'level' ? 'VD: L20' :
                    type === 'discipline' ? 'VD: CIV' :
                    type === 'doctype' ? 'VD: DR' :
                    'Mã...'
                  }
                  value={newCode} onChange={e => setNewCode(e.target.value)} />
              </div>
              <div>
                <label className="form-label" style={{ fontSize: 11 }}>Tên hiển thị (Name)</label>
                <input className="form-input" style={{ padding: '6px 8px', fontSize: 12.5 }}
                  placeholder="Tên..."
                  value={newName} onChange={e => setNewName(e.target.value)} />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', fontSize: 13, padding: '8px' }}>
              <Plus size={14} style={{ marginRight: 4 }} /> Thêm vào danh sách
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
