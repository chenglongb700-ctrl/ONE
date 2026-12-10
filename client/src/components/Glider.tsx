import { useLayoutEffect, useRef } from "react";

/**
 * 分段按钮、标签页、侧边栏导航里那块「选中底色」：换选项时它从旧位置弹簧般滑到新位置，而不是这里消失那里出现。
 * 用法：放在按钮组容器的第一个子元素位置 <Glider />，选中的按钮带上 aria-checked / aria-selected / aria-current / aria-pressed，
 * 选中按钮自己不要再画底色（只改文字颜色）。容器会被设成 relative + isolate，好让底色垫在按钮下面。
 *
 * 位置用 offsetLeft/offsetTop 算（布局坐标，不受弹窗缩放动画影响），滑动用 CSS transition：
 * 中途再点别的选项，会从当前所在的位置直接转向，不会先跳回去。
 */
const ACTIVE = '[aria-checked="true"],[aria-selected="true"],[aria-current="page"],[aria-pressed="true"]';

export default function Glider({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const g = ref.current;
    const box = g?.parentElement;
    if (!g || !box) return;
    if (getComputedStyle(box).position === "static") box.style.position = "relative";
    box.style.isolation = "isolate";

    let placed = false;
    const place = () => {
      const on = box.querySelector<HTMLElement>(ACTIVE);
      if (!on || on.offsetParent === null) {
        g.style.opacity = "0";
        placed = false;
        return;
      }
      // 从选中的按钮往上一层层加 offset，直到这个容器
      let x = 0;
      let y = 0;
      for (let el: HTMLElement | null = on; el && el !== box; el = el.offsetParent as HTMLElement | null) {
        x += el.offsetLeft;
        y += el.offsetTop;
        if (el.offsetParent !== box && !box.contains(el.offsetParent)) break;
      }
      const first = !placed;
      if (first) g.style.transition = "none"; // 第一次直接放到位，不从角落滑过来
      g.style.opacity = "1";
      g.style.transform = `translate(${x}px, ${y}px)`;
      g.style.width = `${on.offsetWidth}px`;
      g.style.height = `${on.offsetHeight}px`;
      g.style.borderRadius = getComputedStyle(on).borderRadius;
      if (first) {
        void g.offsetWidth;
        g.style.transition = "";
        placed = true;
      }
    };

    place();
    const mo = new MutationObserver(place);
    mo.observe(box, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-checked", "aria-selected", "aria-current", "aria-pressed"] });
    const ro = new ResizeObserver(place);
    ro.observe(box);
    for (const c of Array.from(box.children)) if (c !== g) ro.observe(c);
    return () => {
      mo.disconnect();
      ro.disconnect();
    };
  }, []);

  return <span ref={ref} aria-hidden className={`glider ${className}`} />;
}
