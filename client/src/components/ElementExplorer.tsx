import { useState, useEffect, useCallback, useMemo } from 'react'
import { Search, ChevronRight, ChevronDown, Crosshair, Layers, X, Box, Loader, Eye, EyeOff } from 'lucide-react'
import * as OBC from '@thatopen/components'
import * as THREE from 'three'
import DraggablePanel from './DraggablePanel'

interface ElementGroup {
  category: string
  count: number
  localIds: number[]
  modelId: string
}

interface Props {
  components: OBC.Components | null
  world: any
  open: boolean
  onClose: () => void
  onSelectElement?: (element: any) => void
  defaultPosition?: { x: number; y: number }
  ifcProps: any[]
  actions?: {
    setElementsVisibility: (modelId: string, localIds: number[], visible: boolean) => Promise<void>
  }
}

// IFC type code → readable name
const IFC_CATEGORIES: Record<string, string> = {
  IFCWALL: 'Tường (Wall)',
  IFCWALLSTANDARDCASE: 'Tường (Wall)',
  IFCSLAB: 'Sàn (Slab)',
  IFCCOLUMN: 'Cột (Column)',
  IFCBEAM: 'Dầm (Beam)',
  IFCDOOR: 'Cửa đi (Door)',
  IFCWINDOW: 'Cửa sổ (Window)',
  IFCROOF: 'Mái (Roof)',
  IFCSTAIR: 'Cầu thang (Stair)',
  IFCSTAIRFLIGHT: 'Bậc thang (StairFlight)',
  IFCRAILING: 'Lan can (Railing)',
  IFCCURTAINWALL: 'Tường kính (CurtainWall)',
  IFCPLATE: 'Tấm (Plate)',
  IFCMEMBER: 'Thanh (Member)',
  IFCFOOTING: 'Móng (Footing)',
  IFCPILE: 'Cọc (Pile)',
  IFCFURNISHINGELEMENT: 'Nội thất (Furnishing)',
  IFCFLOWSEGMENT: 'Ống (FlowSegment)',
  IFCFLOWTERMINAL: 'Thiết bị đầu cuối (FlowTerminal)',
  IFCFLOWFITTING: 'Phụ kiện ống (FlowFitting)',
  IFCDISTRIBUTIONELEMENT: 'Phân phối (Distribution)',
  IFCBUILDINGELEMENTPROXY: 'Đối tượng chung (Proxy)',
  IFCSPACE: 'Không gian (Space)',
  IFCSITE: 'Mặt bằng (Site)',
  IFCBUILDING: 'Công trình (Building)',
  IFCBUILDINGSTOREY: 'Tầng (Storey)',
  IFCOPENINGELEMENT: 'Lỗ mở (Opening)',
  IFCCOVERING: 'Lớp phủ (Covering)',
  IFCREINFORCINGBAR: 'Thép (ReinforcingBar)',
  IFCREINFORCINGMESH: 'Lưới thép (ReinforcingMesh)',
  IFCTENDON: 'Cáp DƯL (Tendon)',
  IFCPROXY: 'Proxy',
}

const CATEGORY_ICONS: Record<string, string> = {
  IFCWALL: '🧱', IFCWALLSTANDARDCASE: '🧱',
  IFCSLAB: '▬', IFCCOLUMN: '🏛️', IFCBEAM: '━',
  IFCDOOR: '🚪', IFCWINDOW: '🪟', IFCROOF: '🏠',
  IFCSTAIR: '🪜', IFCFOOTING: '⬛', IFCPILE: '📍',
  IFCFURNISHINGELEMENT: '🪑', IFCSPACE: '📦',
  IFCSITE: '🌍', IFCBUILDING: '🏢', IFCBUILDINGSTOREY: '📐',
  IFCREINFORCINGBAR: '🔩', IFCFLOWSEGMENT: '🔧',
}

export default function ElementExplorer({ components, world, open, onClose, onSelectElement, defaultPosition, ifcProps, actions }: Props) {
  const [groups, setGroups] = useState<ElementGroup[]>([])
  const [loading, setLoading] = useState(false)
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set())
  const [hiddenElements, setHiddenElements] = useState<Set<number>>(new Set())
  const [hiddenGroups, setHiddenGroups] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<{ modelId: string; localId: number } | null>(null)
  const [elementNames] = useState<Map<string, string>>(new Map())

  // Performance Optimization: O(1) lookup for IFC properties
  // Resolves O(N^2) rendering bottlenecks on large IFC models
  const ifcPropsMap = useMemo(() => {
    const map = new Map<number, any>()
    if (ifcProps && Array.isArray(ifcProps)) {
      for (const el of ifcProps) {
        if (el.expressID !== undefined) {
          map.set(el.expressID, el)
        }
      }
    }
    return map
  }, [ifcProps])

  // Load element tree from FragmentsManager
  const loadElements = useCallback(async () => {
    if (!components) return
    setLoading(true)

    if (ifcProps.length > 0) {
      const fragmentsManager = components.get(OBC.FragmentsManager)
      const models = fragmentsManager.list
      const actualModelId = Array.from(models.keys())[0] || 'model'
      const groupMap = new Map<string, ElementGroup>()
      
      ifcProps.forEach(el => {
        const typeUpper = el.type.toUpperCase()
        const key = `${actualModelId}::${typeUpper}`
        if (!groupMap.has(key)) {
          groupMap.set(key, {
            category: typeUpper,
            count: 0,
            localIds: [],
            modelId: actualModelId
          })
        }
        const g = groupMap.get(key)!
        g.count++
        g.localIds.push(el.expressID)
      })
      
      const result = Array.from(groupMap.values())
        .filter(g => g.count > 0)
        .sort((a, b) => b.count - a.count)
        
      setGroups(result)
      setLoading(false)
      return
    }

    try {
      const fragmentsManager = components.get(OBC.FragmentsManager)
      const models = fragmentsManager.list
      const groupMap = new Map<string, ElementGroup>()

      for (const [modelId, model] of models) {
        try {
          // Get all localIds from the model
          const allItems: Record<string, Set<number>> = { [modelId]: new Set() }

          // Try to get item data for classification
          // Get all items from the model's data
          const modelObj = model as any
          if (modelObj.object && modelObj.object.children) {
            // Iterate through fragments (meshes) in the model
            for (const child of modelObj.object.children) {
              if (child.userData?.localIds) {
                const ids = Array.from(child.userData.localIds) as number[]
                ids.forEach(id => allItems[modelId].add(id))
              }
            }
          }

          // If we got localIds, try to get data for them
          if (allItems[modelId].size > 0) {
            try {
              const data = await fragmentsManager.getData(allItems)
              if (data[modelId]) {
                for (const item of data[modelId]) {
                  const category = (item as any).category || (item as any).type || 'Unknown'
                  const catUpper = category.toUpperCase()
                  const key = `${modelId}::${catUpper}`

                  if (!groupMap.has(key)) {
                    groupMap.set(key, {
                      category: catUpper,
                      count: 0,
                      localIds: [],
                      modelId,
                    })
                  }
                  const g = groupMap.get(key)!
                  g.count++
                  g.localIds.push((item as any).localId || (item as any).id)
                }
              }
            } catch {
              // getData failed, fall back to fragment-based grouping
            }
          }

          // Fallback: iterate scene children to find fragment meshes
          if (groupMap.size === 0 && modelObj.object) {
            const scene = modelObj.object as THREE.Object3D
            scene.traverse((child: THREE.Object3D) => {
              if (child instanceof THREE.Mesh || child instanceof THREE.InstancedMesh) {
                const mesh = child as any
                // Try to get IDs from the mesh
                const idAttr = mesh.geometry?.getAttribute?.('id')
                if (idAttr) {
                  const key = `${modelId}::ELEMENT`
                  if (!groupMap.has(key)) {
                    groupMap.set(key, {
                      category: 'ELEMENT',
                      count: 0,
                      localIds: [],
                      modelId,
                    })
                  }
                  const g = groupMap.get(key)!
                  // Each instance is a separate element
                  if (mesh instanceof THREE.InstancedMesh) {
                    g.count += mesh.count
                    for (let i = 0; i < mesh.count; i++) {
                      g.localIds.push(i)
                    }
                  } else {
                    g.count++
                    g.localIds.push(0)
                  }
                }
              }
            })
          }
        } catch (e) {
          console.warn('Error loading elements for model:', modelId, e)
        }
      }

      // If still no groups, try a simpler approach - enumerate all scene objects
      if (groupMap.size === 0 && world?.scene?.three) {
        const scene = world.scene.three as THREE.Scene
        let meshIndex = 0
        scene.traverse((child: THREE.Object3D) => {
          if (child instanceof THREE.InstancedMesh) {
            const instancedMesh = child
            const parentModelId = findParentModelId(child, models)
            const key = `${parentModelId || 'scene'}::MESH_GROUP_${meshIndex}`
            groupMap.set(key, {
              category: `MESH_GROUP_${meshIndex}`,
              count: instancedMesh.count,
              localIds: Array.from({ length: instancedMesh.count }, (_, i) => i),
              modelId: parentModelId || 'scene',
            })
            meshIndex++
          } else if (child instanceof THREE.Mesh && child.geometry) {
            // Regular mesh - just count it
            const parentModelId = findParentModelId(child, models)
            const key = `${parentModelId || 'scene'}::OBJECTS`
            if (!groupMap.has(key)) {
              groupMap.set(key, {
                category: 'OBJECTS',
                count: 0,
                localIds: [],
                modelId: parentModelId || 'scene',
              })
            }
            const g = groupMap.get(key)!
            g.count++
            g.localIds.push(g.count - 1)
          }
        })
      }

      const result = Array.from(groupMap.values())
        .filter(g => g.count > 0)
        .sort((a, b) => b.count - a.count)

      setGroups(result)
      console.log(`📋 Element Explorer: ${result.length} groups, ${result.reduce((s, g) => s + g.count, 0)} elements`)
    } catch (err) {
      console.error('Failed to load elements:', err)
    }

    setLoading(false)
  }, [components, world])

  useEffect(() => {
    if (open) loadElements()
  }, [open, loadElements])

  // Toggle group expand/collapse
  const toggleGroup = useCallback((key: string) => {
    setExpandedGroups(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])

  // Zoom to element
  const zoomToElement = useCallback(async (modelId: string, localId: number) => {
    if (!components || !world) return

    try {
      const fragmentsManager = components.get(OBC.FragmentsManager)
      const items: Record<string, Set<number>> = { [modelId]: new Set([localId]) }

      // Try to get bounding box
      try {
        const boxes = await fragmentsManager.getBBoxes(items as any)
        if (boxes && boxes.length > 0) {
          const box = boxes[0]
          const center = box.getCenter(new THREE.Vector3())
          const size = box.getSize(new THREE.Vector3())
          const maxDim = Math.max(size.x, size.y, size.z, 2)
          const dist = maxDim * 3

          world.camera.controls.setLookAt(
            center.x + dist * 0.6,
            center.y + dist * 0.4,
            center.z + dist * 0.6,
            center.x, center.y, center.z,
            true
          )
          console.log(`🎯 Zoom to element ${localId} in ${modelId}`)
        }
      } catch {
        // Fallback: use BoundingBoxer
        try {
          const boxer = components.get(OBC.BoundingBoxer)
          boxer.dispose(false)
          await boxer.addFromModelIdMap(items)
          const box = boxer.get()
          if (!box.isEmpty()) {
            const center = box.getCenter(new THREE.Vector3())
            const size = box.getSize(new THREE.Vector3())
            const maxDim = Math.max(size.x, size.y, size.z, 2)
            const dist = maxDim * 3
            world.camera.controls.setLookAt(
              center.x + dist * 0.6,
              center.y + dist * 0.4,
              center.z + dist * 0.6,
              center.x, center.y, center.z,
              true
            )
          }
          boxer.dispose(false)
        } catch (e2) {
          console.warn('BoundingBoxer fallback failed:', e2)
        }
      }

      // Highlight the element (disabled for now)
      try {
        // ...
      } catch (e) {
        console.warn('Highlight failed:', e)
      }

      setSelectedId({ modelId, localId })

      if (onSelectElement) {
        const element = ifcPropsMap.get(localId)
        if (element) {
          onSelectElement(element)
        }
      }
    } catch (err) {
      console.error('Zoom to element failed:', err)
    }
  }, [components, world, ifcPropsMap, onSelectElement])

  // Zoom to entire group
  const zoomToGroup = useCallback(async (group: ElementGroup) => {
    if (!components || !world) return

    try {
      const fragmentsManager = components.get(OBC.FragmentsManager)
      const items: Record<string, Set<number>> = { [group.modelId]: new Set(group.localIds.slice(0, 500)) }

      try {
        const boxes = await fragmentsManager.getBBoxes(items as any)
        if (boxes && boxes.length > 0) {
          const unionBox = new THREE.Box3()
          boxes.forEach(b => unionBox.union(b))
          const center = unionBox.getCenter(new THREE.Vector3())
          const size = unionBox.getSize(new THREE.Vector3())
          const maxDim = Math.max(size.x, size.y, size.z, 5)
          const dist = maxDim * 2

          world.camera.controls.setLookAt(
            center.x + dist * 0.6,
            center.y + dist * 0.5,
            center.z + dist * 0.6,
            center.x, center.y, center.z,
            true
          )
        }
      } catch {
        console.warn('Group zoom failed')
      }

      // Highlight the group (disabled for now)
      try {
      } catch {}
    } catch (err) {
      console.error('Zoom to group failed:', err)
    }
  }, [components, world])

  // Clear highlight
  const clearHighlight = useCallback(async () => {
    if (!components) return
    try {
      const fragmentsManager = components.get(OBC.FragmentsManager)
      await fragmentsManager.resetHighlight()
      setSelectedId(null)
    } catch {}
  }, [components])

  // Filter groups by search
  const filteredGroups = useMemo(() => {
    if (!search) return groups
    const q = search.toLowerCase()
    return groups.filter(g => {
      const name = IFC_CATEGORIES[g.category] || g.category
      return name.toLowerCase().includes(q) || g.category.toLowerCase().includes(q)
    })
  }, [groups, search])

  const totalElements = groups.reduce((s, g) => s + g.count, 0)

  if (!open) return null

  return (
    <DraggablePanel
      title={
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Layers size={16} style={{ color: 'var(--color-primary)' }} />
          Danh sách đối tượng
          {totalElements > 0 && (
            <span style={{
              fontSize: 11, color: 'var(--text-muted)', fontWeight: 500,
              background: 'var(--bg-tertiary)', padding: '2px 8px', borderRadius: 10,
            }}>
              {totalElements.toLocaleString()}
            </span>
          )}
        </span>
      }
      open={open}
      onClose={onClose}
      defaultPosition={defaultPosition || { x: 280, y: 16 }}
      width={340}
      zIndex={30}
    >

      {/* Search */}
      <div style={{ padding: '8px 12px', flexShrink: 0 }}>
        <div style={{ position: 'relative' }}>
          <Search size={14} style={{
            position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)',
          }} />
          <input
            className="form-input"
            placeholder="Tìm loại đối tượng..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ paddingLeft: 32, fontSize: 12, height: 32 }}
          />
        </div>
      </div>

      {/* Element Tree */}
      <div style={{ flex: 1, overflow: 'auto', padding: '4px 8px' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
            <Loader size={24} style={{ animation: 'spin 1s linear infinite', marginBottom: 8 }} />
            <div style={{ fontSize: 12 }}>Đang quét đối tượng...</div>
          </div>
        ) : filteredGroups.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
            <Box size={32} style={{ opacity: 0.3, marginBottom: 8 }} />
            <div style={{ fontSize: 12 }}>
              {groups.length === 0 ? 'Chưa có mô hình. Load IFC trước.' : 'Không tìm thấy.'}
            </div>
          </div>
        ) : (
          filteredGroups.map((group, idx) => {
            const key = `${group.modelId}::${group.category}`
            const isExpanded = expandedGroups.has(key)
            const icon = CATEGORY_ICONS[group.category] || '📦'
            const name = IFC_CATEGORIES[group.category] || group.category

            return (
              <div key={idx} style={{ marginBottom: 2 }}>
                {/* Group header */}
                <div
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    padding: '7px 10px', borderRadius: 'var(--radius-sm)',
                    cursor: 'pointer', fontSize: 12, fontWeight: 600,
                    transition: 'background 0.15s',
                    background: isExpanded ? 'var(--bg-glass)' : 'transparent',
                  }}
                  onClick={() => toggleGroup(key)}
                  onMouseEnter={e => { if (!isExpanded) e.currentTarget.style.background = 'var(--bg-glass)' }}
                  onMouseLeave={e => { if (!isExpanded) e.currentTarget.style.background = 'transparent' }}
                >
                  {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  <span>{icon}</span>
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {name}
                  </span>
                  <span style={{
                    fontSize: 10, color: 'var(--text-muted)', fontWeight: 500,
                    background: 'var(--bg-tertiary)', padding: '1px 6px', borderRadius: 8,
                  }}>
                    {group.count}
                  </span>
                  {actions?.setElementsVisibility && (
                    <button
                      className="btn btn-ghost btn-sm"
                      style={{ padding: 2 }}
                      onClick={async (e) => {
                        e.stopPropagation();
                        const isHidden = hiddenGroups.has(key);
                        const nextHiddenGroups = new Set(hiddenGroups);
                        const nextHiddenElements = new Set(hiddenElements);
                        
                        if (isHidden) {
                          nextHiddenGroups.delete(key);
                          group.localIds.forEach(id => nextHiddenElements.delete(id));
                        } else {
                          nextHiddenGroups.add(key);
                          group.localIds.forEach(id => nextHiddenElements.add(id));
                        }
                        
                        setHiddenGroups(nextHiddenGroups);
                        setHiddenElements(nextHiddenElements);
                        
                        await actions.setElementsVisibility(group.modelId, group.localIds, isHidden);
                      }}
                      title={hiddenGroups.has(key) ? "Hiện nhóm" : "Ẩn nhóm"}
                    >
                      {hiddenGroups.has(key) ? <EyeOff size={12} style={{ color: 'var(--text-muted)' }} /> : <Eye size={12} style={{ color: 'var(--color-primary)' }} />}
                    </button>
                  )}
                  <button
                    className="btn btn-ghost btn-sm"
                    style={{ padding: 2 }}
                    onClick={e => { e.stopPropagation(); zoomToGroup(group) }}
                    title="Zoom đến nhóm"
                  >
                    <Crosshair size={12} style={{ color: 'var(--color-primary)' }} />
                  </button>
                </div>

                {/* Elements list (when expanded) */}
                {isExpanded && (
                  <div style={{ paddingLeft: 20, maxHeight: 300, overflow: 'auto' }}>
                    {group.localIds.slice(0, 200).map((localId, eIdx) => {
                      const isSelected = selectedId?.modelId === group.modelId && selectedId?.localId === localId
                      return (
                        <div
                          key={eIdx}
                          style={{
                            display: 'flex', alignItems: 'center', gap: 6,
                            padding: '4px 8px', borderRadius: 'var(--radius-sm)',
                            cursor: 'pointer', fontSize: 11,
                            background: isSelected ? 'rgba(59,130,246,0.15)' : 'transparent',
                            borderLeft: isSelected ? '2px solid var(--color-primary)' : '2px solid transparent',
                            transition: 'all 0.15s',
                          }}
                          onClick={() => zoomToElement(group.modelId, localId)}
                          onMouseEnter={e => {
                            if (!isSelected) e.currentTarget.style.background = 'rgba(255,255,255,0.03)'
                          }}
                          onMouseLeave={e => {
                            if (!isSelected) e.currentTarget.style.background = 'transparent'
                          }}
                        >
                          <Crosshair size={10} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                          <span style={{ flex: 1, color: isSelected ? 'var(--color-primary)' : 'var(--text-secondary)', opacity: hiddenElements.has(localId) ? 0.5 : 1 }}>
                            {(() => {
                              const element = ifcPropsMap.get(localId)
                              if (element) {
                                const descProp = element.psets?.find((p: any) => p.name === 'THAM SỐ ĐỊNH DANH')?.properties?.find((pr: any) => pr.name === '105-Mô tả cấu kiện')?.value;
                                const detailProp = element.psets?.find((p: any) => p.name === 'IFC-ĐƯỜNG GIAO THÔNG2')?.properties?.find((pr: any) => pr.name === 'Cấu kiện')?.value;
                                return detailProp || descProp || element.name || `${element.type} #${element.expressID}`;
                              }
                              return elementNames.get(`${group.modelId}:${localId}`) || `Element #${localId}`;
                            })()}
                          </span>
                          {actions?.setElementsVisibility && (
                            <button
                              className="btn btn-ghost btn-sm"
                              style={{ padding: 2, height: 'auto', display: 'flex', alignItems: 'center' }}
                              onClick={async (e) => {
                                e.stopPropagation();
                                const isHidden = hiddenElements.has(localId);
                                const nextHidden = new Set(hiddenElements);
                                if (isHidden) {
                                  nextHidden.delete(localId);
                                } else {
                                  nextHidden.add(localId);
                                }
                                setHiddenElements(nextHidden);
                                await actions.setElementsVisibility(group.modelId, [localId], isHidden);
                              }}
                              title={hiddenElements.has(localId) ? "Hiện cấu kiện" : "Ẩn cấu kiện"}
                            >
                              {hiddenElements.has(localId) ? <EyeOff size={11} style={{ color: 'var(--text-muted)' }} /> : <Eye size={11} style={{ color: 'var(--color-primary)' }} />}
                            </button>
                          )}
                          {isSelected && (
                            <span style={{ fontSize: 9, color: 'var(--color-primary)' }}>●</span>
                          )}
                        </div>
                      )
                    })}
                    {group.localIds.length > 200 && (
                      <div style={{ padding: '6px 8px', fontSize: 10, color: 'var(--text-muted)', fontStyle: 'italic' }}>
                        ... và {group.localIds.length - 200} đối tượng khác
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      {/* Footer */}
      {selectedId && (
        <div style={{
          padding: '8px 12px', borderTop: '1px solid var(--border-primary)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          flexShrink: 0,
        }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Đang chọn: #{selectedId.localId}
          </span>
          <button className="btn btn-ghost btn-sm" onClick={clearHighlight} style={{ fontSize: 11 }}>
            Bỏ chọn
          </button>
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </DraggablePanel>
  )
}

/** Helper: find which model a Three.js object belongs to */
function findParentModelId(obj: THREE.Object3D, models: any): string | null {
  let current: THREE.Object3D | null = obj
  while (current) {
    for (const [modelId, model] of models) {
      if ((model as any).object === current) return modelId
    }
    current = current.parent
  }
  return null
}
