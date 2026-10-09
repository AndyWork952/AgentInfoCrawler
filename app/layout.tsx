import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AI 情报看板 · AgentInfoCrawler',
  description: '每天自动搜罗国内外 AI 产品更新，按「主题 → 厂商」两级分层浏览，方便做竞品调研。',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
