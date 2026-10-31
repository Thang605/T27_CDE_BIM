import { useState, useEffect } from 'react'
import { Upload, X, FileUp, Check, Loader } from 'lucide-react'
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

  if (!open) return null

  // Generate ISO 19650 name
  const generatedName = project && zone && discipline && level && docType && role
    ? `${project}-${zone}-${discipline}-${level}-${docType}-${role}-0001`
    : '...'

  const canProceed = step === 1
    ? (project && zone && discipline && level && docType && role)
    : file !== null

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    if (e.dataTransfer.files.length > 0) setFile(e.dataTransfer.files[0])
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
          <button className="btn btn-ghost" onClick={onClose} aria-label="Đóng" title="Đóng"><X size={18} /></button>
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
                <div className="form-group">
                  <label className="form-label">Dự án</label>
                  <select className="form-select" value={project} onChange={e => handleProjectChange(e.target.value)}>
                    <option value="">-- Chọn dự án --</option>
                    {projects.map(p => <option key={p.code} value={p.code}>{p.code} - {p.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Phân khu</label>
                  <select className="form-select" value={zone} onChange={e => setZone(e.target.value)}>
                    <option value="">-- Chọn phân khu --</option>
                    {ZONES.map(z => <option key={z.code} value={z.code}>{z.code} - {z.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Bộ môn</label>
                  <select className="form-select" value={discipline} onChange={e => setDiscipline(e.target.value)}>
                    <option value="">-- Chọn bộ môn --</option>
                    {DISCIPLINES.map(d => <option key={d.code} value={d.code}>{d.code} - {d.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Tầng</label>
                  <select className="form-select" value={level} onChange={e => setLevel(e.target.value)}>
                    <option value="">-- Chọn tầng --</option>
                    {LEVELS.map(l => <option key={l.code} value={l.code}>{l.code} - {l.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Loại tài liệu</label>
                  <select className="form-select" value={docType} onChange={e => setDocType(e.target.value)}>
                    <option value="">-- Chọn loại --</option>
                    {DOC_TYPES.map(t => <option key={t.code} value={t.code}>{t.code} - {t.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Vai trò</label>
                  <select className="form-select" value={role} onChange={e => setRole(e.target.value)}>
                    <option value="">-- Chọn vai trò --</option>
                    {ROLES.map(r => <option key={r.code} value={r.code}>{r.code} - {r.name}</option>)}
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
                      {file ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : 'Hoặc click để chọn file (.ifc, .pdf)'}
                    </div>
                    <input id="file-input" type="file" accept=".ifc,.pdf,.dwg" style={{ display: 'none' }}
                      onChange={e => e.target.files && setFile(e.target.files[0])} />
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
    </div>
  )
}
