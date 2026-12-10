import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { reducedMotion, useExit, type ExitSnapshot } from "./useExit";

/**
 * 右侧面板：和左边的侧边栏一个样子（同样的玻璃、圆角、上下留白），从右边滑出来，也从右边退回去。
 * 和弹窗不同，它不盖住、不虚化页面——AI 助手讲的就是这个页面，要能一边看回答一边看页面。
 * - 屏幕够宽（≥1400px）时像第三栏一样停在右边，页面内容和播放条往左让出位置（见 index.css 的 data-side-panel）
 * - 窄一些的屏幕上浮在页面右侧；手机上铺满整个屏幕
 * - Esc、右上角的 ×，或者按住标题栏往右一甩，都能关掉
 */

/** 甩出去时按惯性能滑多远（苹果示例代码里的减速公式，0.998 ≈ 系统滚动的手感） */
const project = (v: number, rate = 0.998) => ((v / 1000) * rate) / (1 - rate);
/** 往不能去的方向拖：越拖越拖不动，像橡皮筋 */
const rubber = (over: number, dim: number, c = 0.55) => (over * dim * c) / (dim + c * Math.abs(over));

function panelExit(root: HTMLElement, snap: ExitSnapshot) {
  if (reducedMotion()) return [root.animate([{ opacity: snap.root.opacity }, { opacity: 0 }], { duration: 150, easing: "ease-out", fill: "forwards" })];
  // 从当前位置（可能被拖到一半）继续往右滑出去；被甩出去时用甩的速度算时长，手松开和面板飞走之间没有停顿
  const v = Number(root.dataset.flingV || 0);
  const w = root.offsetWidth + 24;
  const at = new DOMMatrix(snap.root.transform === "none" ? undefined : snap.root.transform).m41;
  const left = Math.max(0, w - at);
  const duration = v > 300 ? Math.max(120, Math.min(320, (left / v) * 1000 * 1.6)) : 260;
  return [
    root.animate([{ transform: `translateX(${at}px)`, opacity: snap.root.opacity }, { transform: `translateX(${w}px)`, opacity: 0.6 }], {
      duration,
      easing: v > 300 ? "cubic-bezier(.2,.6,.35,1)" : "cubic-bezier(.3,.7,.4,1)",
      fill: "forwards",
    }),
  ];
}

export default function SidePanel({ title, sub, actions, onClose, children }: { title: string; sub?: string; actions?: ReactNode; onClose: () => void; children: ReactNode }) {
  const ref = useExit<HTMLElement>(null, panelExit);
  const drag = useRef<{ id: number; x0: number; dx: number; samples: { t: number; x: number }[] } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // 告诉页面"右边有面板"，宽屏时让内容让位
  useEffect(() => {
    document.documentElement.dataset.sidePanel = "open";
    return () => {
      delete document.documentElement.dataset.sidePanel;
    };
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button, a, input, textarea, select")) return;
    const el = ref.current;
    if (!el) return;
    // 从面板当前所在的位置接手（可能正在弹回去的半路上），不跳
    const now = new DOMMatrix(getComputedStyle(el).transform === "none" ? undefined : getComputedStyle(el).transform).m41;
    el.style.transition = "none";
    el.style.transform = `translateX(${now}px)`;
    drag.current = { id: e.pointerId, x0: e.clientX - now, dx: now, samples: [{ t: e.timeStamp, x: e.clientX }] };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* 指针已经不在了（极少见），照样能拖，只是移出标题栏后收不到移动 */
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = ref.current;
    if (!d || !el || e.pointerId !== d.id) return;
    const raw = e.clientX - d.x0;
    d.dx = raw >= 0 ? raw : rubber(raw, el.offsetWidth);
    el.style.transform = `translateX(${d.dx}px)`;
    d.samples.push({ t: e.timeStamp, x: e.clientX });
    while (d.samples.length > 2 && e.timeStamp - d.samples[0].t > 100) d.samples.shift();
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = ref.current;
    if (!d || !el || e.pointerId !== d.id) return;
    drag.current = null;
    const a = d.samples[0];
    const b = d.samples[d.samples.length - 1];
    // px/s，往右为正；松手前停住了一会儿（>60ms 没动）就当速度是 0，不算"甩"
    const v = b.t > a.t && e.timeStamp - b.t < 60 ? ((b.x - a.x) / (b.t - a.t)) * 1000 : 0;
    // 按惯性预测会停在哪：过了面板宽度的一半就关，没过就弹回原位
    if (d.dx + project(v) > el.offsetWidth * 0.5) {
      el.dataset.flingV = String(Math.max(0, v));
      onClose();
      return;
    }
    el.style.transition = "";
    el.style.transform = "";
  };

  return (
    <section ref={ref} role="dialog" aria-label={title} className="side-panel glass-strong fixed inset-0 z-50 flex flex-col md:inset-auto md:bottom-3 md:right-3 md:top-3 md:w-[420px] md:rounded-[24px]">
      <header
        className="flex cursor-grab touch-pan-y select-none items-start gap-2 px-5 pb-3 pt-5 active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="min-w-0 flex-1">
          <h2 className="title-2 truncate">{title}</h2>
          {sub && <p className="mt-0.5 truncate text-xs text-slate-500">{sub}</p>}
        </div>
        {actions}
        <button className="btn-ghost -mr-1.5 p-1.5" onClick={onClose} aria-label="关闭" title="关闭（Esc）">
          <X className="size-4" />
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col px-5 pb-5">{children}</div>
    </section>
  );
}
