import { Coffee, Compass, Lock, MapPinPlus, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import type { UnchartedFrontierSpot } from '../data/storyScripts'

interface Props {
  selectedSpot?: UnchartedFrontierSpot | null
  continentUnified?: boolean
  onPinFrontierDraft?: (spotId: string, subjectName: string, regionName: string) => void
  onGoTeaHouse: () => void
  onClose: () => void
}

export function WorkshopPreviewModal({
  selectedSpot,
  continentUnified = false,
  onPinFrontierDraft,
  onGoTeaHouse,
  onClose,
}: Props) {
  const [subjectDraft, setSubjectDraft] = useState('')
  const [regionDraft, setRegionDraft] = useState('')
  const [pinnedNotice, setPinnedNotice] = useState<string | null>(null)

  const targetSpotId = selectedSpot?.id || 'frontier-nw'

  const handlePin = () => {
    if (!subjectDraft.trim() || !regionDraft.trim() || !onPinFrontierDraft) return
    onPinFrontierDraft(targetSpotId, subjectDraft.trim(), regionDraft.trim())
    setPinnedNotice(`已在「${selectedSpot?.name || '西北迷雾远海'}」立下拓荒信标：${subjectDraft.trim()} · ${regionDraft.trim()}（待后续篇章正式开启）`)
    setSubjectDraft('')
    setRegionDraft('')
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/72 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="force-dark obsidian-glass w-full sm:max-w-md rounded-t-[22px] sm:rounded-[22px] p-4 md:p-5 space-y-3.5 shadow-2xl max-h-[88dvh] overflow-y-auto no-scrollbar"
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0"
              style={{
                background: 'rgba(230, 195, 106, 0.14)',
                border: '1px solid rgba(230, 195, 106, 0.4)',
                color: '#e6c36a',
              }}
            >
              <Compass className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-sm font-bold font-display text-white">
                  {selectedSpot ? `${selectedSpot.name} · 远境拓荒` : '未知远境 · 大陆拓荒工坊'}
                </h3>
                <span
                  className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold border"
                  style={{
                    borderColor: 'rgba(230, 195, 106, 0.45)',
                    color: '#e6c36a',
                    background: 'rgba(230, 195, 106, 0.12)',
                  }}
                >
                  未知疆域 · 留作后续篇章
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                {selectedSpot?.hint ||
                  '九邦重聚后，大陆海岸线外的白雾海向四周退散——未来支持玩家与师生上传其他学科地图，亲手扩张万象大陆版图。'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-white cursor-pointer shrink-0"
            aria-label="关闭远境拓荒工坊"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Local Preview: Plant a Frontier Pin on the Outer Dotted Coastline */}
        {onPinFrontierDraft && (
          <div
            className="rounded-[13px] p-3 space-y-2 border"
            style={{
              background: 'rgba(15, 181, 200, 0.08)',
              borderColor: 'rgba(63, 224, 238, 0.28)',
            }}
          >
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold font-display text-[#3fe0ee] flex items-center gap-1">
                <MapPinPlus className="w-3.5 h-3.5" />
                在迷雾海岸预立新学科拓荒信标（本地体验）
              </span>
              <span className="text-[9.5px] text-slate-400">
                {continentUnified ? '迷雾已退散' : '合陆后完整显现'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={subjectDraft}
                onChange={(e) => setSubjectDraft(e.target.value)}
                placeholder="新学科，如 经济学"
                className="px-2.5 py-1.5 rounded-[9px] ui-input text-xs"
              />
              <input
                type="text"
                value={regionDraft}
                onChange={(e) => setRegionDraft(e.target.value)}
                placeholder="新邦名，如 黄金商港"
                className="px-2.5 py-1.5 rounded-[9px] ui-input text-xs"
              />
            </div>
            <button
              type="button"
              disabled={!subjectDraft.trim() || !regionDraft.trim()}
              onClick={handlePin}
              className="w-full h-8 rounded-[9px] order-cta font-display text-xs font-bold cursor-pointer"
            >
              在未知海域落笔标记版图
            </button>
            {pinnedNotice && (
              <div className="text-[10.5px] text-[#f3e2b0] leading-snug">{pinnedNotice}</div>
            )}
          </div>
        )}

        <div className="space-y-2">
          {[
            {
              title: '上传新学科地图 · 扩张大陆版图',
              desc: '支持上传医学、经济、法学、天文等新学科地理与实证关卡，在未知远境海图上点亮全新邦国',
            },
            {
              title: '自制跨学科 Boss 实证棋局',
              desc: '自由编排 2~8 道题目、证词文本与核验规则，生成可游玩的专属渡界台档案',
            },
            {
              title: '棋谱口令跨机共创互战',
              desc: '一键生成口令与二维码，让其他平行世界的「汐」共同核验并点亮你绘制的新疆域',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-[13px] p-2.5 border border-dashed border-white/15 flex items-start justify-between gap-2.5 bg-white/5"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs font-bold text-slate-100 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 shrink-0 text-[#3fe0ee]" />
                  <span>{item.title}</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">{item.desc}</p>
              </div>
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-[11px] text-xs font-semibold text-slate-300 border border-white/15 bg-white/5 cursor-pointer"
          >
            返回万象裂陆
          </button>
          <button
            type="button"
            onClick={() => {
              onClose()
              onGoTeaHouse()
            }}
            className="flex-1 py-2.5 rounded-[11px] text-xs font-bold order-cta flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Coffee className="w-3.5 h-3.5" />
            <span>先去弈理茶馆发心得</span>
          </button>
        </div>
      </div>
    </div>
  )
}
