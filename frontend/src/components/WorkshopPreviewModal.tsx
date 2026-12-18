import { Coffee, Lock, Sparkles, Wrench, X } from 'lucide-react'

interface Props {
  onGoTeaHouse: () => void
  onClose: () => void
}

export function WorkshopPreviewModal({ onGoTeaHouse, onClose }: Props) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-[22px] sm:rounded-[22px] ui-surface p-4 md:p-5 space-y-3.5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Wrench className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-bold font-display ui-text-primary">棋谱创意工坊</h3>
                <span
                  className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold border"
                  style={{ borderColor: 'var(--relic)', color: 'var(--relic)', background: 'var(--relic-soft)' }}
                >
                  星界锻造中
                </span>
              </div>
              <p className="text-[11px] ui-text-muted mt-0.5">
                面向师生共创的开放棋局锻造台，待星穹秩序校准完成后开启
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full ui-text-muted hover:ui-text-primary cursor-pointer"
            aria-label="关闭创意工坊"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          {[
            {
              title: '自制多学科 Boss 棋局',
              desc: '自由编排 2~8 道高数/物理/编程等跨领域题目与难度曲线，一键可玩',
            },
            {
              title: '棋谱口令跨机互战',
              desc: '自动生成短口令与二维码，让全班同学扫码挑战你设计的专属关卡',
            },
            {
              title: '自定义领域地图与剧情皮肤',
              desc: '开放浮岛配色、主角立绘替换、开场台词与结算语音包共创',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-[13px] p-3 border border-dashed border-[var(--border-subtle)] flex items-start justify-between gap-2.5"
              style={{ background: 'var(--bg-elevated)' }}
            >
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs font-bold ui-text-primary flex items-center gap-1">
                  <Sparkles className="w-3 h-3 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span>{item.title}</span>
                </div>
                <p className="text-[11px] ui-text-muted leading-snug">{item.desc}</p>
              </div>
              <Lock className="w-3.5 h-3.5 ui-text-muted shrink-0 mt-0.5" />
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-[11px] text-xs font-semibold ui-text-secondary border border-[var(--border-subtle)] cursor-pointer"
          >
            先逛逛 3D 星图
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
