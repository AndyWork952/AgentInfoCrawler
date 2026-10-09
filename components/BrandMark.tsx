/**
 * 品牌标记：情报雷达。
 *
 * 设计说明：
 * - 用「雷达扫描」而不是常见的大脑 / 神经节点 / 星芒，避开一眼就是"AI 产品"的套路；
 *   雷达指向的是这个产品的本质动作——持续扫描、发现、汇聚情报。
 * - 三层同心结构：外圈=扫描范围，内圈=有效射程，中心点=当前节点，右上亮点=捕获到的新情报。
 * - 保留原有紫色渐变，与页面主色一致。
 * - 纯几何、无文字，16px 下仍能辨识。
 */
export default function BrandMark({ size = 44 }: { size?: number }) {
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 44 44"
      role="img"
      aria-label="AI 情报看板"
    >
      <defs>
        <linearGradient id="brandMarkBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8274e2" />
          <stop offset="100%" stopColor="#493da3" />
        </linearGradient>
      </defs>

      <rect x="0" y="0" width="44" height="44" rx="13" fill="url(#brandMarkBg)" />

      <g transform="translate(22 22)">
        {/* 扫描扇区 */}
        <path d="M0 0 L0 -13 A13 13 0 0 1 9.19 -9.19 Z" fill="#fff" opacity="0.3" />
        {/* 外圈：扫描范围 */}
        <circle r="13" fill="none" stroke="#fff" strokeWidth="2.2" opacity="0.92" />
        {/* 内圈：有效射程 */}
        <circle r="7.4" fill="none" stroke="#fff" strokeWidth="1.6" opacity="0.46" />
        {/* 中心节点 */}
        <circle r="2.4" fill="#fff" />
        {/* 捕获到的情报 */}
        <circle cx="8.4" cy="-7.4" r="2.05" fill="#fff" />
      </g>
    </svg>
  );
}
