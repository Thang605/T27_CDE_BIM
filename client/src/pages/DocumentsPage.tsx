import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Upload, Search, Filter, Download, CheckCircle, XCircle, Eye, RefreshCw, Database, HardDrive, Box, X, Clock, FileText, GitBranch, Zap, FolderOpen, Archive, Send, Trash2, List, Folder, ChevronRight, ChevronDown, File, FileUp, FolderPlus, DownloadCloud, UploadCloud, Loader, Edit2, FolderInput } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import UploadDialog from '../components/UploadDialog'
import Footer from '../components/Footer'
import FolderUploadDialog from '../components/FolderUploadDialog'
import FolderDialog from '../components/FolderDialog'
import { documentsApi, projectsApi, companiesApi, foldersApi } from '../services/api'

const MOCK_DOCS = [
  { id: '1', nameCode: 'PRJ01-ZN01-ARC-L01-MO-A-0001', discipline: 'ARC', revision: 'P01.03', status: 'APPROVED', fileName: 'KienTruc_Tang1.ifc', uploader: { name: 'Nguyễn Văn A', company: { name: 'Đơn vị Thiết kế' } }, updatedAt: '2026-05-08', fileSize: 131072000 },
  { id: '2', nameCode: 'PRJ01-ZN01-STR-L01-MO-S-0001', discipline: 'STR', revision: 'P01.02', status: 'PENDING', fileName: 'KetCau_Tang1.ifc', uploader: { name: 'Trần Thị B', company: { name: 'Đơn vị Tư vấn Giám sát' } }, updatedAt: '2026-05-08', fileSize: 93323264 },
  { id: '3', nameCode: 'PRJ01-ZN01-MEP-L01-MO-M-0001', discipline: 'MEP', revision: 'P01.01', status: 'WIP', fileName: 'MEP_Tang1.ifc', uploader: { name: 'Lê Văn C', company: { name: 'Đà Lạt Group' } }, updatedAt: '2026-05-07', fileSize: 220200960 },
  { id: '4', nameCode: 'PRJ01-ZN01-ARC-L02-DR-A-0001', discipline: 'ARC', revision: 'P01.05', status: 'PUBLISHED', fileName: 'MatBang_Tang2.pdf', uploader: { name: 'Nguyễn Văn A', company: { name: 'Đơn vị Thiết kế' } }, updatedAt: '2026-05-06', fileSize: 15728640 },
]

function formatSize(bytes: number): string {
  if (bytes > 1e9) return `${(bytes / 1e9).toFixed(1)} GB`
  if (bytes > 1e6) return `${(bytes / 1e6).toFixed(0)} MB`
  return `${(bytes / 1e3).toFixed(0)} KB`
}

const STATUS_MAP: Record<string, { label: string; class: string }> = {
  WIP: { label: 'Đang làm', class: 'badge-wip' },
  PENDING: { label: 'Chờ duyệt', class: 'badge-pending' },
  APPROVED: { label: 'Đã duyệt', class: 'badge-approved' },
  PUBLISHED: { label: 'Xuất bản', class: 'badge-published' },
  REJECTED: { label: 'Từ chối', class: 'badge-rejected' },
  ARCHIVED: { label: 'Lưu trữ', class: 'badge-archived' },
}

const DISCIPLINE_COLORS: Record<string, string> = {
  ARC: '#3b82f6', STR: '#10b981', MEP: '#f59e0b', ELE: '#8b5cf6',
}

// ISO 19650-2 suitability codes (mirror of server-side naming.service)
const SUITABILITY_MAP: Record<string, string> = {
  S0: 'S0 — Khởi tạo (WIP)',
  S1: 'S1 — Phối hợp (coordination)',
  S2: 'S2 — Tham khảo thông tin',
  S3: 'S3 — Soát xét & góp ý',
  S4: 'S4 — Phê duyệt giai đoạn',
  S5: 'S5 — CĐT chấp thuận PIM',
  A1: 'A1 — Thi công (GĐ1)',
  A2: 'A2 — Thi công (GĐ2)',
  A3: 'A3 — Thi công (GĐ3)',
  A4: 'A4 — Thi công (GĐ4)',
  A5: 'A5 — Thi công (GĐ5)',
  A6: 'A6 — Thi công (GĐ6)',
  CR: 'CR — Hoàn công (as-built)',
}

const SUITABILITY_BY_STATUS: Record<string, string[]> = {
  WIP: ['S0'],
  REJECTED: ['S0'],
  PENDING: ['S3'],
  APPROVED: ['S1', 'S2', 'S3', 'S4', 'S5'],
  PUBLISHED: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'CR'],
  ARCHIVED: [],
}

interface TreeNode {
  name: string
  isFolder: boolean
  path: string
  children: TreeNode[]
  document?: any
}

const FRIENDLY_DISCIPLINES: Record<string, string> = {
  ARC: 'Kiến trúc (ARC)',
  STR: 'Kết cấu (STR)',
  MEP: 'Cơ điện (MEP)',
  ELE: 'Điện (ELE)',
  PLB: 'Cấp thoát nước (PLB)',
  FPR: 'Phòng cháy (FPR)',
  CIV: 'Hạ tầng (CIV)',
  LDS: 'Cảnh quan (LDS)',
  GEN: 'Chung (GEN)',
  OTH: 'Khác (OTH)',
}

const FRIENDLY_ZONES: Record<string, string> = {
  ZN01: 'Phân khu A (ZN01)',
  ZN02: 'Phân khu B (ZN02)',
  ZN03: 'Hạ tầng chung (ZN03)',
}

export default function DocumentsPage() {
  const [search, setSearch] = useState('')
  const [filterDiscipline, setFilterDiscipline] = useState('')
  const [filterCompany, setFilterCompany] = useState('')
  const [filterAuthor, setFilterAuthor] = useState('')
  const [filterFormat, setFilterFormat] = useState('')
  const [showUpload, setShowUpload] = useState(false)
  const [showFolderUpload, setShowFolderUpload] = useState(false)
  const [docs, setDocs] = useState<any[]>(MOCK_DOCS)
  const [folders, setFolders] = useState<any[]>([])
  const [isLive, setIsLive] = useState(false)
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null)
  const [selectedDoc, setSelectedDoc] = useState<any | null>(null)
  const [activeTab, setActiveTab] = useState<'WIP' | 'Shared' | 'Published' | 'Archived' | 'Holding'>('WIP')
  const [renameInput, setRenameInput] = useState('')
  const navigate = useNavigate()

  const [viewMode, setViewMode] = useState<'table' | 'folder'>('folder')
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set())
  const [showFolderDialog, setShowFolderDialog] = useState(false)
  const [editingFolder, setEditingFolder] = useState<any>(null)
  const [parentFolderForCreate, setParentFolderForCreate] = useState<any>(null)
  const [movingDocument, setMovingDocument] = useState<any>(null)
  const [uploadFolderId, setUploadFolderId] = useState<string | undefined>()
  const [isImporting, setIsImporting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const toggleFolder = (path: string) => {
    setExpandedPaths(prev => {
      const next = new Set(prev)
      if (next.has(path)) {
        next.delete(path)
      } else {
        next.add(path)
      }
      return next
    })
  }

  // Dynamic filter options derived from current documents list
  const uniqueCompanies = useMemo(() => {
    const set = new Set<string>()
    docs.forEach(d => {
      const compName = d.uploader?.company?.name || 'Không có đơn vị'
      set.add(compName)
    })
    return Array.from(set).sort()
  }, [docs])

  const uniqueAuthors = useMemo(() => {
    const set = new Set<string>()
    docs.forEach(d => {
      const name = d.uploader?.name || d.uploader || 'Chưa xác định'
      set.add(name)
    })
    return Array.from(set).sort()
  }, [docs])

  const uniqueFormats = useMemo(() => {
    const set = new Set<string>()
    docs.forEach(d => {
      if (d.fileName) {
        const parts = d.fileName.split('.')
        if (parts.length > 1) {
          set.add(parts[parts.length - 1].toUpperCase())
        }
      }
    })
    return Array.from(set).sort()
  }, [docs])

  const sortedFoldersWithPaths = useMemo(() => {
    const folderMap = new Map<string, any>();
    folders.forEach(f => folderMap.set(f.id, f));

    const getPath = (folderId: string): string => {
      const f = folderMap.get(folderId);
      if (!f) return '';
      const parentPath = f.parentId ? getPath(f.parentId) : '';
      const prefix = f.prefixCode ? `[${f.prefixCode}] ` : '';
      const currentName = `${prefix}${f.name}`;
      return parentPath ? `${parentPath} / ${currentName}` : currentName;
    };

    return folders.map(f => ({
      ...f,
      fullPath: getPath(f.id)
    })).sort((a, b) => a.fullPath.localeCompare(b.fullPath));
  }, [folders])

  const hasActiveFilters = !!(search || filterDiscipline || filterCompany || filterAuthor || filterFormat)

  const clearFilters = () => {
    setSearch('')
    setFilterDiscipline('')
    setFilterCompany('')
    setFilterAuthor('')
    setFilterFormat('')
  }

  const user = JSON.parse(localStorage.getItem('user') || '{"name":"Demo User","role":"BIM_MANAGER"}')
  const userRole = user.role

  const [projectCompanies, setProjectCompanies] = useState<any[]>([])
  const [approvalRules, setApprovalRules] = useState<any[]>([])

  const fetchProjectMetadata = useCallback(() => {
    const activeProjectId = localStorage.getItem('activeProjectId')
    if (!activeProjectId) return
    projectsApi.getCompanies(activeProjectId).then(data => {
      setProjectCompanies(data)
    }).catch(err => console.warn('Failed to fetch project companies:', err))

    projectsApi.listApprovalRules(activeProjectId).then(data => {
      setApprovalRules(data)
    }).catch(err => console.warn('Failed to fetch approval rules:', err))
  }, [])

  useEffect(() => {
    fetchProjectMetadata()
  }, [fetchProjectMetadata])

  const isOwnerCompany = useMemo(() => {
    if (!user.companyId || projectCompanies.length === 0) {
      if (user.email && (user.email.includes('sunrise') || user.email === 'owner@sunrise.vn' || user.email === 'pm@sunrise.vn')) {
        return true
      }
      return false
    }
    const pc = projectCompanies.find((c: any) => c.companyId === user.companyId)
    return pc?.role === 'OWNER'
  }, [user.companyId, user.email, projectCompanies])

  const canApproveDoc = (doc: any) => {
    if (!doc) return false
    if (userRole === 'ADMIN') return true
    
    const rule = approvalRules.find((r: any) => r.discipline === doc.discipline)
    if (!rule) {
      return ['ADMIN', 'BIM_MANAGER'].includes(userRole)
    }
    
    if (rule.userId) {
      return user.id === rule.userId
    }
    
    if (rule.role) {
      return userRole === rule.role
    }
    
    return false
  }

  const canPublishDoc = (doc: any) => {
    if (!doc || doc.status !== 'APPROVED') return false
    return isOwnerCompany && ['ADMIN', 'BIM_MANAGER', 'VIEWER'].includes(userRole)
  }

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  const fetchDocs = useCallback(() => {
    const token = localStorage.getItem('accessToken')
    if (!token) return

    const activeProjectId = localStorage.getItem('activeProjectId') || undefined
    documentsApi.list({ projectId: activeProjectId }).then(data => {
      if (data.documents) {
        setDocs(data.documents)
        setIsLive(true)
      }
    }).catch(() => { /* fallback to mock */ })

    if (activeProjectId) {
      foldersApi.list(activeProjectId).then(data => {
        setFolders(data)
      }).catch(err => console.warn('Failed to fetch folders:', err))
    }
  }, [])

  useEffect(() => { fetchDocs() }, [fetchDocs])

  const handleRequestReview = async (docId: string, nameCode: string) => {
    try {
      await documentsApi.updateStatus(docId, 'PENDING')
      showToast(`📤 Đã gửi yêu cầu duyệt: ${nameCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  const handleApprove = async (docId: string, nameCode: string) => {
    const code = prompt(
      "Chọn mã mục đích chia sẻ (Suitability Code) - Bắt buộc:\n" +
      "S1: Phối hợp (coordination)\n" +
      "S2: Tham khảo thông tin\n" +
      "S3: Soát xét & góp ý\n" +
      "S4: Phê duyệt giai đoạn\n" +
      "S5: CĐT chấp thuận PIM",
      "S1"
    );
    if (!code) return;
    const cleanCode = code.trim().toUpperCase();
    if (!['S1', 'S2', 'S3', 'S4', 'S5'].includes(cleanCode)) {
      showToast('Mã suitability không hợp lệ cho trạng thái APPROVED (Shared)', 'error');
      return;
    }

    try {
      await documentsApi.updateStatus(docId, 'APPROVED', undefined, cleanCode)
      showToast(`✅ Đã duyệt: ${nameCode} với mã ${cleanCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  const handleReject = async (docId: string, nameCode: string) => {
    const reason = prompt('Lý do từ chối:')
    if (!reason) return
    try {
      await documentsApi.updateStatus(docId, 'REJECTED', reason)
      showToast(`❌ Đã từ chối: ${nameCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  const handlePublish = async (docId: string, nameCode: string) => {
    const code = prompt(
      "Chọn mã mục đích xuất bản (Suitability Code) - Bắt buộc:\n" +
      "A1: Thi công (GĐ1)\n" +
      "A2: Thi công (GĐ2)\n" +
      "A3: Thi công (GĐ3)\n" +
      "A4: Thi công (GĐ4)\n" +
      "A5: Thi công (GĐ5)\n" +
      "A6: Thi công (GĐ6)\n" +
      "CR: Hoàn công (as-built)",
      "A1"
    );
    if (!code) return;
    const cleanCode = code.trim().toUpperCase();
    if (!['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'CR'].includes(cleanCode)) {
      showToast('Mã suitability không hợp lệ cho trạng thái PUBLISHED', 'error');
      return;
    }

    try {
      await documentsApi.updateStatus(docId, 'PUBLISHED', undefined, cleanCode)
      showToast(`📤 Đã xuất bản: ${nameCode} với mã ${cleanCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  const handleArchive = async (docId: string, nameCode: string) => {
    try {
      await documentsApi.updateStatus(docId, 'ARCHIVED')
      showToast(`📦 Đã lưu trữ: ${nameCode}`)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  const handleSuitabilityChange = async (docId: string, code: string) => {
    try {
      await documentsApi.setSuitability(docId, code)
      showToast(`🏷️ Suitability → ${code}`)
      setSelectedDoc((prev: any) => prev && prev.id === docId ? { ...prev, suitabilityCode: code } : prev)
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  const handleRename = async (docId: string) => {
    try {
      const updated = await documentsApi.rename(docId, renameInput)
      showToast(`✅ Đã chuẩn hóa tên: ${updated.nameCode}`)
      setSelectedDoc(null)
      setRenameInput('')
      fetchDocs()
    } catch (err: any) {
      showToast(err.message, 'error')
    }
  }

  const handleDownload = async (docId: string, fileName: string) => {
    try {
      const token = localStorage.getItem('accessToken');
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/documents/${docId}/file`, { headers });
      if (!res.ok) throw new Error('Không thể tải file');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showToast(`📥 Đang tải xuống file: ${fileName}`);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleViewPdf = async (docId: string, fileName: string) => {
    try {
      showToast(`📄 Đang mở bản vẽ: ${fileName}`);
      const newWindow = window.open('', '_blank');
      if (newWindow) {
        newWindow.document.write('<div style="font-family:sans-serif;padding:20px;text-align:center;">Đang tải bản vẽ...</div>');
      } else {
        throw new Error('Trình duyệt đã chặn popup. Vui lòng cho phép popup để xem bản vẽ.');
      }

      const token = localStorage.getItem('accessToken');
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/documents/${docId}/file`, { headers });
      if (!res.ok) throw new Error('Không thể mở bản vẽ');
      const blob = await res.blob();
      const pdfBlob = new Blob([blob], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(pdfBlob);
      newWindow.location.href = url;
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (docId: string, nameCode: string) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa tài liệu ${nameCode}?`)) return;
    try {
      await documentsApi.delete(docId);
      showToast(`🗑️ Đã xóa tài liệu: ${nameCode}`);
      setSelectedDoc(null);
      fetchDocs();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const isHolding = (d: any) => d.namingCompliant === false

  const filtered = docs.filter(d => {
    let matchTab = false
    if (activeTab === 'Holding') {
      matchTab = isHolding(d)
    } else if (isHolding(d)) {
      matchTab = false // non-compliant files live only in the holding tab
    } else if (activeTab === 'WIP') {
      matchTab = ['WIP', 'PENDING', 'REJECTED'].includes(d.status)
    } else if (activeTab === 'Shared') {
      matchTab = d.status === 'APPROVED'
    } else if (activeTab === 'Published') {
      matchTab = d.status === 'PUBLISHED'
    } else if (activeTab === 'Archived') {
      matchTab = d.status === 'ARCHIVED'
    }

    const matchSearch = !search || d.nameCode.toLowerCase().includes(search.toLowerCase()) || d.fileName.toLowerCase().includes(search.toLowerCase())
    const matchDisc = !filterDiscipline || d.discipline === filterDiscipline
    const matchComp = !filterCompany || (d.uploader?.company?.name || 'Không có đơn vị') === filterCompany
    const matchAuth = !filterAuthor || (d.uploader?.name || d.uploader || 'Chưa xác định') === filterAuthor
    
    let docFormat = ''
    if (d.fileName) {
      const parts = d.fileName.split('.')
      if (parts.length > 1) {
        docFormat = parts[parts.length - 1].toUpperCase()
      }
    }
    const matchFormat = !filterFormat || docFormat === filterFormat

    return matchTab && matchSearch && matchDisc && matchComp && matchAuth && matchFormat
  })

  const buildFolderTree = useCallback((documents: any[], foldersList: any[]): TreeNode => {
    const root: TreeNode = { name: 'Root', isFolder: true, path: '', children: [] }

    // Map folders to TreeNodes
    const folderNodes = new Map<string, TreeNode>()
    foldersList.forEach(f => {
      folderNodes.set(f.id, {
        name: f.name,
        isFolder: true,
        path: f.id, // using id as path for internal tracking
        children: [],
        document: f // attach folder data to the node for editing
      })
    })

    // Construct folder hierarchy
    foldersList.forEach(f => {
      const node = folderNodes.get(f.id)
      if (!node) return
      if (f.parentId) {
        const parentNode = folderNodes.get(f.parentId)
        if (parentNode) {
          parentNode.children.push(node)
        } else {
          root.children.push(node)
        }
      } else {
        root.children.push(node)
      }
    })

    // Distribute documents
    documents.forEach(doc => {
      const docNode: TreeNode = {
        name: doc.fileName || doc.nameCode || 'Chưa đặt tên',
        isFolder: false,
        path: doc.id,
        children: [],
        document: doc
      }

      if (doc.folderId) {
        const folderNode = folderNodes.get(doc.folderId)
        if (folderNode) {
          folderNode.children.push(docNode)
        } else {
          root.children.push(docNode)
        }
      } else {
        root.children.push(docNode)
      }
    })

    const sortTree = (node: TreeNode) => {
      node.children.sort((a, b) => {
        if (a.isFolder && !b.isFolder) return -1
        if (!a.isFolder && b.isFolder) return 1
        return a.name.localeCompare(b.name)
      })
      node.children.forEach(c => {
        if (c.isFolder) sortTree(c)
      })
    }
    sortTree(root)

    return root
  }, [])

  const treeRoot = useMemo(() => {
    return buildFolderTree(filtered, folders)
  }, [filtered, folders, buildFolderTree])

  const handleExportTemplate = useCallback(() => {
    // Build tree without documents, just folder metadata
    const buildExportTree = (parentId: string | null): any[] => {
      return folders
        .filter(f => f.parentId === parentId)
        .map(f => ({
          label: f.name,
          prefixCode: f.prefixCode,
          children: buildExportTree(f.id)
        }))
    }
    
    const treeData = buildExportTree(null)
    const blob = new Blob([JSON.stringify(treeData, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Project-Folder-Template-${Date.now()}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, [folders])

  const handleImportTemplate = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsImporting(true)
    try {
      const text = await file.text()
      const treeData = JSON.parse(text)
      const projectId = localStorage.getItem('activeProjectId')
      if (!projectId) throw new Error('Không tìm thấy projectId')
      
      await foldersApi.importTemplate({ projectId, treeData })
      showToast('Nhập cấu trúc thư mục thành công', 'success')
      fetchDocs() // Reload folders
    } catch (err: any) {
      console.error(err)
      showToast(err.message || 'Lỗi khi nhập cấu trúc thư mục', 'error')
    } finally {
      setIsImporting(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }, [fetchDocs])

  useEffect(() => {
    if (viewMode === 'folder' && expandedPaths.size === 0 && filtered.length > 0) {
      const topLevelPaths = treeRoot.children.filter(c => c.isFolder).map(c => c.path)
      if (topLevelPaths.length > 0) {
        setExpandedPaths(new Set(topLevelPaths))
      }
    }
  }, [viewMode, filtered, treeRoot, expandedPaths.size])

  const renderTreeNode = (node: TreeNode, depth: number = 0): React.ReactNode => {
    const isExpanded = expandedPaths.has(node.path)

    if (node.isFolder) {
      return (
        <div key={node.path || node.name}>
          <div
            onClick={() => toggleFolder(node.path)}
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '10px 16px',
              paddingLeft: depth * 24 + 16,
              borderBottom: '1px solid var(--border-primary)',
              cursor: 'pointer',
              background: 'var(--bg-glass)',
              transition: 'background 0.2s',
            }}
            className="folder-tree-row"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-accent)', fontWeight: 600, fontSize: 13.5 }}>
              {isExpanded ? <ChevronDown size={14} style={{ color: 'var(--text-muted)' }} /> : <ChevronRight size={14} style={{ color: 'var(--text-muted)' }} />}
              <Folder size={16} style={{ color: 'var(--color-primary)', fill: 'var(--color-primary)', fillOpacity: 0.2 }} />
              <span>{node.name}</span>
            </div>
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                ({node.children.length} mục)
              </span>
              {node.document && (
                <div style={{ display: 'flex', gap: 4 }} className="folder-actions" onClick={e => e.stopPropagation()}>
                  <button
                    className="btn btn-ghost btn-sm"
                    style={{ padding: 4 }}
                    onClick={() => {
                      setUploadFolderId(node.document.id)
                      setShowUpload(true)
                    }}
                    title="Upload vào thư mục này"
                  >
                    <FileUp size={14} style={{ color: 'var(--text-accent)' }} />
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    style={{ padding: 4 }}
                    onClick={() => {
                      setEditingFolder(null)
                      setParentFolderForCreate(node.document)
                      setShowFolderDialog(true)
                    }}
                    title="Tạo thư mục con"
                  >
                    <FolderPlus size={14} style={{ color: 'var(--text-primary)' }} />
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    style={{ padding: 4 }}
                    onClick={() => {
                      setParentFolderForCreate(null)
                      setEditingFolder(node.document)
                      setShowFolderDialog(true)
                    }}
                    title="Sửa thư mục"
                  >
                    <Edit2 size={14} style={{ color: 'var(--text-muted)' }} />
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    style={{ padding: 4 }}
                    onClick={async () => {
                      if (!window.confirm(`Bạn có chắc muốn xoá thư mục ${node.name}?`)) return
                      try {
                        await foldersApi.delete(node.document.id)
                        fetchDocs()
                      } catch (err: any) {
                        showToast(err.message, 'error')
                      }
                    }}
                    title="Xoá thư mục"
                  >
                    <Trash2 size={14} style={{ color: 'var(--color-danger)' }} />
                  </button>
                </div>
              )}
            </div>
          </div>
          {isExpanded && node.children.map(child => renderTreeNode(child, depth + 1))}
        </div>
      )
    }

    const doc = node.document
    return (
      <div
        key={doc.id}
        style={{
          display: 'grid',
          gridTemplateColumns: '2fr 1fr 100px 150px 240px',
          alignItems: 'center',
          padding: '10px 16px',
          paddingLeft: depth * 24 + 16,
          borderBottom: '1px solid var(--border-primary)',
          fontSize: 13,
          background: 'transparent',
          transition: 'background 0.2s',
        }}
        className="file-tree-row"
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <File size={16} style={{ color: doc.fileName?.toLowerCase().endsWith('.ifc') ? 'var(--color-success)' : 'var(--text-muted)', flexShrink: 0 }} />
          <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <span style={{ fontWeight: 600, color: 'var(--text-accent)' }}>{doc.fileName || doc.nameCode}</span>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'monospace', marginTop: 2 }}>{doc.nameCode}</div>
          </div>
        </div>

        <div style={{ fontSize: 12.5 }}>
          <span style={{ fontWeight: 500 }}>{typeof doc.uploader === 'string' ? doc.uploader : doc.uploader?.name}</span>
          {doc.uploader?.company?.name && (
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
              🏢 {doc.uploader.company.name}
            </div>
          )}
        </div>

        <div style={{ color: 'var(--text-secondary)' }}>
          {doc.fileSize ? formatSize(doc.fileSize) : ''}
        </div>

        <div style={{ color: 'var(--text-secondary)' }}>
          {doc.updatedAt ? new Date(doc.updatedAt).toLocaleString('vi-VN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
          <button className="btn btn-ghost btn-sm" title="Xem" onClick={() => { setSelectedDoc(doc); setRenameInput(doc.nameCode || '') }}><Eye size={14} /></button>
          {doc.fileName?.toLowerCase().endsWith('.ifc') && (
            doc.isFragReady ? (
              <button className="btn btn-ghost btn-sm" title="Xem 3D (Fragment sẵn sàng)" style={{ color: 'var(--color-success)' }}
                onClick={() => navigate(`/viewer?model=${encodeURIComponent(doc.nameCode)}`)}>
                <Zap size={14} />
              </button>
            ) : (
              <button className="btn btn-ghost btn-sm" title="Xem 3D (Load IFC trực tiếp)" style={{ color: 'var(--color-primary)' }}
                onClick={() => navigate(`/viewer?doc=${doc.id}&name=${encodeURIComponent(doc.nameCode)}`)}>
                <Box size={14} />
              </button>
            )
          )}
          <button className="btn btn-ghost btn-sm" title="Di chuyển vào thư mục" style={{ color: 'var(--text-primary)' }} onClick={() => setMovingDocument(doc)}>
            <FolderInput size={14} />
          </button>
          <button className="btn btn-ghost btn-sm" title="Download" onClick={() => handleDownload(doc.id, doc.fileName || doc.nameCode)}><Download size={14} /></button>
          {['ADMIN', 'BIM_MANAGER'].includes(userRole) && (
            <button className="btn btn-ghost btn-sm" title="Xóa" style={{ color: 'var(--color-danger)' }}
              onClick={() => handleDelete(doc.id, doc.nameCode)}>
              <Trash2 size={14} />
            </button>
          )}
          {['ENGINEER', 'ADMIN', 'BIM_MANAGER'].includes(userRole) && !isHolding(doc) && ['WIP', 'REJECTED'].includes(doc.status) && (
            <button className="btn btn-ghost btn-sm" title="Gửi duyệt" style={{ color: 'var(--color-primary)' }}
              onClick={() => handleRequestReview(doc.id, doc.nameCode)}>
              <Send size={14} />
            </button>
          )}
          {canApproveDoc(doc) && doc.status === 'PENDING' && (
            <>
              <button className="btn btn-ghost btn-sm" title="Duyệt" style={{ color: 'var(--color-success)' }}
                onClick={() => handleApprove(doc.id, doc.nameCode)}>
                <CheckCircle size={14} />
              </button>
              <button className="btn btn-ghost btn-sm" title="Từ chối" style={{ color: 'var(--color-danger)' }}
                onClick={() => handleReject(doc.id, doc.nameCode)}>
                <XCircle size={14} />
              </button>
            </>
          )}
          {canPublishDoc(doc) && (
            <button className="btn btn-ghost btn-sm" title="Xuất bản" style={{ color: 'var(--color-primary)' }}
              onClick={() => handlePublish(doc.id, doc.nameCode)}>
              <Send size={14} />
            </button>
          )}
          {['ADMIN', 'BIM_MANAGER'].includes(userRole) && ['APPROVED', 'PUBLISHED'].includes(doc.status) && (
            <button className="btn btn-ghost btn-sm" title="Lưu trữ" style={{ color: 'var(--status-archived)' }}
              onClick={() => handleArchive(doc.id, doc.nameCode)}>
              <Archive size={14} />
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title">
          Quản lý Tài liệu
          {isLive && (
            <span style={{ fontSize: 11, color: 'var(--color-success)', marginLeft: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Database size={12} /> LIVE ({docs.length})
            </span>
          )}
          {!isLive && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <HardDrive size={12} /> Demo
            </span>
          )}
        </h1>
        <div className="topbar-actions">
          <button className="btn btn-secondary btn-sm" onClick={fetchDocs} title="Làm mới">
            <RefreshCw size={14} />
          </button>
        </div>
      </header>
      <div className="page-content animate-fadeIn">
        {/* Folder-like Tabs */}
        <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border-primary)', marginBottom: 20 }}>
          {[
            { id: 'WIP', label: 'WIP (Đang làm)', count: docs.filter(d => !isHolding(d) && ['WIP', 'PENDING', 'REJECTED'].includes(d.status)).length, color: '#f59e0b', icon: '🔨' },
            { id: 'Shared', label: 'Shared (Đã duyệt)', count: docs.filter(d => !isHolding(d) && d.status === 'APPROVED').length, color: '#10b981', icon: '✅' },
            { id: 'Published', label: 'Published (Xuất bản)', count: docs.filter(d => !isHolding(d) && d.status === 'PUBLISHED').length, color: '#3b82f6', icon: '📤' },
            { id: 'Archived', label: 'Archived (Lưu trữ)', count: docs.filter(d => !isHolding(d) && d.status === 'ARCHIVED').length, color: '#a855f7', icon: '📁' },
            { id: 'Holding', label: 'Holding (Chờ chuẩn hóa)', count: docs.filter(isHolding).length, color: '#ef4444', icon: '⏳' },
          ].filter(tab => tab.id !== 'Holding' || tab.count > 0).map(tab => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '12px 20px',
                  background: isActive ? 'var(--bg-secondary)' : 'transparent',
                  border: '1px solid ' + (isActive ? 'var(--border-primary)' : 'transparent'),
                  borderBottom: isActive ? '1px solid var(--bg-secondary)' : '1px solid var(--border-primary)',
                  borderTopLeftRadius: 'var(--radius-md)',
                  borderTopRightRadius: 'var(--radius-md)',
                  marginBottom: -1,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                  fontWeight: isActive ? 600 : 500,
                  fontSize: 13,
                }}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
                <span style={{
                  background: isActive ? tab.color + '30' : 'var(--bg-tertiary)',
                  color: isActive ? tab.color : 'var(--text-muted)',
                  padding: '2px 8px',
                  borderRadius: 10,
                  fontSize: 10,
                  fontWeight: 700,
                  marginLeft: 4,
                }}>
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>

        {/* Filter Bar */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 240 }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input className="form-input" placeholder="Tìm theo mã tài liệu hoặc tên file..." value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 36, width: '100%' }} />
          </div>
          
          <select className="form-select" value={filterDiscipline} onChange={e => setFilterDiscipline(e.target.value)} style={{ width: 150 }}>
            <option value="">Tất cả bộ môn</option>
            <option value="ARC">Kiến trúc (ARC)</option>
            <option value="STR">Kết cấu (STR)</option>
            <option value="MEP">Cơ điện (MEP)</option>
            <option value="ELE">Điện (ELE)</option>
          </select>

          <select className="form-select" value={filterCompany} onChange={e => setFilterCompany(e.target.value)} style={{ width: 160 }}>
            <option value="">Tất cả đơn vị</option>
            {uniqueCompanies.map(comp => (
              <option key={comp} value={comp}>{comp}</option>
            ))}
          </select>

          <select className="form-select" value={filterAuthor} onChange={e => setFilterAuthor(e.target.value)} style={{ width: 160 }}>
            <option value="">Tất cả tác giả</option>
            {uniqueAuthors.map(auth => (
              <option key={auth} value={auth}>{auth}</option>
            ))}
          </select>

          <select className="form-select" value={filterFormat} onChange={e => setFilterFormat(e.target.value)} style={{ width: 130 }}>
            <option value="">Định dạng file</option>
            {uniqueFormats.map(fmt => (
              <option key={fmt} value={fmt}>{fmt}</option>
            ))}
          </select>

          {hasActiveFilters && (
            <button className="btn btn-secondary" onClick={clearFilters} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <X size={14} /> Xóa bộ lọc
            </button>
          )}
        </div>

        {/* View Mode Toggle & Folder Controls */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, marginTop: 4 }}>
          <div style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
            Danh sách tài liệu của dự án hiện tại
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {viewMode === 'folder' && (
              <>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => { setParentFolderForCreate(null); setShowFolderDialog(true); }}
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                  title="Tạo thư mục mới"
                >
                  <FolderPlus size={14} /> Thêm thư mục
                </button>
                
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isImporting}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, opacity: isImporting ? 0.7 : 1 }}
                  title="Nhập thư mục từ file JSON mẫu"
                >
                  {isImporting ? <Loader size={14} className="spin" /> : <UploadCloud size={14} />} Nhập mẫu
                </button>
                <input
                  type="file"
                  accept=".json"
                  style={{ display: 'none' }}
                  ref={fileInputRef}
                  onChange={handleImportTemplate}
                />
                
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={handleExportTemplate}
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                  title="Tải xuống cấu trúc thư mục hiện tại dưới dạng JSON"
                >
                  <DownloadCloud size={14} /> Xuất mẫu
                </button>
              </>
            )}
            <div style={{ display: 'flex', background: 'var(--bg-tertiary)', padding: 3, borderRadius: 6, border: '1px solid var(--border-primary)' }}>
              <button
                onClick={() => setViewMode('table')}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', border: 'none', borderRadius: 4, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                  background: viewMode === 'table' ? 'var(--bg-glass)' : 'transparent',
                  color: viewMode === 'table' ? 'var(--text-accent)' : 'var(--text-muted)',
                  boxShadow: viewMode === 'table' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                  transition: 'all 0.15s'
                }}
              >
                <List size={14} /> Dạng Bảng
              </button>
              <button
                onClick={() => setViewMode('folder')}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', border: 'none', borderRadius: 4, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                  background: viewMode === 'folder' ? 'var(--bg-glass)' : 'transparent',
                  color: viewMode === 'folder' ? 'var(--text-accent)' : 'var(--text-muted)',
                  boxShadow: viewMode === 'folder' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                  transition: 'all 0.15s'
                }}
              >
                <FolderOpen size={14} /> Dạng Thư mục
              </button>
            </div>
          </div>
        </div>

        <FolderDialog
          open={showFolderDialog}
          onClose={() => { setShowFolderDialog(false); setEditingFolder(null); setParentFolderForCreate(null); }}
          initialData={editingFolder}
          onSave={async (data) => {
            const activeProjectId = localStorage.getItem('activeProjectId');
            if (!activeProjectId) throw new Error('Không tìm thấy dự án');
            
            if (editingFolder) {
              await foldersApi.update(editingFolder.id, data);
            } else {
              await foldersApi.create({ 
                projectId: activeProjectId, 
                parentId: parentFolderForCreate?.id || undefined,
                ...data 
              });
            }
            fetchDocs(); // refetch folders
          }}
        />

        {/* Move Document Dialog */}
        {movingDocument && (
          <div style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 9999,
          }}>
            <div style={{
              background: 'var(--bg-secondary)',
              borderRadius: 'var(--radius-lg)',
              width: 500,
              maxWidth: '90%',
              boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
              border: '1px solid var(--border-primary)',
              overflow: 'hidden',
              animation: 'slideUp 0.3s ease',
            }}>
              <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-tertiary)' }}>
                <h3 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FolderInput size={18} style={{ color: 'var(--text-accent)' }} /> Di chuyển tài liệu
                </h3>
                <button className="btn btn-ghost btn-sm" onClick={() => setMovingDocument(null)} style={{ padding: 4 }}><X size={16} /></button>
              </div>
              <div style={{ padding: 20 }}>
                <div style={{ marginBottom: 16, fontSize: 13, color: 'var(--text-secondary)' }}>
                  Chọn thư mục đích cho tài liệu <strong style={{color: 'var(--text-primary)'}}>{movingDocument.fileName || movingDocument.nameCode}</strong>:
                </div>
                <div style={{ 
                  maxHeight: 300, overflowY: 'auto', 
                  border: '1px solid var(--border-primary)', 
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-primary)'
                }}>
                  <div
                    style={{
                      padding: '8px 12px',
                      borderBottom: '1px solid var(--border-secondary)',
                      cursor: movingDocument.folderId === null ? 'not-allowed' : 'pointer',
                      opacity: movingDocument.folderId === null ? 0.5 : 1,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      background: 'transparent',
                      transition: 'background 0.2s',
                    }}
                    className={movingDocument.folderId !== null ? 'folder-row-hover' : ''}
                    onClick={async () => {
                      if (movingDocument.folderId === null) return;
                      try {
                        setToast({ msg: 'Đang di chuyển...', type: 'success' })
                        await documentsApi.move(movingDocument.id, null as any);
                        setToast({ msg: 'Di chuyển thành công', type: 'success' })
                        setMovingDocument(null)
                        fetchDocs()
                      } catch(err: any) {
                        setToast({ msg: err.message || 'Lỗi di chuyển', type: 'error' })
                      }
                    }}
                  >
                    <Box size={14} style={{ color: 'var(--text-accent)' }}/>
                    <span style={{ fontSize: 13, flex: 1, fontWeight: 500 }}>Thư mục gốc (Root)</span>
                    {movingDocument.folderId === null && <span style={{fontSize: 11, color: 'var(--text-muted)'}}>(Hiện tại)</span>}
                  </div>
                  {sortedFoldersWithPaths.map(f => {
                    const isCurrentFolder = movingDocument.folderId === f.id;
                    return (
                      <div 
                        key={f.id}
                        style={{ 
                          padding: '8px 12px', 
                          borderBottom: '1px solid var(--border-secondary)',
                          cursor: isCurrentFolder ? 'not-allowed' : 'pointer',
                          opacity: isCurrentFolder ? 0.5 : 1,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          background: 'transparent',
                          transition: 'background 0.2s',
                        }}
                        className={!isCurrentFolder ? 'folder-row-hover' : ''}
                        onClick={async () => {
                          if (isCurrentFolder) return;
                          try {
                            setToast({ msg: 'Đang di chuyển...', type: 'success' })
                            await documentsApi.move(movingDocument.id, f.id);
                            setToast({ msg: 'Di chuyển thành công', type: 'success' })
                            setMovingDocument(null)
                            fetchDocs()
                          } catch(err: any) {
                            setToast({ msg: err.message || 'Lỗi di chuyển', type: 'error' })
                          }
                        }}
                      >
                        <Folder size={14} style={{ color: 'var(--text-accent)' }}/>
                        <span style={{ fontSize: 13, flex: 1, wordBreak: 'break-all' }}>{f.fullPath}</span>
                        {isCurrentFolder && <span style={{fontSize: 11, color: 'var(--text-muted)'}}>(Hiện tại)</span>}
                      </div>
                    )
                  })}
                  {folders.length === 0 && <div style={{padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13}}>Chưa có thư mục nào trong dự án</div>}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Documents Content */}
        <div className="card" style={{ padding: viewMode === 'folder' ? 0 : undefined }}>
          {viewMode === 'table' ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã tài liệu (ISO 19650)</th>
                  <th>Bộ môn</th>
                  <th>Revision</th>
                  <th>Trạng thái</th>
                  <th>Người upload</th>
                  <th>Dung lượng</th>
                  <th>Ngày</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(doc => (
                  <tr key={doc.id}>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: 13, fontFamily: 'monospace', color: 'var(--text-accent)' }}>{doc.nameCode}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{doc.fileName}</div>
                    </td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 2, background: DISCIPLINE_COLORS[doc.discipline] || '#666' }} />
                        {doc.discipline}
                      </span>
                    </td>
                    <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{doc.revision}</td>
                    <td>
                      <span className={`badge ${STATUS_MAP[doc.status]?.class}`}>{STATUS_MAP[doc.status]?.label}</span>
                      {doc.suitabilityCode && (
                        <span title={SUITABILITY_MAP[doc.suitabilityCode] || doc.suitabilityCode} style={{
                          marginLeft: 6, padding: '2px 6px', borderRadius: 4, fontSize: 10, fontWeight: 700,
                          fontFamily: 'monospace', background: 'var(--bg-tertiary)', color: 'var(--text-accent)',
                          border: '1px solid var(--border-primary)', cursor: 'help',
                        }}>{doc.suitabilityCode}</span>
                      )}
                      {isHolding(doc) && (
                        <span title="Tên file chưa đạt chuẩn ISO 19650 — cần chuẩn hóa" style={{
                          marginLeft: 6, padding: '2px 6px', borderRadius: 4, fontSize: 10, fontWeight: 700,
                          background: 'rgba(239,68,68,0.12)', color: '#ef4444', cursor: 'help',
                        }}>⏳ Chờ chuẩn hóa</span>
                      )}
                    </td>
                    <td style={{ fontSize: 13 }}>
                      <div style={{ fontWeight: 500 }}>{typeof doc.uploader === 'string' ? doc.uploader : doc.uploader?.name}</div>
                      {doc.uploader?.company?.name && (
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span style={{ opacity: 0.6 }}>🏢</span> {doc.uploader.company.name}
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{doc.fileSize ? formatSize(doc.fileSize) : ''}</td>
                    <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{doc.updatedAt ? new Date(doc.updatedAt).toLocaleString('vi-VN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button className="btn btn-ghost btn-sm" title="Xem" onClick={() => { setSelectedDoc(doc); setRenameInput(doc.nameCode || '') }}><Eye size={14} /></button>
                        {(doc.fileName?.toLowerCase().endsWith('.ifc')) && (
                          doc.isFragReady ? (
                            <button className="btn btn-ghost btn-sm" title="Xem 3D (Fragment sẵn sàng)" style={{ color: 'var(--color-success)' }}
                              onClick={() => navigate(`/viewer?model=${encodeURIComponent(doc.nameCode)}`)}>
                              <Zap size={14} />
                            </button>
                          ) : (
                            <button className="btn btn-ghost btn-sm" title="Xem 3D (Load IFC trực tiếp)" style={{ color: 'var(--color-primary)' }}
                              onClick={() => navigate(`/viewer?doc=${doc.id}&name=${encodeURIComponent(doc.nameCode)}`)}>
                              <Box size={14} />
                            </button>
                          )
                        )}
                        <button className="btn btn-ghost btn-sm" title="Download" onClick={() => handleDownload(doc.id, doc.fileName || doc.nameCode)}><Download size={14} /></button>
                        {['ADMIN', 'BIM_MANAGER'].includes(userRole) && (
                          <button className="btn btn-ghost btn-sm" title="Xóa" style={{ color: 'var(--color-danger)' }}
                            onClick={() => handleDelete(doc.id, doc.nameCode)}>
                            <Trash2 size={14} />
                          </button>
                        )}
                        {['ENGINEER', 'ADMIN', 'BIM_MANAGER'].includes(userRole) && !isHolding(doc) && ['WIP', 'REJECTED'].includes(doc.status) && (
                          <button className="btn btn-ghost btn-sm" title="Gửi duyệt" style={{ color: 'var(--color-primary)' }}
                            onClick={() => handleRequestReview(doc.id, doc.nameCode)}>
                            <Send size={14} />
                          </button>
                        )}
                        {canApproveDoc(doc) && doc.status === 'PENDING' && (
                          <>
                            <button className="btn btn-ghost btn-sm" title="Duyệt" style={{ color: 'var(--color-success)' }}
                              onClick={() => handleApprove(doc.id, doc.nameCode)}>
                              <CheckCircle size={14} />
                            </button>
                            <button className="btn btn-ghost btn-sm" title="Từ chối" style={{ color: 'var(--color-danger)' }}
                              onClick={() => handleReject(doc.id, doc.nameCode)}>
                              <XCircle size={14} />
                            </button>
                          </>
                        )}
                        {canPublishDoc(doc) && (
                          <button className="btn btn-ghost btn-sm" title="Xuất bản" style={{ color: 'var(--color-primary)' }}
                            onClick={() => handlePublish(doc.id, doc.nameCode)}>
                            <Send size={14} />
                          </button>
                        )}
                        {['ADMIN', 'BIM_MANAGER'].includes(userRole) && ['APPROVED', 'PUBLISHED'].includes(doc.status) && (
                          <button className="btn btn-ghost btn-sm" title="Lưu trữ" style={{ color: 'var(--status-archived)' }}
                            onClick={() => handleArchive(doc.id, doc.nameCode)}>
                            <Archive size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div style={{ background: 'transparent' }}>
              {treeRoot.children.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--text-muted)' }}>
                  <FolderOpen size={48} style={{ opacity: 0.3, marginBottom: 12, display: 'inline-block' }} />
                  <div style={{ fontSize: 14 }}>Không có thư mục hoặc tài liệu nào phù hợp</div>
                </div>
              ) : (
                treeRoot.children.map(child => renderTreeNode(child))
              )}
            </div>
          )}
        </div>
        <Footer />
      </div>

      <UploadDialog open={showUpload} onClose={() => { setShowUpload(false); setUploadFolderId(undefined); }} onUploaded={fetchDocs} folderId={uploadFolderId} />
      <FolderUploadDialog open={showFolderUpload} onClose={() => setShowFolderUpload(false)} onUploaded={fetchDocs} projectId={localStorage.getItem('activeProjectId') || undefined} />

      {/* Document Detail Drawer */}
      {selectedDoc && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', justifyContent: 'flex-end' }}
          onClick={() => setSelectedDoc(null)}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.4)' }} />
          <div style={{
            width: 480, background: 'var(--bg-secondary)', borderLeft: '1px solid var(--border-primary)',
            overflow: 'auto', position: 'relative', zIndex: 1,
          }} onClick={e => e.stopPropagation()} className="animate-slideIn">
            {/* Header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 }}>Chi tiết tài liệu</div>
                <div style={{ fontSize: 16, fontWeight: 700, fontFamily: 'monospace', color: 'var(--text-accent)' }}>{selectedDoc.nameCode}</div>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => setSelectedDoc(null)}><X size={16} /></button>
            </div>

            <div style={{ padding: 24 }}>
              {/* Status & Badge */}
              <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
                <span className={`badge ${STATUS_MAP[selectedDoc.status]?.class}`}>{STATUS_MAP[selectedDoc.status]?.label}</span>
                <span style={{ padding: '3px 10px', borderRadius: 4, fontSize: 11, fontWeight: 600, background: `${DISCIPLINE_COLORS[selectedDoc.discipline] || '#666'}20`, color: DISCIPLINE_COLORS[selectedDoc.discipline] || '#666' }}>
                  {selectedDoc.discipline}
                </span>
                <span style={{ padding: '3px 10px', borderRadius: 4, fontSize: 11, fontWeight: 600, background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}>
                  <GitBranch size={10} style={{ marginRight: 4, verticalAlign: 'middle' }} />{selectedDoc.revision}
                </span>
                {selectedDoc.suitabilityCode && (
                  <span title={SUITABILITY_MAP[selectedDoc.suitabilityCode] || ''} style={{ padding: '3px 10px', borderRadius: 4, fontSize: 11, fontWeight: 700, fontFamily: 'monospace', background: 'rgba(59,130,246,0.12)', color: '#3b82f6', cursor: 'help' }}>
                    {selectedDoc.suitabilityCode}
                  </span>
                )}
              </div>

              {/* Holding area: name normalization */}
              {selectedDoc.namingCompliant === false && (
                <div style={{ marginBottom: 24, padding: 16, background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: 'var(--radius-md)' }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#ef4444', marginBottom: 6 }}>⏳ KHU VỰC CHỜ — TÊN CHƯA ĐẠT CHUẨN ISO 19650</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>
                    Tài liệu này không thể gửi duyệt cho đến khi tên được chuẩn hóa theo định dạng{' '}
                    <code style={{ fontFamily: 'monospace', color: 'var(--text-accent)' }}>PRJ01-ZN01-ARC-L01-MO-A-0001</code>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="form-input"
                      placeholder="Nhập mã ISO 19650 mới..."
                      value={renameInput}
                      onChange={e => setRenameInput(e.target.value.toUpperCase())}
                      style={{ flex: 1, fontFamily: 'monospace', fontSize: 12 }}
                    />
                    <button className="btn btn-primary btn-sm" disabled={!renameInput.trim()} onClick={() => handleRename(selectedDoc.id)}>
                      Chuẩn hóa
                    </button>
                  </div>
                </div>
              )}

              {/* Suitability code selector (ISO 19650-2) */}
              {['ADMIN', 'BIM_MANAGER'].includes(userRole) && (SUITABILITY_BY_STATUS[selectedDoc.status] || []).length > 1 && (
                <div style={{ marginBottom: 24 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Suitability Code (ISO 19650-2)</div>
                  <select
                    className="form-select"
                    value={selectedDoc.suitabilityCode || ''}
                    onChange={e => handleSuitabilityChange(selectedDoc.id, e.target.value)}
                    style={{ width: '100%' }}
                  >
                    {(SUITABILITY_BY_STATUS[selectedDoc.status] || []).map(code => (
                      <option key={code} value={code}>{SUITABILITY_MAP[code]}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Info Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
                {[
                  { label: 'Tên file', value: selectedDoc.fileName, icon: FileText },
                  { label: 'Dung lượng', value: selectedDoc.fileSize ? formatSize(selectedDoc.fileSize) : '—', icon: Database },
                  { label: 'Người upload', value: typeof selectedDoc.uploader === 'string' ? selectedDoc.uploader : selectedDoc.uploader?.name || '—', icon: Eye },
                  { label: 'Cập nhật', value: selectedDoc.updatedAt ? new Date(selectedDoc.updatedAt).toLocaleString('vi-VN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—', icon: Clock },
                ].map(item => (
                  <div key={item.label} style={{ padding: 12, background: 'var(--bg-glass)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <item.icon size={10} />{item.label}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, wordBreak: 'break-all' }}>{item.value}</div>
                  </div>
                ))}
              </div>

              {/* ISO 19650 Breakdown */}
              <div style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Phân tích mã ISO 19650</div>
                <div style={{ padding: 16, background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                  {selectedDoc.nameCode.split('-').map((part: string, i: number) => {
                    const labels = ['Dự án', 'Phân khu', 'Bộ môn', 'Tầng', 'Loại', 'Vai trò', 'STT']
                    return (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: i < 6 ? '1px solid var(--border-secondary)' : 'none' }}>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{labels[i] || `Segment ${i}`}</span>
                        <span style={{ fontSize: 13, fontWeight: 700, fontFamily: 'monospace', color: 'var(--text-accent)' }}>{part}</span>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Status Timeline */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Workflow Timeline</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                  {['WIP', 'PENDING', 'APPROVED', 'PUBLISHED'].map((s, i) => {
                    const statusOrder = ['WIP', 'PENDING', 'APPROVED', 'PUBLISHED']
                    const currentIdx = statusOrder.indexOf(selectedDoc.status)
                    const isCompleted = i <= currentIdx
                    const isCurrent = i === currentIdx
                    return (
                      <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                          <div style={{
                            width: 24, height: 24, borderRadius: '50%',
                            background: isCompleted ? '#10b981' : 'var(--bg-tertiary)',
                            border: isCurrent ? '2px solid #10b981' : '2px solid var(--border-primary)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 11, fontWeight: 700, color: isCompleted ? 'white' : 'var(--text-muted)',
                          }}>
                            {isCompleted ? '✓' : i + 1}
                          </div>
                          {i < 3 && <div style={{ width: 2, height: 20, background: isCompleted ? '#10b981' : 'var(--border-primary)' }} />}
                        </div>
                        <span style={{ fontSize: 13, fontWeight: isCurrent ? 700 : 400, color: isCurrent ? '#10b981' : 'var(--text-secondary)' }}>
                          {STATUS_MAP[s]?.label}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', gap: 8, marginTop: 24, paddingTop: 20, borderTop: '1px solid var(--border-primary)', flexWrap: 'wrap' }}>
                {(selectedDoc.fileName?.toLowerCase().endsWith('.pdf') || selectedDoc.mimeType === 'application/pdf' || selectedDoc.docType === 'DR') ? (
                  <button className="btn btn-primary btn-sm" onClick={() => handleViewPdf(selectedDoc.id, selectedDoc.fileName || selectedDoc.nameCode)}>
                    <Eye size={14} /> Xem Bản vẽ (PDF)
                  </button>
                ) : (
                  (selectedDoc.fileName?.toLowerCase().endsWith('.ifc') || selectedDoc.mimeType === 'application/x-step') && (
                    selectedDoc.isFragReady ? (
                      <button className="btn btn-primary btn-sm" onClick={() => { setSelectedDoc(null); navigate(`/viewer?model=${encodeURIComponent(selectedDoc.nameCode)}`) }}>
                        <Zap size={14} /> Xem 3D (Fragment)
                      </button>
                    ) : (
                      <button className="btn btn-primary btn-sm" onClick={() => { setSelectedDoc(null); navigate('/viewer') }}>
                        <Box size={14} /> Xem 3D
                      </button>
                    )
                  )
                )}
                <button className="btn btn-secondary btn-sm" onClick={() => handleDownload(selectedDoc.id, selectedDoc.fileName || selectedDoc.nameCode)}>
                  <Download size={14} /> Tải xuống
                </button>
                {['ADMIN', 'BIM_MANAGER'].includes(userRole) && (
                  <button className="btn btn-sm" style={{ background: 'rgba(239,68,68,0.15)', color: '#ef4444', border: 'none' }}
                    onClick={() => handleDelete(selectedDoc.id, selectedDoc.nameCode)}>
                    <Trash2 size={14} /> Xóa
                  </button>
                )}
                {['ENGINEER', 'ADMIN', 'BIM_MANAGER'].includes(userRole) && selectedDoc.namingCompliant !== false && ['WIP', 'REJECTED'].includes(selectedDoc.status) && (
                  <button className="btn btn-sm" style={{ background: 'rgba(59,130,246,0.15)', color: '#3b82f6', border: 'none' }}
                    onClick={() => { handleRequestReview(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                    <Send size={14} /> Gửi duyệt
                  </button>
                )}
                {canApproveDoc(selectedDoc) && selectedDoc.status === 'PENDING' && (
                  <>
                    <button className="btn btn-sm" style={{ background: 'rgba(16,185,129,0.15)', color: '#10b981', border: 'none' }}
                      onClick={() => { handleApprove(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                      <CheckCircle size={14} /> Duyệt
                    </button>
                    <button className="btn btn-sm" style={{ background: 'rgba(239,68,68,0.15)', color: '#ef4444', border: 'none' }}
                      onClick={() => { handleReject(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                      <XCircle size={14} /> Từ chối
                    </button>
                  </>
                )}
                {canPublishDoc(selectedDoc) && (
                  <>
                    <button className="btn btn-sm" style={{ background: 'rgba(59,130,246,0.15)', color: '#3b82f6', border: 'none' }}
                      onClick={() => { handlePublish(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                      <Send size={14} /> Xuất bản
                    </button>
                  </>
                )}
                {['ADMIN', 'BIM_MANAGER'].includes(userRole) && ['APPROVED', 'PUBLISHED'].includes(selectedDoc.status) && (
                  <button className="btn btn-sm" style={{ background: 'rgba(168,85,247,0.15)', color: '#a855f7', border: 'none' }}
                    onClick={() => { handleArchive(selectedDoc.id, selectedDoc.nameCode); setSelectedDoc(null) }}>
                    <Archive size={14} /> Lưu trữ
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 200,
          padding: '12px 20px', borderRadius: 'var(--radius-md)',
          background: toast.type === 'success' ? 'rgba(16,185,129,0.95)' : 'rgba(239,68,68,0.95)',
          color: 'white', fontSize: 14, fontWeight: 600,
          boxShadow: 'var(--shadow-lg)', animation: 'fadeIn 0.3s ease',
        }}>
          {toast.msg}
        </div>
      )}
    </>
  )
}
