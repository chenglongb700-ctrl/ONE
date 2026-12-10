import { useLayoutEffect, useRef } from "react";

/**
 * 让弹窗、侧面板「从哪来、回哪去」：组件被卸载时，不让它瞬间消失，而是沿进场的路径退出去。
 *
 * 做法：卸载前一刻记下它此刻在屏幕上的样子（可能进场动画还没播完、可能正被手拖着），
 * React 把它从页面上拿掉后，再把同一个 DOM 节点挂回 <body>，从当时的样子播一段退场动画，播完删掉。
 * 挂回去的节点已经不归 React 管，点不到、也不响应键盘（inert），只是一个"残影"。
 * 用同一个节点而不是复制一份，输入框里打的字在退场时也还在。
 *
 * exit(node, from) 负责播退场动画，返回 Animation 列表；from 是卸载前读到的样式。
 */
export type ExitSnapshot = { root: CSSStyleDeclaration; panel: CSSStyleDeclaration | null; panelEl: HTMLElement | null };

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useExit<T extends HTMLElement>(panelSelector: string | null, exit: (root: T, snap: ExitSnapshot) => Animation[]) {
  const ref = useRef<T>(null);
  const exitRef = useRef(exit);
  exitRef.current = exit;

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    return () => {
      // 这时节点还在页面上：把当前（可能正在动画中的）样子抄下来
      const panelEl = panelSelector ? node.querySelector<HTMLElement>(panelSelector) : null;
      const pick = (el: HTMLElement) => {
        const cs = getComputedStyle(el);
        const copy = { transform: cs.transform, opacity: cs.opacity } as unknown as CSSStyleDeclaration;
        return copy;
      };
      const snap: ExitSnapshot = { root: pick(node), panel: panelEl ? pick(panelEl) : null, panelEl };
      queueMicrotask(() => {
        if (node.isConnected) return; // 开发模式下 React 会假卸载一次再装回来，这种不处理
        node.inert = true;
        node.style.pointerEvents = "none";
        // 关掉 CSS 过渡：不然重新挂上去时会再触发一次进场
        node.style.transition = "none";
        if (panelEl) panelEl.style.transition = "none";
        document.body.appendChild(node);
        const anims = exitRef.current(node, snap);
        if (!anims.length) return node.remove();
        Promise.all(anims.map((a) => a.finished.catch(() => undefined))).then(() => node.remove());
        // 保险：页面在后台时动画可能不播，到时间无论如何都删掉，不留残影
        setTimeout(() => node.remove(), 700);
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return ref;
}
